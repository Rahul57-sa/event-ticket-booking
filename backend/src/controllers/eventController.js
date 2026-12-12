const eventService = require('../services/eventService');

// Handles POST /api/events
// Data in:  req.body (the event details sent as JSON by the admin).
// Response: 201 and { event } on success. Errors go to errorHandler via next().
async function createEvent(req, res, next) {
  try {
    const event = await eventService.createEvent(req.body);
    res.status(201).json({ event });
  } catch (err) {
    next(err);
  }
}

module.exports = { createEvent };