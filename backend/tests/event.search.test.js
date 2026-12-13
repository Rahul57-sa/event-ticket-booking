const request = require('supertest');
const app = require('../src/app');
const db = require('./helpers/db');
const User = require('../src/models/User');
const { Event } = require('../src/models/Event');
const { signToken } = require('../src/utils/token');

beforeAll(() => db.connect());
afterEach(() => db.clear());
afterAll(() => db.close());

// Saves a user with the given role straight into the test database and
// returns a login token for them (same idea as a real login, without the steps).
async function tokenFor(role) {
  const user = await User.create({
    name: 'Test',
    email: `${role}@example.com`,
    password: 'not-used-in-these-tests',
    role,
  });
  return signToken(user);
}

// A Date object N days from now (negative numbers give a past date).
const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

// A Date at a given hour (UTC) on the day N days from today. Used for the
// date-range tests, where the exact day and hour matter.
const utcDate = (daysAhead, hour = 12) => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysAhead, hour)
  );
};

// A date as plain day text, e.g. "2027-01-31" (the format a search box sends).
const dayText = (date) => date.toISOString().slice(0, 10);

// Saves an event straight into the database, bypassing the API, so tests can
// create past, cancelled or completed events. Each new event gets a later
// default date, so the default order of results is the order they were saved.
let codeNumber = 0;
const saveEvent = (overrides = {}) => {
  codeNumber += 1;
  return Event.create({
    eventCode: `TEST${String(codeNumber).padStart(3, '0')}`,
    name: 'Rock Night',
    venue: 'Ahmedabad Arena',
    category: 'concert',
    date: daysFromNow(10 + codeNumber),
    price: 500,
    seatsAvailable: 100,
    status: 'upcoming',
    ...overrides,
  });
};

// Sends GET /api/events/search with a token and the filters the user typed.
const searchEvents = (token, filters = {}) =>
  request(app).get('/api/events/search').query(filters).set('Authorization', `Bearer ${token}`);

// Turns a response into the list of event names, in the order returned.
const names = (res) => res.body.events.map((event) => event.name);

describe('GET /api/events/search', () => {
  describe('1. is the user logged in?', () => {
    it('rejects a request with no token', async () => {
      const res = await request(app).get('/api/events/search');
      expect(res.status).toBe(401);
    });

    it('rejects an invalid token', async () => {
      const res = await searchEvents('not.a.token');
      expect(res.status).toBe(401);
    });

    it('lets a logged-in user search', async () => {
      const token = await tokenFor('user');
      const res = await searchEvents(token);
      expect(res.status).toBe(200);
    });
  });

  describe('2. no filter typed', () => {
    it('returns all upcoming events, soonest first', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'In 5 days', date: daysFromNow(5) });
      await saveEvent({ name: 'In 1 day', date: daysFromNow(1) });
      await saveEvent({ name: 'In 3 days', date: daysFromNow(3) });

      const res = await searchEvents(token);

      expect(names(res)).toEqual(['In 1 day', 'In 3 days', 'In 5 days']);
    });

    it('returns upcoming, cancelled and completed events, but never deleted ones', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Old Show', date: daysFromNow(-1) });
      await saveEvent({ name: 'Cancelled Show', status: 'cancelled' });
      await saveEvent({ name: 'Finished Show', status: 'completed' });
      await saveEvent({ name: 'Live Show' });
      await saveEvent({ name: 'Deleted Show', isDeleted: true, deletedAt: new Date() });

      const res = await searchEvents(token);

      expect(names(res).sort()).toEqual(
        ['Cancelled Show', 'Finished Show', 'Live Show', 'Old Show'].sort()
      );
    });
  });

  describe('3. name filter', () => {
    it('matches part of the name, ignoring capital letters', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Rock Night' });
      await saveEvent({ name: 'Jazz Evening' });
      await saveEvent({ name: 'Indie ROCK Fest' });

      const res = await searchEvents(token, { name: 'rock' });

      expect(names(res)).toEqual(['Rock Night', 'Indie ROCK Fest']);
    });

    it('treats special characters as plain text, not as a pattern', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Rock Night' });

      const res = await searchEvents(token, { name: '.*' });

      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([]);
    });

    it('does not crash on a lone bracket', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Rock Night' });

      const res = await searchEvents(token, { name: '(' });

      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([]);
    });

    it('(S) ignores a blank name, as if it was not sent', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Rock Night' });
      await saveEvent({ name: 'Jazz Evening' });

      const res = await searchEvents(token, { name: '   ' });

      expect(names(res)).toEqual(['Rock Night', 'Jazz Evening']);
    });

    it('(S) trims spaces around the name', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Rock Night' });
      await saveEvent({ name: 'Jazz Evening' });

      const res = await searchEvents(token, { name: ' rock ' });

      expect(names(res)).toEqual(['Rock Night']);
    });
  });

  describe('4. venue filter', () => {
    it('matches part of the venue, ignoring capital letters', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'First', venue: 'Ahmedabad Arena' });
      await saveEvent({ name: 'Second', venue: 'Surat Hall' });
      await saveEvent({ name: 'Third', venue: 'ARENA Two' });

      const res = await searchEvents(token, { venue: 'arena' });

      expect(names(res)).toEqual(['First', 'Third']);
    });
  });

  describe('5. category filter', () => {
    it('returns only events of that category', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'A Concert', category: 'concert' });
      await saveEvent({ name: 'A Match', category: 'sports' });
      await saveEvent({ name: 'A Play', category: 'theatre' });

      const res = await searchEvents(token, { category: 'sports' });

      expect(names(res)).toEqual(['A Match']);
    });

    it('rejects an unknown category with 400', async () => {
      const token = await tokenFor('user');
      const res = await searchEvents(token, { category: 'party' });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });
  });

  describe('6. date range filter', () => {
    // Three events: day 5 at noon, day 10 at 9 pm, day 15 at noon.
    const saveThreeDates = async () => {
      await saveEvent({ name: 'Day 5', date: utcDate(5, 12) });
      await saveEvent({ name: 'Day 10', date: utcDate(10, 21) });
      await saveEvent({ name: 'Day 15', date: utcDate(15, 12) });
    };

    it('dateFrom alone returns events on or after that day', async () => {
      const token = await tokenFor('user');
      await saveThreeDates();

      const res = await searchEvents(token, { dateFrom: dayText(utcDate(10)) });

      expect(names(res)).toEqual(['Day 10', 'Day 15']);
    });

    it('dateTo alone includes the whole end day, even a 9 pm event', async () => {
      const token = await tokenFor('user');
      await saveThreeDates();

      const res = await searchEvents(token, { dateTo: dayText(utcDate(10)) });

      expect(names(res)).toEqual(['Day 5', 'Day 10']);
    });

    it('dateFrom and dateTo together return only events inside the range', async () => {
      const token = await tokenFor('user');
      await saveThreeDates();

      const res = await searchEvents(token, {
        dateFrom: dayText(utcDate(6)),
        dateTo: dayText(utcDate(12)),
      });

      expect(names(res)).toEqual(['Day 10']);
    });

    it.each(['dateFrom', 'dateTo'])('rejects an invalid %s with 400', async (field) => {
      const token = await tokenFor('user');
      const res = await searchEvents(token, { [field]: 'banana' });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects a dateFrom that is later than dateTo with 400', async () => {
      const token = await tokenFor('user');
      const res = await searchEvents(token, {
        dateFrom: dayText(utcDate(12)),
        dateTo: dayText(utcDate(6)),
      });

      expect(res.status).toBe(400);
    });
  });

  describe('7. price range filter', () => {
    // Three events priced 100, 500 and 1000.
    const saveThreePrices = async () => {
      await saveEvent({ name: 'Cheap', price: 100 });
      await saveEvent({ name: 'Middle', price: 500 });
      await saveEvent({ name: 'Pricey', price: 1000 });
    };

    it('minPrice alone returns events at or above it', async () => {
      const token = await tokenFor('user');
      await saveThreePrices();

      const res = await searchEvents(token, { minPrice: 500 });

      expect(names(res)).toEqual(['Middle', 'Pricey']);
    });

    it('maxPrice alone returns events at or below it', async () => {
      const token = await tokenFor('user');
      await saveThreePrices();

      const res = await searchEvents(token, { maxPrice: 500 });

      expect(names(res)).toEqual(['Cheap', 'Middle']);
    });

    it('minPrice and maxPrice together include both boundaries', async () => {
      const token = await tokenFor('user');
      await saveThreePrices();

      const res = await searchEvents(token, { minPrice: 100, maxPrice: 500 });

      expect(names(res)).toEqual(['Cheap', 'Middle']);
    });

    it.each(['abc', '-5'])('rejects the price "%s" with 400', async (badPrice) => {
      const token = await tokenFor('user');
      const res = await searchEvents(token, { minPrice: badPrice });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects a minPrice higher than maxPrice with 400', async () => {
      const token = await tokenFor('user');
      const res = await searchEvents(token, { minPrice: 900, maxPrice: 100 });

      expect(res.status).toBe(400);
    });
  });

  describe('8. several filters together', () => {
    it('returns only events that match every filter', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Rock Night', category: 'concert', price: 500 });
      await saveEvent({ name: 'Rock Summit', category: 'conference', price: 500 });
      await saveEvent({ name: 'Rock Night 2', category: 'concert', price: 2000 });
      await saveEvent({ name: 'Jazz Night', category: 'concert', price: 500 });

      const res = await searchEvents(token, {
        name: 'rock',
        category: 'concert',
        minPrice: 100,
        maxPrice: 1000,
      });

      expect(names(res)).toEqual(['Rock Night']);
    });

    it('returns 200 and an empty list when nothing matches', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Rock Night' });

      const res = await searchEvents(token, { name: 'opera' });

      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([]);
    });

    it('rejects the same filter sent twice with 400', async () => {
      const token = await tokenFor('user');
      const res = await request(app)
        .get('/api/events/search?name=rock&name=jazz')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(400);
    });
  });
});