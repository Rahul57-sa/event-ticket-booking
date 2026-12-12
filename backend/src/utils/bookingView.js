const { isEventCompleted } = require('./eventStatus');
// How a booking looks to the client in "My bookings".
// Kept apart from bookingService so the service only deals with the database.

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
  function canCancelBooking(booking, now = new Date()) {
    return booking.status === 'confirmed' && Boolean(booking.event) && !isEventCompleted(booking.event, now);
  }
  
  // One booking (with its event filled in) as it is sent to the client.
  function toBookingListItem(booking, now = new Date()) {
    return {
      id: booking._id,
      tickets: booking.tickets,
      pricePerTicket: booking.pricePerTicket,
      totalPrice: booking.totalPrice,
      bookedAt: booking.bookedAt,
      status: booking.status,
      canCancel: canCancelBooking(booking, now),
      event: toEventSummary(booking.event),
    };
  }
  
  module.exports = { toEventSummary, canCancelBooking, toBookingListItem };