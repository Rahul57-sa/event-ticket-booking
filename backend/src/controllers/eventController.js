const eventService = require('../services/eventService');
const historyService = require('../services/historyService');

// Handles POST /api/events
// Data in:  req.body (the event details sent as JSON by the admin).
// Response: 201 and { event } on success. Errors go to errorHandler via next().
async function createEvent(req, res, next) {
  try {
    const event = await eventService.createEvent(req.body);
    await historyService.recordAdminChange(req.user.id, `Created event ${event.eventCode}`);
    res.status(201).json({ event });
  } catch (err) {
    next(err);
  }
}

// Handles GET /api/events
// Data in:  nothing from the request body. The route has already checked the token.
// Response: 200 and { events } (upcoming events, soonest first).
async function listEvents(req, res, next) {
    try {
      const events = await eventService.getUpcomingEvents();
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  }

// Handles GET /api/events/search
// Data in:  req.query, the filters typed by the user (all optional).
// Response: 200 and { events } (matching upcoming events, soonest first).
async function searchEvents(req, res, next) {
    try {
      const events = await eventService.searchEvents(req.query);
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  }
  
// Handles PUT /api/events/:id
// Data in:  req.params.id (which event) and req.body (the fields to change).
// Response: 200 and { event } with the updated values.
async function updateEvent(req, res, next) {
    try {
      const event = await eventService.updateEvent(req.params.id, req.body);
      const message = req.body.price !== undefined
      ? `Changed price of ${event.eventCode} to ${event.price}`
      : req.body.status === 'cancelled'
        ? `Cancelled event ${event.eventCode}`
        : `Updated event ${event.eventCode}`;
    await historyService.recordAdminChange(req.user.id, message);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  }

  const deleteEvent = async (req, res, next) => {
    try {
      await eventService.deleteEvent(req.params.id, req.body?.eventCode);
      await historyService.recordAdminChange(req.user.id, `Deleted event ${req.params.id}`);
      res.status(200).json({ message: 'Event deleted successfully' });
    } catch (err) {
      next(err);
    }
  };
  

// Handles POST /api/events/:id/add-seats
// Data in:  req.params.id (which event) and req.body.seats (how many to add).
// Response: 200 and { event } with the new seatsAvailable.
async function addSeats(req, res, next) {
  try {
    const event = await eventService.addSeats(req.params.id, req.body?.seats);
    await historyService.recordAdminChange(req.user.id, `Added ${req.body.seats} seats to ${event.eventCode}`);
    res.status(200).json({ event });
  } catch (err) {
    next(err);
  }
}

module.exports = { createEvent, listEvents, searchEvents, updateEvent, deleteEvent, addSeats };