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
afterEach(() => db.clear());
afterAll(() => db.close());

const { hasEventStarted, assertCanCancel } = require('../src/utils/bookingRules');

const NOW = new Date('2026-12-12T12:00:00Z');
const USER_ID = '64b000000000000000000001';
const OTHER_ID = '64b000000000000000000002';

const confirmedBooking = (overrides = {}) => ({
  user: USER_ID,
  status: 'confirmed',
  ...overrides,
});
const upcomingEvent = { date: new Date('2026-12-20T12:00:00Z') };

describe('hasEventStarted', () => {
  it('is false for an event that starts later', () => {
    expect(hasEventStarted(upcomingEvent, NOW)).toBe(false);
  });

  it('is true for an event that started earlier', () => {
    expect(hasEventStarted({ date: new Date('2026-12-11T12:00:00Z') }, NOW)).toBe(true);
  });

  it('is true at the exact start time', () => {
    expect(hasEventStarted({ date: NOW }, NOW)).toBe(true);
  });
});

describe('assertCanCancel', () => {
  it('passes for the owner of a confirmed booking before the event starts', () => {
    expect(() => assertCanCancel(confirmedBooking(), upcomingEvent, USER_ID, NOW)).not.toThrow();
  });

  it('throws 403 when someone other than the owner asks', () => {
    expect(() => assertCanCancel(confirmedBooking(), upcomingEvent, OTHER_ID, NOW)).toThrow(
      expect.objectContaining({ status: 403 })
    );
  });

  it('throws 409 when the booking is already cancelled', () => {
    const booking = confirmedBooking({ status: 'cancelled' });
    expect(() => assertCanCancel(booking, upcomingEvent, USER_ID, NOW)).toThrow(
      expect.objectContaining({ status: 409 })
    );
  });

  it('throws 409 when the event has already started', () => {
    const started = { date: new Date('2026-12-11T12:00:00Z') };
    expect(() => assertCanCancel(confirmedBooking(), started, USER_ID, NOW)).toThrow(
      expect.objectContaining({ status: 409 })
    );
  });
});

// Saves a user and returns the user and a login token.
async function createUser(email, role = 'user') {
  const user = await User.create({
    name: email.split('@')[0],
    email,
    password: 'not-used-in-these-tests',
    role,
  });
  return { user, token: signToken(user) };
}

const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

let codeNumber = 0;
// Saves an event straight into the database.
const saveEvent = (overrides = {}) => {
  codeNumber += 1;
  return Event.create({
    eventCode: `MINE${String(codeNumber).padStart(3, '0')}`,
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

// Saves a booking straight into the database.
const saveBooking = (user, event, overrides = {}) =>
  Booking.create({
    user: user._id,
    event: event._id,
    tickets: 2,
    pricePerTicket: event.price,
    totalPrice: event.price * 2,
    ...overrides,
  });

const getMyBookings = (token) => {
  const req = request(app).get('/api/bookings/me');
  if (token) req.set({ Authorization: `Bearer ${token}` });
  return req;
};

describe('GET /api/bookings/me', () => {
  describe('authentication', () => {
    it('returns 401 when no token is sent', async () => {
      const res = await getMyBookings(null);
      expect(res.status).toBe(401);
    });

    it('returns 401 when the token is invalid', async () => {
      const res = await getMyBookings('invalid.token.value');
      expect(res.status).toBe(401);
    });

    it('returns 200 for a normal user', async () => {
      const { token } = await createUser('user@example.com');
      const res = await getMyBookings(token);
      expect(res.status).toBe(200);
    });

    it('returns 200 for an admin and shows only the admin\'s own bookings', async () => {
      const { user: admin, token } = await createUser('admin@example.com', 'admin');
      const { user: other } = await createUser('other@example.com');
      const event = await saveEvent();
      const adminBooking = await saveBooking(admin, event);
      await saveBooking(other, event);

      const res = await getMyBookings(token);
      expect(res.status).toBe(200);
      expect(res.body.bookings.map((b) => b.id)).toEqual([String(adminBooking._id)]);
    });
  });

  describe('contents', () => {
    it('returns an empty list when the user has no bookings', async () => {
      const { token } = await createUser('user@example.com');
      const res = await getMyBookings(token);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ bookings: [] });
    });

    it('shows id, tickets, price per ticket, total price, booking time and status', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent({ price: 499.99 });
      const bookedAt = new Date('2026-12-01T10:30:00.000Z');
      const booking = await saveBooking(user, event, {
        tickets: 3,
        pricePerTicket: 499.99,
        totalPrice: 1499.97,
        bookedAt,
      });

      const res = await getMyBookings(token);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0]).toMatchObject({
        id: String(booking._id),
        tickets: 3,
        pricePerTicket: 499.99,
        totalPrice: 1499.97,
        bookedAt: bookedAt.toISOString(),
        status: 'confirmed',
      });
    });

    it('includes a summary of the booked event', async () => {
      const { user, token } = await createUser('user@example.com');
      const date = daysFromNow(10);
      const event = await saveEvent({
        eventCode: 'JAZZ-777',
        name: 'Jazz Evening',
        venue: 'Riverfront Hall',
        category: 'concert',
        date,
      });
      await saveBooking(user, event);

      const res = await getMyBookings(token);
      const summary = res.body.bookings[0].event;
      expect(summary).toEqual({
        id: String(event._id),
        eventCode: 'JAZZ-777',
        name: 'Jazz Evening',
        venue: 'Riverfront Hall',
        category: 'concert',
        date: date.toISOString(),
        status: 'upcoming',
      });
    });

    it('shows only the logged-in user\'s bookings', async () => {
      const { user, token } = await createUser('user@example.com');
      const { user: other } = await createUser('other@example.com');
      const event = await saveEvent();
      const mine = await saveBooking(user, event);
      await saveBooking(other, event);

      const res = await getMyBookings(token);
      expect(res.body.bookings.map((b) => b.id)).toEqual([String(mine._id)]);
    });

    it('lists the newest booking first', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent();
      const oldest = await saveBooking(user, event, { bookedAt: new Date('2026-01-01T00:00:00Z') });
      const newest = await saveBooking(user, event, { bookedAt: new Date('2026-03-01T00:00:00Z') });
      const middle = await saveBooking(user, event, { bookedAt: new Date('2026-02-01T00:00:00Z') });

      const res = await getMyBookings(token);
      expect(res.body.bookings.map((b) => b.id)).toEqual([
        String(newest._id),
        String(middle._id),
        String(oldest._id),
      ]);
    });

    it('includes cancelled bookings', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent();
      await saveBooking(user, event, { status: 'cancelled' });

      const res = await getMyBookings(token);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0].status).toBe('cancelled');
    });

    it('shows the price paid even if the event price changes later', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent({ price: 500 });
      await saveBooking(user, event, { tickets: 2, pricePerTicket: 500, totalPrice: 1000 });
      await Event.updateOne({ _id: event._id }, { price: 900 });

      const res = await getMyBookings(token);
      expect(res.body.bookings[0].pricePerTicket).toBe(500);
      expect(res.body.bookings[0].totalPrice).toBe(1000);
    });

    it('still lists a booking whose event was soft-deleted', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent({ eventCode: 'GONE-001' });
      await saveBooking(user, event);
      await Event.updateOne({ _id: event._id }, { isDeleted: true, deletedAt: new Date() });

      const res = await getMyBookings(token);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0].event.eventCode).toBe('GONE-001');
    });

    it('does not expose _id or __v anywhere in the response', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent();
      await saveBooking(user, event);

      const res = await getMyBookings(token);
      const text = JSON.stringify(res.body);
      expect(text).not.toContain('"_id"');
      expect(text).not.toContain('"__v"');
    });
  });

  describe('canCancel flag', () => {
    it('is true for a confirmed booking of an event that has not started', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent({ date: daysFromNow(5) });
      await saveBooking(user, event);

      const res = await getMyBookings(token);
      expect(res.body.bookings[0].canCancel).toBe(true);
    });

    it('is false for a cancelled booking', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent({ date: daysFromNow(5) });
      await saveBooking(user, event, { status: 'cancelled' });

      const res = await getMyBookings(token);
      expect(res.body.bookings[0].canCancel).toBe(false);
    });

    it('is false when the event has already started', async () => {
      const { user, token } = await createUser('user@example.com');
      const event = await saveEvent({ date: daysFromNow(-1) });
      await saveBooking(user, event);

      const res = await getMyBookings(token);
      expect(res.body.bookings[0].canCancel).toBe(false);
    });
  });
});