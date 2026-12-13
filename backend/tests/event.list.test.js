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

// Saves an event straight into the database, bypassing the API. The API
// refuses past dates and always sets status "upcoming", so tests that need
// past, cancelled or sold-out events must save them this way.
let codeNumber = 0;
const saveEvent = (overrides = {}) => {
  codeNumber += 1;
  return Event.create({
    eventCode: `TEST${String(codeNumber).padStart(3, '0')}`,
    name: 'Rock Night',
    venue: 'Ahmedabad Arena',
    category: 'concert',
    date: daysFromNow(7),
    price: 500,
    seatsAvailable: 100,
    status: 'upcoming',
    ...overrides,
  });
};

// Sends GET /api/events with a token.
const getEvents = (token) =>
  request(app).get('/api/events').set('Authorization', `Bearer ${token}`);

describe('GET /api/events', () => {
  describe('who may view the list', () => {
    it('rejects a request with no token', async () => {
      const res = await request(app).get('/api/events');
      expect(res.status).toBe(401);
    });

    it('rejects an invalid token', async () => {
      const res = await getEvents('not.a.token');
      expect(res.status).toBe(401);
    });

    it('lets a normal user view the list', async () => {
      const token = await tokenFor('user');
      const res = await getEvents(token);
      expect(res.status).toBe(200);
    });

    it('lets an admin view the list', async () => {
      const token = await tokenFor('admin');
      const res = await getEvents(token);
      expect(res.status).toBe(200);
    });
  });

  describe('what the list contains', () => {
    it('returns each event with all its fields', async () => {
      const token = await tokenFor('user');
      const saved = await saveEvent({ eventCode: 'ROCCON001' });

      const res = await getEvents(token);

      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0]).toMatchObject({
        id: saved._id.toString(),
        eventCode: 'ROCCON001',
        name: 'Rock Night',
        venue: 'Ahmedabad Arena',
        category: 'concert',
        price: 500,
        seatsAvailable: 100,
        status: 'upcoming',
      });
      expect(new Date(res.body.events[0].date).toISOString()).toBe(saved.date.toISOString());
    });

    it('does not expose database internals', async () => {
      const token = await tokenFor('user');
      await saveEvent();

      const res = await getEvents(token);

      expect(res.body.events[0]._id).toBeUndefined();
      expect(res.body.events[0].__v).toBeUndefined();
    });

    it('returns an empty list when there are no events', async () => {
      const token = await tokenFor('user');
      const res = await getEvents(token);

      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([]);
    });

    it('shows a past event as completed, not upcoming', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Old Show', date: daysFromNow(-1) });
      await saveEvent({ name: 'New Show' });

      const res = await getEvents(token);

      const old = res.body.events.find((e) => e.name === 'Old Show');
      expect(old.status).toBe('completed');
      expect(res.body.events).toHaveLength(2);
    });

    it('shows a cancelled event with status cancelled', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Cancelled Show', status: 'cancelled' });
      await saveEvent({ name: 'Live Show' });

      const res = await getEvents(token);

      const pairs = res.body.events.map((e) => [e.name, e.status]).sort();
      expect(pairs).toEqual([
        ['Cancelled Show', 'cancelled'],
        ['Live Show', 'upcoming'],
      ]);
    });

    it('shows a completed event with status completed', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Finished Show', status: 'completed' });
      await saveEvent({ name: 'Live Show' });

      const res = await getEvents(token);

      expect(res.body.events.map((e) => [e.name, e.status])).toEqual([
        ['Finished Show', 'completed'],
        ['Live Show', 'upcoming'],
      ]);
    });

    it('still lists a sold-out event, showing 0 seats', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'Sold Out Show', seatsAvailable: 0 });

      const res = await getEvents(token);

      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].seatsAvailable).toBe(0);
    });
  });

  describe('order of the list', () => {
    it('sorts events by date, soonest first', async () => {
      const token = await tokenFor('user');
      await saveEvent({ name: 'In 5 days', date: daysFromNow(5) });
      await saveEvent({ name: 'In 1 day', date: daysFromNow(1) });
      await saveEvent({ name: 'In 3 days', date: daysFromNow(3) });

      const res = await getEvents(token);

      expect(res.body.events.map((e) => e.name)).toEqual(['In 1 day', 'In 3 days', 'In 5 days']);
    });
  });
});