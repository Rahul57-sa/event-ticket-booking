const bookingService = require('../services/bookingService');

// Handles POST /api/events/:id/book
// Data in:  req.user.id (from the token), req.params.id (which event) and
//           req.body.tickets (how many tickets).
// Response: 201 and { booking }. Errors go to errorHandler via next().
async function bookEvent(req, res, next) {
  try {
    const booking = await bookingService.bookEvent(req.user.id, req.params.id, req.body?.tickets);
    res.status(201).json({ booking });
  } catch (err) {
    next(err);
  }
}

// Handles GET /api/bookings/me
// Data in:  req.user.id (from the token).
// Response: 200 and { bookings }, newest first.
async function listMyBookings(req, res, next) {
  try {
    const bookings = await bookingService.getMyBookings(req.user.id);
    res.status(200).json({ bookings });
  } catch (err) {
    next(err);
  }
}

// Handles POST /api/bookings/:id/cancel
// Data in:  req.user.id (from the token) and req.params.id (which booking).
// Response: 200 and { booking } with status "cancelled".
async function cancelBooking(req, res, next) {
  try {
    const booking = await bookingService.cancelBooking(req.user.id, req.params.id);
    res.status(200).json({ booking });
  } catch (err) {
    next(err);
  }
}

// Handles GET /api/bookings (admin only)
async function listAllBookings(req, res, next) {
  try {
    const bookings = await bookingService.getAllBookings();
    res.status(200).json({ bookings });
  } catch (err) {
    next(err);
  }
}

module.exports = { bookEvent, listMyBookings, cancelBooking, listAllBookings };