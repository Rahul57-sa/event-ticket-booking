const { Event, NOT_DELETED } = require('../models/Event');

// Nothing changes an event's status by itself as time passes, so this does it:
// every upcoming event whose date has passed becomes "completed". One database
// step, safe to run many times. Returns how many events it completed.
async function completePastEvents(now = new Date()) {
  const result = await Event.updateMany(
    { ...NOT_DELETED, status: 'upcoming', date: { $lte: now } },
    { status: 'completed' }
  );
  return result.modifiedCount;
}

module.exports = { completePastEvents };