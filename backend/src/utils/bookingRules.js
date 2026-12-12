const AppError = require('./AppError');
const { isEventCompleted } = require('./eventStatus');

// True when the event's start time is at or before `now`.
function hasEventStarted(event, now = new Date()) {
  return event.date <= now;
}

// Throws unless the booking may be cancelled by this user right now.
// Pure: it works only on the booking and event it is given, so it is easy to test.
function assertCanCancel(booking, event, userId, now = new Date()) {
  if (String(booking.user) !== String(userId)) {
    throw new AppError('You can only cancel your own bookings', 403);
  }
  if (booking.status === 'cancelled') {
    throw new AppError('This booking is already cancelled', 409);
  }
  if (isEventCompleted(event, now)) {
    throw new AppError('This event is already completed', 409);
  }
}

module.exports = { hasEventStarted, assertCanCancel };