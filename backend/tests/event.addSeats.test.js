const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const db = require('./helpers/db');
const User = require('../src/models/User');
const { Event } = require('../src/models/Event');
const { signToken } = require('../src/utils/token');

beforeAll(() => db.connect());
afterEach(() => db.clear());
afterAll(() => db.close());

// Saves a user with the given role and returns a login token for them.
async function tokenFor(role) {
  const user = await User.create({
    name: 'Test',
    email: `${role}@example.com`,
    password: 'not-used-in-these-tests',
    role,
  });
  return signToken(user);
}

const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

// Saves an event straight into the database, bypassing the API.
const saveEvent = (overrides = {}) =>
  Event.create({
    eventCode: 'CONC-001',
    name: 'Rock Night',
    venue: 'Ahmedabad Arena',
    category: 'concert',
    date: daysFromNow(30),
    price: 500,
    seatsAvailable: 100,
    status: 'upcoming',
    ...overrides,
  });

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

// Sends POST /api/events/:id/add-seats. Pass token = null to send no token.
const addSeats = (id, token, body) => {
  const req = request(app).post(`/api/events/${id}/add-seats`);
  if (token) req.set(bearer(token));
  return req.send(body);
};

const storedSeats = async (id) => (await Event.findById(id)).seatsAvailable;

describe('POST /api/events/:id/add-seats', () => {
  describe('authentication and authorisation', () => {
    it('returns 401 when no token is sent', async () => {
      const event = await saveEvent();
      const res = await addSeats(event._id, null, { seats: 10 });
      expect(res.status).toBe(401);
    });

    it('returns 401 when the token is invalid', async () => {
      const event = await saveEvent();
      const res = await addSeats(event._id, 'invalid.token.value', { seats: 10 });
      expect(res.status).toBe(401);
    });

    it('returns 403 for a non-admin user and leaves the seats unchanged', async () => {
      const event = await saveEvent();
      const res = await addSeats(event._id, await tokenFor('user'), { seats: 10 });
      expect(res.status).toBe(403);
      expect(await storedSeats(event._id)).toBe(100);
    });
  });

  describe('id validation', () => {
    it('returns 400 for a malformed id', async () => {
      const res = await addSeats('not-an-id', await tokenFor('admin'), { seats: 10 });
      expect(res.status).toBe(400);
    });

    it('returns 404 for a well-formed id that does not exist', async () => {
      const res = await addSeats(new mongoose.Types.ObjectId(), await tokenFor('admin'), {
        seats: 10,
      });
      expect(res.status).toBe(404);
    });

    it('checks the seats before looking the event up (400, not 404)', async () => {
      const res = await addSeats(new mongoose.Types.ObjectId(), await tokenFor('admin'), {
        seats: 0,
      });
      expect(res.status).toBe(400);
    });
  });

  describe('seats validation', () => {
    it.each([
      ['seats missing', {}],
      ['seats of 0', { seats: 0 }],
      ['a negative number', { seats: -5 }],
      ['a number that is not whole', { seats: 2.5 }],
      ['text instead of a number', { seats: '50' }],
      ['null', { seats: null }],
      ['an array', { seats: [10] }],
      ['an object', { seats: { amount: 10 } }],
      ['a boolean', { seats: true }],
    ])('returns 400 and keeps the seats unchanged for %s', async (label, body) => {
      const event = await saveEvent();
      const res = await addSeats(event._id, await tokenFor('admin'), body);
      expect(res.status).toBe(400);
      expect(res.body.message).toEqual(expect.any(String));
      expect(await storedSeats(event._id)).toBe(100);
    });
  });

  describe('adding seats', () => {
    it('adds the seats and returns the updated event', async () => {
      const event = await saveEvent();
      const res = await addSeats(event._id, await tokenFor('admin'), { seats: 50 });
      expect(res.status).toBe(200);
      expect(res.body.event.id).toBe(String(event._id));
      expect(res.body.event.seatsAvailable).toBe(150);
      expect(await storedSeats(event._id)).toBe(150);
    });

    it('allows adding exactly one seat', async () => {
      const event = await saveEvent();
      const res = await addSeats(event._id, await tokenFor('admin'), { seats: 1 });
      expect(res.status).toBe(200);
      expect(res.body.event.seatsAvailable).toBe(101);
    });

    it('accumulates when seats are added more than once', async () => {
      const event = await saveEvent();
      const adminToken = await tokenFor('admin');
      await addSeats(event._id, adminToken, { seats: 10 });
      await addSeats(event._id, adminToken, { seats: 15 });
      expect(await storedSeats(event._id)).toBe(125);
    });

    it('adds seats to a sold-out event', async () => {
      const event = await saveEvent({ seatsAvailable: 0 });
      const res = await addSeats(event._id, await tokenFor('admin'), { seats: 20 });
      expect(res.status).toBe(200);
      expect(res.body.event.seatsAvailable).toBe(20);
    });

    it('changes only the seats and ignores other fields in the body', async () => {
      const event = await saveEvent();
      const res = await addSeats(event._id, await tokenFor('admin'), {
        seats: 10,
        price: 1,
        status: 'cancelled',
        eventCode: 'HACKED',
      });
      expect(res.status).toBe(200);
      const stored = await Event.findById(event._id);
      expect(stored.price).toBe(500);
      expect(stored.status).toBe('upcoming');
      expect(stored.eventCode).toBe('CONC-001');
    });

    it('does not lose seats when several requests arrive at the same time', async () => {
      const event = await saveEvent();
      const adminToken = await tokenFor('admin');
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => addSeats(event._id, adminToken, { seats: 10 }))
      );
      responses.forEach((res) => expect(res.status).toBe(200));
      expect(await storedSeats(event._id)).toBe(150);
    });
  });

  describe('event state', () => {
    it('returns 404 for a deleted event and leaves the seats unchanged', async () => {
      const event = await saveEvent({ isDeleted: true, deletedAt: new Date() });
      const res = await addSeats(event._id, await tokenFor('admin'), { seats: 10 });
      expect(res.status).toBe(404);
      expect(await storedSeats(event._id)).toBe(100);
    });

    it('returns 409 for a cancelled event and leaves the seats unchanged', async () => {
      const event = await saveEvent({ status: 'cancelled' });
      const res = await addSeats(event._id, await tokenFor('admin'), { seats: 10 });
      expect(res.status).toBe(409);
      expect(await storedSeats(event._id)).toBe(100);
    });

    it('returns 409 for an event that has already started', async () => {
      const event = await saveEvent({ date: daysFromNow(-1) });
      const res = await addSeats(event._id, await tokenFor('admin'), { seats: 10 });
      expect(res.status).toBe(409);
      expect(await storedSeats(event._id)).toBe(100);
    });
  });
});