const express = require('express');
const bookingController = require('../controllers/bookingController');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

// Any logged-in user sees their own bookings.
// Registered before any "/:id/..." route, so "me" is never read as an id.
router.get('/me', authenticate, bookingController.listMyBookings);

// Admin only: all bookings.
router.get('/', authenticate, requireAdmin, bookingController.listAllBookings);

// Owner cancels their own booking.
router.post('/:id/cancel', authenticate, bookingController.cancelBooking);

module.exports = router;