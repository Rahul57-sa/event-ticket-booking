const { Event, NOT_DELETED } = require('../models/Event');
const { Booking } = require('../models/Booking');
const AppError = require('../utils/AppError');
const { assertValidId, assertWholeNumber, roundMoney } = require('../utils/validators');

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

// The part of an event that "My bookings" shows. Anything else stays private.
function toEventSummary(event) {
  if (!event) {
    return null;
  }
  return {
    id: event._id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    date: event.date,
    status: event.status,
  };
}

// A booking can be cancelled while it is confirmed and its event has not started.
function canCancelBooking(booking, now) {
  return booking.status === 'confirmed' && Boolean(booking.event) && booking.event.date > now;
}

// Returns the logged-in user's bookings, newest first, each with its event summary.
// Data comes from the "bookings" collection; booking.event is filled in from the
// "events" collection through the reference stored on each booking. Soft-deleted
// events are still found, so old bookings never disappear.
async function getMyBookings(userId) {
  const bookings = await Booking.find({ user: userId })
    .sort({ bookedAt: -1, _id: -1 })
    .populate('event', 'eventCode name venue category date status');

  const now = new Date();
  return bookings.map((booking) => ({
    id: booking._id,
    tickets: booking.tickets,
    pricePerTicket: booking.pricePerTicket,
    totalPrice: booking.totalPrice,
    bookedAt: booking.bookedAt,
    status: booking.status,
    canCancel: canCancelBooking(booking, now),
    event: toEventSummary(booking.event),
  }));
}

module.exports = { bookEvent, getMyBookings };