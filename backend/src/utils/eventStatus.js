// An event is completed once its start time has passed, or when its stored
// status already says "completed".
function isEventCompleted(event, now = new Date()) {
    return event.status === 'completed' || event.date <= now;
  }
  
  module.exports = { isEventCompleted };