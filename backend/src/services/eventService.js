const { Event, CATEGORIES } = require('../models/Event');
const Counter = require('../models/Counter');
const { buildEventCode } = require('../utils/eventCode');
const AppError = require('../utils/AppError');

const MAX_CODE_ATTEMPTS = 50;
const CUSTOM_CODE_PATTERN = /^[A-Z0-9-]{1,20}$/;

// Text field that must be a non-empty string. Returns it trimmed.
function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AppError(`${field} is required`, 400);
  }
  return value.trim();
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

  const eventDate = new Date(date);
  if (typeof date !== 'string' || Number.isNaN(eventDate.getTime())) {
    throw new AppError('date must be a valid date and time', 400);
  }
  if (eventDate <= new Date()) {
    throw new AppError('date must be in the future', 400);
  }

  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new AppError('price must be a number of 0 or more', 400);
  }

  if (!Number.isInteger(seatsAvailable) || seatsAvailable < 1) {
    throw new AppError('seatsAvailable must be a whole number of 1 or more', 400);
  }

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
    if (!(await Event.exists({ eventCode: code }))) {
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
    if (await Event.exists({ eventCode: customCode })) {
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
    const events = await Event.find(upcomingFilter());
    return events.sort(byDateAscending);
  }
module.exports = { createEvent, cleanEventData, getUpcomingEvents };
