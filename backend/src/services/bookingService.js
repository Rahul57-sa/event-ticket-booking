const { Event, NOT_DELETED } = require('../models/Event');
const { Booking } = require('../models/Booking');
const AppError = require('../utils/AppError');

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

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
  if (!OBJECT_ID_PATTERN.test(eventId)) {
    throw new AppError('Invalid event id', 400);
  }
  if (!Number.isSafeInteger(tickets) || tickets < 1) {
    throw new AppError('tickets must be a whole number of 1 or more', 400);
  }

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
      totalPrice: Math.round(event.price * tickets * 100) / 100,
    });
  } catch (err) {
    // The booking could not be saved, so give the reserved seats back.
    await Event.updateOne({ _id: event._id }, { $inc: { seatsAvailable: tickets } });
    throw err;
  }
}

module.exports = { bookEvent };