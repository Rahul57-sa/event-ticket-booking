const express = require('express');
const bookingController = require('../controllers/bookingController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

// Any logged-in user (admin or not) sees their own bookings.
router.get('/me', authenticate, bookingController.listMyBookings);

module.exports = router;