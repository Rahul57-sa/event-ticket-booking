const { Event, NOT_DELETED } = require('../models/Event');
const { Booking } = require('../models/Booking');
const AppError = require('../utils/AppError');
const { assertValidId, assertWholeNumber, roundMoney } = require('../utils/validators');
const { toBookingListItem } = require('../utils/bookingView');
const { assertCanCancel } = require('../utils/bookingRules');
const { completePastEvents } = require('./eventStatusService');

// Takes the seats in ONE database step: it only matches an upcoming event that
// still has enough seats, and subtracts them at the same moment. Two people can
// therefore never take the same last seat. Returns the updated event, or null.
async function reserveSeats(eventId, tickets) {
  return Event.findOneAndUpdate(
    {
      _id: eventId,
      ...NOT_DELETED,
      status: 'upcoming',
      date: { $gt: new Date() },
      seatsAvailable: { $gte: tickets },
    },
    { $inc: { seatsAvailable: -tickets } },
    { returnDocument: 'after' }
  );
}

// Called when no seats could be reserved. Works out why and throws that error:
// 404 event missing or deleted, 409 event closed, 400 not enough seats.
async function explainFailedBooking(eventId) {
  const event = await Event.findLiveById(eventId);
  if (!event) {
    throw new AppError('Event not found', 404);
  }
  if (event.status !== 'upcoming' || event.date <= new Date()) {
    throw new AppError('This event is not open for booking', 409);
  }
  const message =
    event.seatsAvailable === 0
      ? 'This event is sold out'
      : `Only ${event.seatsAvailable} seats available`;
  throw new AppError(message, 400);
}

// Books tickets for the logged-in user.
// Data in:  userId from the token, eventId from the URL, tickets from the body.
// Data out: the saved booking (price and total are worked out here, never taken from the request).
async function bookEvent(userId, eventId, tickets) {
    assertValidId(eventId);
    assertWholeNumber(tickets, 1, 'tickets');
    await completePastEvents();

  const event = await reserveSeats(eventId, tickets);
  if (!event) {
    return explainFailedBooking(eventId);
  }

  try {
    return await Booking.create({
      user: userId,
      event: event._id,
      tickets,
      pricePerTicket: event.price,
      totalPrice: roundMoney(event.price * tickets),
    });
  } catch (err) {
    // The booking could not be saved, so give the reserved seats back.
    await Event.updateOne({ _id: event._id }, { $inc: { seatsAvailable: tickets } });
    throw err;
  }
}



// Returns the logged-in user's bookings, newest first, each with its event summary.
// Data comes from the "bookings" collection; booking.event is filled in from the
// "events" collection through the reference stored on each booking. Soft-deleted
// events are still found, so old bookings never disappear.
async function getMyBookings(userId) {
  await completePastEvents();
  const bookings = await Booking.find({ user: userId })
    .sort({ bookedAt: -1, _id: -1 })
    .populate('event', 'eventCode name venue category date status');

  const now = new Date();
  return bookings.map((booking) => toBookingListItem(booking, now));
}

// Cancels one of the logged-in user's bookings and gives its tickets back.
// Rules: only the user who made the booking, only before the event starts, and only once.
// Data in:  userId from the token, bookingId from the URL.
// Data out: the cancelled booking.
async function cancelBooking(userId, bookingId, now = new Date()) {
  assertValidId(bookingId, 'booking');
  await completePastEvents(now);

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new AppError('Booking not found', 404);
  }
  const event = await Event.findById(booking.event);
  if (!event) {
    throw new AppError('Event not found', 404);
  }
  assertCanCancel(booking, event, userId, now);

  // Flip the status only while it is still "confirmed", so two requests cannot both cancel.
  const cancelled = await Booking.findOneAndUpdate(
    { _id: booking._id, user: userId, status: 'confirmed' },
    { status: 'cancelled' },
    { returnDocument: 'after' }
  );
  if (!cancelled) {
    throw new AppError('This booking is already cancelled', 409);
  }

  try {
    await Event.updateOne({ _id: event._id }, { $inc: { seatsAvailable: booking.tickets } });
  } catch (err) {
    // The seats could not be returned, so the booking must stay confirmed.
    await Booking.updateOne({ _id: booking._id }, { status: 'confirmed' });
    throw err;
  }
  return cancelled;
}

// Admin only: every booking from every user, newest first.
async function getAllBookings() {
  const bookings = await Booking.find()
    .populate('user', 'name')
    .populate('event', 'eventCode name')
    .sort({ bookedAt: -1, _id: -1 });

  return bookings.map((booking) => ({
    id: booking._id,
    userName: booking.user ? booking.user.name : 'Unknown user',
    tickets: booking.tickets,
    totalPrice: booking.totalPrice,
    bookedAt: booking.bookedAt,
    status: booking.status,
    event: booking.event
      ? { eventCode: booking.event.eventCode, name: booking.event.name }
      : { eventCode: '', name: 'Deleted event' },
  }));
}

module.exports = { bookEvent, getMyBookings, cancelBooking, getAllBookings };