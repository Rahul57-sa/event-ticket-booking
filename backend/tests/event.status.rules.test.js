const { isEventCompleted } = require('../src/utils/eventStatus');

const NOW = new Date('2026-12-12T12:00:00Z');

describe('isEventCompleted', () => {
  it('is false for an upcoming event that starts later', () => {
    expect(isEventCompleted({ status: 'upcoming', date: new Date('2026-12-20T12:00:00Z') }, NOW)).toBe(false);
  });

  it('is true once the event date has passed', () => {
    expect(isEventCompleted({ status: 'upcoming', date: new Date('2026-12-11T12:00:00Z') }, NOW)).toBe(true);
  });

  it('is true at the exact start time', () => {
    expect(isEventCompleted({ status: 'upcoming', date: NOW }, NOW)).toBe(true);
  });

  it('is true when the stored status is completed, even with a future date', () => {
    expect(isEventCompleted({ status: 'completed', date: new Date('2026-12-20T12:00:00Z') }, NOW)).toBe(true);
  });
});
