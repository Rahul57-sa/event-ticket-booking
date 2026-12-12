const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const db = require('./helpers/db');
const User = require('../src/models/User');
const { Event } = require('../src/models/Event');
const { Booking } = require('../src/models/Booking');
const { signToken } = require('../src/utils/token');

beforeAll(async () => {
  await db.connect();
  await Event.syncIndexes();
});
afterEach(() => {
  jest.restoreAllMocks();
  return db.clear();
});
afterAll(() => db.close());

// Saves a user with the given role and returns the user and a login token.
async function loginAs(role) {
  const user = await User.create({
    name: 'Test',
    email: `${role}@example.com`,
    password: 'not-used-in-these-tests',
    role,
  });
  return { user, token: signToken(user) };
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

// Sends POST /api/events/:id/book. Pass token = null to send no token.
const book = (id, token, body) => {
  const req = request(app).post(`/api/events/${id}/book`);
  if (token) req.set({ Authorization: `Bearer ${token}` });
  return req.send(body);
};

const seatsOf = async (id) => (await Event.findById(id)).seatsAvailable;
const bookingCount = () => Booking.countDocuments();

describe('POST /api/events/:id/book', () => {
  describe('authentication', () => {
    it('returns 401 when no token is sent', async () => {
      const event = await saveEvent();
      const res = await book(event._id, null, { tickets: 1 });
      expect(res.status).toBe(401);
      expect(await bookingCount()).toBe(0);
    });

    it('returns 401 when the token is invalid', async () => {
      const event = await saveEvent();
      const res = await book(event._id, 'invalid.token.value', { tickets: 1 });
      expect(res.status).toBe(401);
    });

    it('lets a logged-in user book', async () => {
      const event = await saveEvent();
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 1 });
      expect(res.status).toBe(201);
    });

    it('lets an admin book too', async () => {
      const event = await saveEvent();
      const { token } = await loginAs('admin');
      const res = await book(event._id, token, { tickets: 1 });
      expect(res.status).toBe(201);
    });
  });

  describe('id validation', () => {
    it('returns 400 for a malformed id', async () => {
      const { token } = await loginAs('user');
      const res = await book('not-an-id', token, { tickets: 1 });
      expect(res.status).toBe(400);
    });

    it('returns 404 for a well-formed id that does not exist', async () => {
      const { token } = await loginAs('user');
      const res = await book(new mongoose.Types.ObjectId(), token, { tickets: 1 });
      expect(res.status).toBe(404);
    });

    it('checks the tickets before looking the event up (400, not 404)', async () => {
      const { token } = await loginAs('user');
      const res = await book(new mongoose.Types.ObjectId(), token, { tickets: 0 });
      expect(res.status).toBe(400);
    });
  });

  describe('tickets validation', () => {
    it.each([
      ['tickets missing', {}],
      ['tickets of 0', { tickets: 0 }],
      ['a negative number', { tickets: -2 }],
      ['a number that is not whole', { tickets: 2.5 }],
      ['text instead of a number', { tickets: '2' }],
      ['null', { tickets: null }],
      ['an array', { tickets: [2] }],
      ['an object', { tickets: { count: 2 } }],
      ['a boolean', { tickets: true }],
    ])('returns 400, saves no booking and keeps the seats for %s', async (label, body) => {
      const event = await saveEvent();
      const { token } = await loginAs('user');
      const res = await book(event._id, token, body);
      expect(res.status).toBe(400);
      expect(res.body.message).toEqual(expect.any(String));
      expect(await bookingCount()).toBe(0);
      expect(await seatsOf(event._id)).toBe(100);
    });
  });

  describe('seat limits', () => {
    it('returns 400 with a clear message when more tickets than seats are asked for', async () => {
      const event = await saveEvent({ seatsAvailable: 5 });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 6 });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/5/);
      expect(await bookingCount()).toBe(0);
      expect(await seatsOf(event._id)).toBe(5);
    });

    it('allows booking exactly the remaining seats', async () => {
      const event = await saveEvent({ seatsAvailable: 5 });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 5 });
      expect(res.status).toBe(201);
      expect(await seatsOf(event._id)).toBe(0);
    });

    it('returns 400 for a sold-out event', async () => {
      const event = await saveEvent({ seatsAvailable: 0 });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 1 });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/sold out/i);
      expect(await bookingCount()).toBe(0);
    });
  });

  describe('successful booking', () => {
    it('reduces the seats available by the number of tickets', async () => {
      const event = await saveEvent();
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 4 });
      expect(res.status).toBe(201);
      expect(await seatsOf(event._id)).toBe(96);
    });

    it('stores and returns the booking with user, event, tickets, status and date', async () => {
      const event = await saveEvent();
      const { user, token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 3 });

      const { booking } = res.body;
      expect(booking.user).toBe(String(user._id));
      expect(booking.event).toBe(String(event._id));
      expect(booking.tickets).toBe(3);
      expect(booking.status).toBe('confirmed');
      expect(Math.abs(Date.now() - new Date(booking.bookedAt).getTime())).toBeLessThan(10000);

      const stored = await Booking.findById(booking.id);
      expect(stored).not.toBeNull();
      expect(String(stored.user)).toBe(String(user._id));
      expect(stored.tickets).toBe(3);
    });

    it('calculates the total price as ticket price times tickets', async () => {
      const event = await saveEvent({ price: 500 });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 4 });
      expect(res.body.booking.pricePerTicket).toBe(500);
      expect(res.body.booking.totalPrice).toBe(2000);
    });

    it('rounds the total price to 2 decimals', async () => {
      const event = await saveEvent({ price: 499.99 });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 3 });
      expect(res.body.booking.totalPrice).toBe(1499.97);
    });

    it('keeps the old price on a booking after the event price changes', async () => {
      const event = await saveEvent({ price: 500 });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 2 });
      await Event.updateOne({ _id: event._id }, { price: 900 });

      const stored = await Booking.findById(res.body.booking.id);
      expect(stored.pricePerTicket).toBe(500);
      expect(stored.totalPrice).toBe(1000);
    });

    it('lets the same user book the same event more than once', async () => {
      const event = await saveEvent();
      const { token } = await loginAs('user');
      await book(event._id, token, { tickets: 2 });
      await book(event._id, token, { tickets: 3 });
      expect(await bookingCount()).toBe(2);
      expect(await seatsOf(event._id)).toBe(95);
    });

    it('ignores price, user and status sent in the body', async () => {
      const event = await saveEvent({ price: 500 });
      const { user, token } = await loginAs('user');
      const other = new mongoose.Types.ObjectId();
      const res = await book(event._id, token, {
        tickets: 2,
        totalPrice: 1,
        pricePerTicket: 1,
        status: 'cancelled',
        user: other,
      });
      expect(res.status).toBe(201);
      expect(res.body.booking.totalPrice).toBe(1000);
      expect(res.body.booking.status).toBe('confirmed');
      expect(res.body.booking.user).toBe(String(user._id));
    });
  });

  describe('event state', () => {
    it('returns 404 for a deleted event', async () => {
      const event = await saveEvent({ isDeleted: true, deletedAt: new Date() });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 1 });
      expect(res.status).toBe(404);
      expect(await bookingCount()).toBe(0);
      expect(await seatsOf(event._id)).toBe(100);
    });

    it('returns 409 for a cancelled event', async () => {
      const event = await saveEvent({ status: 'cancelled' });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 1 });
      expect(res.status).toBe(409);
      expect(await bookingCount()).toBe(0);
      expect(await seatsOf(event._id)).toBe(100);
    });

    it('returns 409 for an event that has already started', async () => {
      const event = await saveEvent({ date: daysFromNow(-1) });
      const { token } = await loginAs('user');
      const res = await book(event._id, token, { tickets: 1 });
      expect(res.status).toBe(409);
      expect(await bookingCount()).toBe(0);
      expect(await seatsOf(event._id)).toBe(100);
    });
  });

  describe('concurrency and safety', () => {
    it('never sells more seats than exist when many requests arrive together', async () => {
      const event = await saveEvent({ seatsAvailable: 5 });
      const { token } = await loginAs('user');
      const responses = await Promise.all(
        Array.from({ length: 8 }, () => book(event._id, token, { tickets: 1 }))
      );
      const statuses = responses.map((res) => res.status);
      expect(statuses.filter((s) => s === 201)).toHaveLength(5);
      expect(statuses.filter((s) => s === 400)).toHaveLength(3);
      expect(await seatsOf(event._id)).toBe(0);
      expect(await bookingCount()).toBe(5);
    });

    it('lets only one of two competing multi-ticket requests succeed', async () => {
      const event = await saveEvent({ seatsAvailable: 5 });
      const { token } = await loginAs('user');
      const responses = await Promise.all([
        book(event._id, token, { tickets: 3 }),
        book(event._id, token, { tickets: 3 }),
      ]);
      const statuses = responses.map((res) => res.status).sort();
      expect(statuses).toEqual([201, 400]);
      expect(await seatsOf(event._id)).toBe(2);
      expect(await bookingCount()).toBe(1);
    });

    it('gives the seats back when the booking cannot be saved', async () => {
      const event = await saveEvent();
      const { token } = await loginAs('user');
      jest.spyOn(console, 'error').mockImplementation(() => {});
      jest.spyOn(Booking, 'create').mockRejectedValueOnce(new Error('database down'));

      const res = await book(event._id, token, { tickets: 4 });
      expect(res.status).toBe(500);
      expect(await seatsOf(event._id)).toBe(100);
      expect(await bookingCount()).toBe(0);
    });
  });
});