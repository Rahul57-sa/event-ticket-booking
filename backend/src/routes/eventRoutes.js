const express = require('express');
const eventController = require('../controllers/eventController');
const bookingController = require('../controllers/bookingController');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

// Runs in order: 1) is the token valid? 2) is the user an admin?
// 3) only then create the event. Any failure stops the chain with an error.
router.post('/', authenticate, requireAdmin, eventController.createEvent);
// Any logged-in user (admin or not) may view the list.
router.get('/', authenticate, eventController.listEvents);
// Registered before any "/:id" route, so "search" is not read as an id.
router.get('/search', authenticate, eventController.searchEvents);
// Only an admin may update an event. The check order is: valid token, then admin.
router.put('/:id', authenticate, requireAdmin, eventController.updateEvent);
// Only an admin may delete an event.
router.delete('/:id', authenticate, requireAdmin, eventController.deleteEvent);
// Only an admin may add seats to an event.
router.post('/:id/add-seats', authenticate, requireAdmin, eventController.addSeats);
// Any logged-in user (admin or not) may book tickets.
router.post('/:id/book', authenticate, bookingController.bookEvent);

module.exports = router;