const express = require('express');
const bookingController = require('../controllers/bookingController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

// Any logged-in user (admin or not) sees their own bookings.
router.get('/me', authenticate, bookingController.listMyBookings);

// Only the user who made the booking can cancel it (checked in the service).
router.post('/:id/cancel', authenticate, bookingController.cancelBooking);

module.exports = router;