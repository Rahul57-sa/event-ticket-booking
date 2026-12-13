const request = require('supertest');
const app = require('../src/app');
const db = require('./helpers/db');
const User = require('../src/models/User');
const { Event } = require('../src/models/Event');
const { Booking } = require('../src/models/Booking');
const { signToken } = require('../src/utils/token');
const { completePastEvents } = require('../src/services/eventStatusService');

beforeAll(async () => {
  await db.connect();
  await Event.syncIndexes();
});
afterEach(() => db.clear());
afterAll(() => db.close());

async function loginAs(role, email = `${role}@example.com`) {
  const user = await User.create({ name: 'Test', email, password: 'not-used-in-these-tests', role });
  return { user, token: signToken(user) };
}

const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

let codeNumber = 0;
const saveEvent = (overrides = {}) => {
  codeNumber += 1;
  return Event.create({
    eventCode: `DONE${String(codeNumber).padStart(3, '0')}`,
    name: 'Rock Night',
    venue: 'Ahmedabad Arena',
    category: 'concert',
    date: daysFromNow(30),
    price: 500,
    seatsAvailable: 100,
    status: 'upcoming',
    ...overrides,
  });
};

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

const statusOfEvent = async (id) => (await Event.findById(id)).status;
const auth = (req, token) => req.set({ Authorization: `Bearer ${token}` });

describe('completing events whose date has passed', () => {
  describe('completePastEvents', () => {
    it('marks upcoming events whose date has passed as completed', async () => {
      const past = await saveEvent({ date: daysFromNow(-1) });
      await completePastEvents();
      expect(await statusOfEvent(past._id)).toBe('completed');
    });

    it('leaves future, cancelled and already completed events as they are', async () => {
      const future = await saveEvent({ date: daysFromNow(5) });
      const cancelled = await saveEvent({ date: daysFromNow(-1), status: 'cancelled' });
      const completed = await saveEvent({ date: daysFromNow(-2), status: 'completed' });
      await completePastEvents();
      expect(await statusOfEvent(future._id)).toBe('upcoming');
      expect(await statusOfEvent(cancelled._id)).toBe('cancelled');
      expect(await statusOfEvent(completed._id)).toBe('completed');
    });

    it('returns how many events it completed', async () => {
      await saveEvent({ date: daysFromNow(-1) });
      await saveEvent({ date: daysFromNow(-3) });
      await saveEvent({ date: daysFromNow(4) });
      expect(await completePastEvents()).toBe(2);
    });

    it('completes an event once the given time passes its date', async () => {
      const event = await saveEvent({ date: daysFromNow(2) });
      await completePastEvents(daysFromNow(3));
      expect(await statusOfEvent(event._id)).toBe('completed');
    });
  });

  describe('listing and searching', () => {
    it('lists a past event with status completed, and stores that status', async () => {
      const { token } = await loginAs('user');
      const past = await saveEvent({ date: daysFromNow(-1) });
      const res = await auth(request(app).get('/api/events'), token);
      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].status).toBe('completed');
      expect(await statusOfEvent(past._id)).toBe('completed');
    });

    it('stores the completed status when events are searched', async () => {
      const { token } = await loginAs('user');
      const past = await saveEvent({ date: daysFromNow(-1) });
      await auth(request(app).get('/api/events/search'), token);
      expect(await statusOfEvent(past._id)).toBe('completed');
    });
  });

  describe('booking tickets', () => {
    it('refuses booking an event whose date has passed and marks it completed', async () => {
      const { token } = await loginAs('user');
      const past = await saveEvent({ date: daysFromNow(-1) });
      const res = await auth(request(app).post(`/api/events/${past._id}/book`), token).send({ tickets: 1 });
      expect(res.status).toBe(409);
      expect(await Booking.countDocuments()).toBe(0);
      expect((await Event.findById(past._id)).seatsAvailable).toBe(100);
      expect(await statusOfEvent(past._id)).toBe('completed');
    });

    it('refuses booking an event already marked completed', async () => {
      const { token } = await loginAs('user');
      const done = await saveEvent({ status: 'completed' });
      const res = await auth(request(app).post(`/api/events/${done._id}/book`), token).send({ tickets: 1 });
      expect(res.status).toBe(409);
      expect(await Booking.countDocuments()).toBe(0);
    });
  });

  describe('cancelling a booking', () => {
    it('refuses cancelling a booking for an event whose date has passed and marks it completed', async () => {
      const { user, token } = await loginAs('user');
      const past = await saveEvent({ date: daysFromNow(-1), seatsAvailable: 98 });
      const booking = await saveBooking(user, past);
      const res = await auth(request(app).post(`/api/bookings/${booking._id}/cancel`), token);
      expect(res.status).toBe(409);
      expect((await Booking.findById(booking._id)).status).toBe('confirmed');
      expect((await Event.findById(past._id)).seatsAvailable).toBe(98);
      expect(await statusOfEvent(past._id)).toBe('completed');
    });

    it('refuses cancelling a booking for an event marked completed, even with a future date', async () => {
      const { user, token } = await loginAs('user');
      const done = await saveEvent({ status: 'completed', seatsAvailable: 98 });
      const booking = await saveBooking(user, done);
      const res = await auth(request(app).post(`/api/bookings/${booking._id}/cancel`), token);
      expect(res.status).toBe(409);
      expect((await Booking.findById(booking._id)).status).toBe('confirmed');
      expect((await Event.findById(done._id)).seatsAvailable).toBe(98);
    });

    it('shows canCancel as false in my bookings for a completed event', async () => {
      const { user, token } = await loginAs('user');
      const done = await saveEvent({ status: 'completed' });
      await saveBooking(user, done);
      const res = await auth(request(app).get('/api/bookings/me'), token);
      expect(res.body.bookings[0].canCancel).toBe(false);
      expect(res.body.bookings[0].event.status).toBe('completed');
    });
  });
});