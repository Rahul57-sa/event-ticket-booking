const { Event, CATEGORIES, NOT_DELETED } = require('../models/Event');
const Counter = require('../models/Counter');
const { buildEventCode } = require('../utils/eventCode');
const AppError = require('../utils/AppError');

const MAX_CODE_ATTEMPTS = 50;
const CUSTOM_CODE_PATTERN = /^[A-Z0-9-]{1,20}$/;
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

// Text field that must be a non-empty string. Returns it trimmed.
function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AppError(`${field} is required`, 400);
  }
  return value.trim();
}

// ---- Shared checks (used when creating AND when updating) ---------------

// Throws 400 unless the value is a number of 0 or more.
function assertPrice(price) {
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
      throw new AppError('price must be a number of 0 or more', 400);
    }
  }
  
  // Throws 400 unless the value is a whole number of at least `min`.
  function assertSeats(value, min, field = 'seatsAvailable') {
    if (!Number.isSafeInteger(value) || value < min) {
      throw new AppError(`${field} must be a whole number of ${min} or more`, 400);
    }
  }

  // Throws 400 unless the id looks like a MongoDB id.
  function assertValidId(id) {
    if (!OBJECT_ID_PATTERN.test(id)) {
      throw new AppError('Invalid event id', 400);
    }
  }

  // Returns the event with this id if it exists and is not deleted, otherwise throws 404.
  async function findLiveEventOrFail(id) {
    const event = await Event.findLiveById(id);
    if (!event) {
      throw new AppError('Event not found', 404);
    }
    return event;
  }

  // Turns date text into a Date. Throws 400 if it is not a valid date or not in the future.
  function parseFutureDate(date) {
    const parsed = new Date(date);
    if (typeof date !== 'string' || Number.isNaN(parsed.getTime())) {
      throw new AppError('date must be a valid date and time', 400);
    }
    if (parsed <= new Date()) {
      throw new AppError('date must be in the future', 400);
    }
    return parsed;
  }


// Checks the raw request body and returns clean data ready to save.
// Only the listed fields are picked, so extras like "status" or "id" are ignored.
function cleanEventData({ eventCode, name, venue, category, date, price, seatsAvailable }) {
  const cleanName = requireText(name, 'name');
  const cleanVenue = requireText(venue, 'venue');
  const cleanCategory = requireText(category, 'category');

  if (!CATEGORIES.includes(cleanCategory)) {
    throw new AppError(`category must be one of: ${CATEGORIES.join(', ')}`, 400);
  }

   const eventDate = parseFutureDate(date);
  assertPrice(price);
  assertSeats(seatsAvailable, 1);

  // An event code is optional. If sent, it must be well formed.
  let customCode;
  if (eventCode !== undefined && eventCode !== null) {
    customCode = String(eventCode).trim().toUpperCase();
    if (!CUSTOM_CODE_PATTERN.test(customCode)) {
      throw new AppError('eventCode may only use letters, digits and "-" (1 to 20 characters)', 400);
    }
  }

  return {
    eventCode: customCode,
    name: cleanName,
    venue: cleanVenue,
    category: cleanCategory,
    date: eventDate,
    price,
    seatsAvailable,
  };
}

// Returns the next number of a named sequence. The database adds 1 in a single
// step, so two admins creating events at once never get the same number.
async function nextSequence(name) {
  const counter = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true }
  );
  return counter.seq;
}

// Creates a code like ROCCON001, skipping any code an admin already took by hand.
async function generateEventCode(name, category) {
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const number = await nextSequence('event');
    const code = buildEventCode(name, category, number);
    if (!(await Event.exists({ eventCode: code, ...NOT_DELETED }))) {
      return code;
    }
  }
  throw new AppError('Could not generate a unique event code', 500);
}

// Decides which code the new event gets: the admin's own code (after a
// duplicate check) or a generated one.
async function resolveEventCode(customCode, name, category) {
    if (!customCode) {
      return generateEventCode(name, category);
    }
    if (await Event.exists({ eventCode: customCode, ...NOT_DELETED })) {
      throw new AppError('Event code already exists', 409);
    }
    return customCode;
  }

// Validates the data and saves a new upcoming event.
async function createEvent(data) {
    const clean = cleanEventData(data);
    const eventCode = await resolveEventCode(clean.eventCode, clean.name, clean.category);
  
    try {
      return await Event.create({ ...clean, eventCode, status: 'upcoming' });
    } catch (err) {
      // Safety net for two requests saving the same code at the same instant.
      if (err.code === 11000) {
        throw new AppError('Event code already exists', 409);
      }
      throw err;
    }
  }

 // The conditions that make an event "upcoming": the stored status says so AND
// the date has not passed. Nothing changes the status by itself as time passes,
// so the date check is needed. Kept in one place so the search feature can reuse it.
function upcomingFilter() {
    return { status: 'upcoming', date: { $gt: new Date() } };
  }
  
  // Compare function for sort(): earlier dates come first.
  const byDateAscending = (a, b) => a.date - b.date;
  
  // Returns every event that is still upcoming, soonest first.
  // Data comes from the "events" collection in MongoDB.
  async function getUpcomingEvents() {
    const events = await Event.findLive(upcomingFilter());
    return events.sort(byDateAscending);
  }
  
  
// ---- Search -------------------------------------------------------------
// Each filter below looks at ONE field the user may have typed. It returns a
// MongoDB condition, or null when that field was not typed (so it is skipped).

// Cleans one value from the URL (req.query). Returns undefined if it was not
// sent or is blank, otherwise the trimmed text. Sending the same filter twice
// (?name=a&name=b) makes Express give an array, which we reject.
function cleanText(value, field) {
    if (value === undefined) {
      return undefined;
    }
    if (typeof value !== 'string') {
      throw new AppError(`${field} must be sent only once, as text`, 400);
    }
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  }
  
  // Puts a backslash before characters that have a special meaning in a regular
  // expression, so a search for "(" or ".*" is treated as plain text.
  function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  
  // Shared by the name and venue filters: the field contains the typed text
// (capital letters ignored). Returns null when nothing was typed.
function containsText(field, value) {
    const text = cleanText(value, field);
    if (!text) {
      return null;
    }
    return { [field]: { $regex: escapeRegex(text), $options: 'i' } };
  }
  
  // Name filter: the event name contains the typed text.
  function filterByName(name) {
    return containsText('name', name);
  }
  
  // Venue filter: the venue contains the typed text.
  function filterByVenue(venue) {
    return containsText('venue', venue);
  }
  
  // Category filter: must be exactly one of the allowed categories.
  function filterByCategory(category) {
    const text = cleanText(category, 'category');
    if (!text) {
      return null;
    }
    if (!CATEGORIES.includes(text)) {
      throw new AppError(`category must be one of: ${CATEGORIES.join(', ')}`, 400);
    }
    return { category: text };
  }
  
  // Turns typed date text into a Date. For an end date written as a plain day
  // (2027-01-31) we move to the last moment of that day, so the whole day counts.
  function parseSearchDate(value, field, isEndDate) {
    const text = cleanText(value, field);
    if (!text) {
      return undefined;
    }
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) {
      throw new AppError(`${field} must be a valid date, for example 2027-01-31`, 400);
    }
    if (isEndDate && /^\d{4}-\d{2}-\d{2}$/.test(text)) {
      return new Date(date.getTime() + 24 * 60 * 60 * 1000 - 1);
    }
    return date;
  }
  
  // Builds a MongoDB range using only the ends that were typed:
// { $gte: min, $lte: max }. Shared by the date and price filters.
function buildRange(min, max) {
    const range = {};
    if (min !== undefined) {
      range.$gte = min;
    }
    if (max !== undefined) {
      range.$lte = max;
    }
    return range;
  }

  // Date range filter: uses dateFrom and/or dateTo (both days are included).
  function filterByDateRange(dateFrom, dateTo) {
    const from = parseSearchDate(dateFrom, 'dateFrom', false);
    const to = parseSearchDate(dateTo, 'dateTo', true);
    if (from === undefined && to === undefined) {
      return null;
    }
    if (from !== undefined && to !== undefined && from > to) {
      throw new AppError('dateFrom must not be later than dateTo', 400);
    }
      return { date: buildRange(from, to) };
    }
  
  // Turns typed price text into a number of 0 or more.
  function parseSearchPrice(value, field) {
    const text = cleanText(value, field);
    if (!text) {
      return undefined;
    }
    if (!/^\d+(\.\d+)?$/.test(text)) {
      throw new AppError(`${field} must be a number of 0 or more`, 400);
    }
    return Number(text);
  }
  
  // Price range filter: uses minPrice and/or maxPrice (both ends are included).
  function filterByPriceRange(minPrice, maxPrice) {
    const min = parseSearchPrice(minPrice, 'minPrice');
    const max = parseSearchPrice(maxPrice, 'maxPrice');
    if (min === undefined && max === undefined) {
      return null;
    }
    if (min !== undefined && max !== undefined && min > max) {
      throw new AppError('minPrice must not be higher than maxPrice', 400);
    }
    return { price: buildRange(min, max) };
  }
  
  // Searches upcoming events using whichever filters the user typed.
  // Data in:  req.query from the URL, e.g. { name: 'rock', maxPrice: '1000' }.
  // Every filter that was typed must match (AND). No filters returns all upcoming events.
  async function searchEvents(filters) {
    const conditions = [
      filterByName(filters.name),
      filterByVenue(filters.venue),
      filterByCategory(filters.category),
      filterByDateRange(filters.dateFrom, filters.dateTo),
      filterByPriceRange(filters.minPrice, filters.maxPrice),
    ].filter(Boolean);
  
    const events = await Event.findLive({ $and: [upcomingFilter(), ...conditions] });
    return events.sort(byDateAscending);
  }
  
// ---- Update -------------------------------------------------------------
// An admin may change: price, seatsAvailable, date, status and eventCode.
// Each function below handles ONE of those fields. It receives the value the
// admin sent and returns the change to save (for example { price: 750 }), or
// null when that field was not sent. If the value is bad it throws a 400 error.

// Price: a number of 0 or more.
function changePrice(price) {
  if (price === undefined) {
    return null;
  }
  assertPrice(price);
  return { price };
}

// Seats: a whole number of 0 or more (0 closes the event for booking).
function changeSeats(seatsAvailable) {
  if (seatsAvailable === undefined) {
    return null;
  }
  assertSeats(seatsAvailable, 0);
  return { seatsAvailable };
}

// Date: a valid date and time that is still in the future.
function changeDate(date) {
  if (date === undefined) {
    return null;
  }
  return { date: parseFutureDate(date) };
}

// Status: the only change allowed is upcoming -> cancelled.
function changeStatus(status) {
  if (status === undefined) {
    return null;
  }
  if (status !== 'cancelled') {
    throw new AppError('status can only be changed to "cancelled"', 400);
  }
  return { status };
}

// Event code: well formed, and not used by a DIFFERENT event. An event may
// send its own current code, so the event being updated is left out of the check.
async function changeEventCode(eventCode, eventId) {
  if (eventCode === undefined) {
    return null;
  }
  const code = typeof eventCode === 'string' ? eventCode.trim().toUpperCase() : '';
  if (!CUSTOM_CODE_PATTERN.test(code)) {
    throw new AppError('eventCode may only use letters, digits and "-" (1 to 20 characters)', 400);
  }
  if (await Event.exists({ eventCode: code, _id: { $ne: eventId }, ...NOT_DELETED })) {
    throw new AppError('Event code already exists', 409);
  }
  return { eventCode: code };
}

// Updates the fields the admin sent and returns the updated event.
// Data in:  id from the URL (/api/events/:id) and body from the request.
// Only the five fields above are read; anything else in the body is ignored.
// All or nothing: if any field is bad, nothing is saved.
async function updateEvent(id, body = {}) {
  assertValidId(id);

  const event = await findLiveEventOrFail(id);
  if (event.status === 'cancelled') {
    throw new AppError('Cancelled events cannot be updated', 409);
  }
  if (event.date <= new Date()) {
    throw new AppError('Events that have already started cannot be updated', 409);
  }

  // Checks that need no database run first, so bad input never costs a query.
  const changes = {
    ...changePrice(body.price),
    ...changeSeats(body.seatsAvailable),
    ...changeDate(body.date),
    ...changeStatus(body.status),
  };
  Object.assign(changes, await changeEventCode(body.eventCode, event._id));

  if (Object.keys(changes).length === 0) {
    throw new AppError(
      'Nothing to update: send at least one of price, seatsAvailable, date, status or eventCode',
      400
    );
  }

  try {
    const updated = await Event.findByIdAndUpdate(id, changes, {
      returnDocument: 'after',
      runValidators: true,
    });
    if (!updated) {
      throw new AppError('Event not found', 404);
    }
    return updated;
  } catch (err) {
    // Safety net for two admins using the same code at the same instant.
    if (err.code === 11000) {
      throw new AppError('Event code already exists', 409);
    }
    throw err;
  }
}

// ---- Delete -------------------------------------------------------------
// If the admin typed an event code, it must match the event's own code.
function assertCodeMatches(event, eventCode) {
  if (eventCode === undefined) {
    return;
  }
  const typed = typeof eventCode === 'string' ? eventCode.trim().toUpperCase() : '';
  if (typed !== event.eventCode) {
    throw new AppError('Event code does not match this event', 400);
  }
}

// Soft delete: the event stays in the database but is hidden from every
// endpoint. If the admin sends an eventCode it must match this event's code.
async function deleteEvent(id, eventCode) {
  assertValidId(id);
  const event = await findLiveEventOrFail(id);
  assertCodeMatches(event, eventCode);

  event.isDeleted = true;
  event.deletedAt = new Date();
  await event.save();
}

// ---- Add seats ----------------------------------------------------------
// Adds seats to an upcoming event. Data in: id from the URL and the number of
// seats from the request body. The increase happens in ONE database step, so
// two admins (or a booking) at the same moment never overwrite each other.
async function addSeats(id, seats) {
  assertValidId(id);
  assertSeats(seats, 1, 'seats');

  const updated = await Event.findOneAndUpdate(
    { _id: id, ...NOT_DELETED, ...upcomingFilter() },
    { $inc: { seatsAvailable: seats } },
    { returnDocument: 'after' }
  );
  if (updated) {
    return updated;
  }

  // Nothing matched: either the event does not exist, or it is not upcoming.
  await findLiveEventOrFail(id);
  throw new AppError('Seats can only be added to upcoming events', 409);
}

module.exports = {
  createEvent,
  cleanEventData,
  getUpcomingEvents,
  searchEvents,
  updateEvent,
  deleteEvent,
  addSeats,
};