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
async function loginAs(role, email = `${role}@example.com`) {
  const user = await User.create({
    name: 'Test',
    email,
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

// Saves a confirmed booking straight into the database, bypassing the API.
const saveBooking = (user, event, overrides = {}) =>
  Booking.create({
    user: user._id,
    event: event._id,
    tickets: 2,
    pricePerTicket: event.price,
    totalPrice: event.price * 2,
    status: 'confirmed',
    ...overrides,
  });

// Sends POST /api/bookings/:id/cancel. Pass token = null to send no token.
const cancel = (id, token) => {
  const req = request(app).post(`/api/bookings/${id}/cancel`);
  if (token) req.set({ Authorization: `Bearer ${token}` });
  return req.send();
};

const seatsOf = async (id) => (await Event.findById(id)).seatsAvailable;
const statusOf = async (id) => (await Booking.findById(id)).status;

describe('POST /api/bookings/:id/cancel', () => {
  describe('authentication', () => {
    it('returns 401 when no token is sent', async () => {
      const { user } = await loginAs('user');
      const event = await saveEvent();
      const booking = await saveBooking(user, event);
      const res = await cancel(booking._id, null);
      expect(res.status).toBe(401);
      expect(await statusOf(booking._id)).toBe('confirmed');
    });

    it('returns 401 when the token is invalid', async () => {
      const { user } = await loginAs('user');
      const event = await saveEvent();
      const booking = await saveBooking(user, event);
      const res = await cancel(booking._id, 'invalid.token.value');
      expect(res.status).toBe(401);
    });
  });

  describe('id validation', () => {
    it('returns 400 for a malformed booking id', async () => {
      const { token } = await loginAs('user');
      const res = await cancel('not-an-id', token);
      expect(res.status).toBe(400);
    });

    it('returns 404 for a well-formed id that does not exist', async () => {
      const { token } = await loginAs('user');
      const res = await cancel(new mongoose.Types.ObjectId(), token);
      expect(res.status).toBe(404);
    });
  });

  describe('ownership', () => {
    it('returns 403 when another user tries to cancel the booking', async () => {
      const { user } = await loginAs('user', 'owner@example.com');
      const { token: otherToken } = await loginAs('user', 'other@example.com');
      const event = await saveEvent();
      const booking = await saveBooking(user, event);

      const res = await cancel(booking._id, otherToken);
      expect(res.status).toBe(403);
      expect(await statusOf(booking._id)).toBe('confirmed');
      expect(await seatsOf(event._id)).toBe(100);
    });

    it('returns 403 when an admin tries to cancel someone else\'s booking', async () => {
      const { user } = await loginAs('user');
      const { token: adminToken } = await loginAs('admin');
      const event = await saveEvent();
      const booking = await saveBooking(user, event);

      const res = await cancel(booking._id, adminToken);
      expect(res.status).toBe(403);
      expect(await statusOf(booking._id)).toBe('confirmed');
    });
  });

  describe('successful cancellation', () => {
    it('marks the booking as cancelled and returns it', async () => {
      const { user, token } = await loginAs('user');
      const event = await saveEvent();
      const booking = await saveBooking(user, event);

      const res = await cancel(booking._id, token);
      expect(res.status).toBe(200);
      expect(res.body.booking.status).toBe('cancelled');
      expect(await statusOf(booking._id)).toBe('cancelled');
    });

    it('returns the tickets to the seats available', async () => {
      const { user, token } = await loginAs('user');
      const event = await saveEvent({ seatsAvailable: 98 });
      const booking = await saveBooking(user, event, { tickets: 2 });

      const res = await cancel(booking._id, token);
      expect(res.status).toBe(200);
      expect(await seatsOf(event._id)).toBe(100);
    });
  });

  describe('event state', () => {
    it('returns 409 and keeps the booking when the event has already started', async () => {
      const { user, token } = await loginAs('user');
      const event = await saveEvent({ date: daysFromNow(-1), seatsAvailable: 98 });
      const booking = await saveBooking(user, event, { tickets: 2 });

      const res = await cancel(booking._id, token);
      expect(res.status).toBe(409);
      expect(await statusOf(booking._id)).toBe('confirmed');
      expect(await seatsOf(event._id)).toBe(98);
    });
  });

  describe('double cancellation', () => {
    it('returns 409 and does not return the tickets a second time', async () => {
      const { user, token } = await loginAs('user');
      const event = await saveEvent({ seatsAvailable: 98 });
      const booking = await saveBooking(user, event, { tickets: 2 });

      await cancel(booking._id, token);
      const res = await cancel(booking._id, token);

      expect(res.status).toBe(409);
      expect(await seatsOf(event._id)).toBe(100);
      expect(await statusOf(booking._id)).toBe('cancelled');
    });
  });

  describe('safety', () => {
    it('keeps the booking confirmed when the seats cannot be returned', async () => {
      const { user, token } = await loginAs('user');
      const event = await saveEvent({ seatsAvailable: 98 });
      const booking = await saveBooking(user, event, { tickets: 2 });
      jest.spyOn(console, 'error').mockImplementation(() => {});
      jest.spyOn(Event, 'updateOne').mockRejectedValueOnce(new Error('database down'));

      const res = await cancel(booking._id, token);
      expect(res.status).toBe(500);
      expect(await statusOf(booking._id)).toBe('confirmed');
      expect(await seatsOf(event._id)).toBe(98);
    });
  });
});