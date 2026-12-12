const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const db = require('./helpers/db');
const User = require('../src/models/User');
const { Event } = require('../src/models/Event');
const { signToken } = require('../src/utils/token');
const { Booking } = require('../src/models/Booking');

beforeAll(async () => {
  await db.connect();
  // Makes sure the database uses the partial unique index on eventCode.
  await Event.syncIndexes();
});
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

describe('DELETE /api/events/:id', () => {
  describe('authentication and authorisation', () => {
    it('returns 401 when no token is sent', async () => {
      const event = await saveEvent();
      const res = await request(app).delete(`/api/events/${event._id}`);
      expect(res.status).toBe(401);
    });

    it('returns 401 when the token is invalid', async () => {
      const event = await saveEvent();
      const res = await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer('invalid.token.value'));
      expect(res.status).toBe(401);
    });

    it('returns 403 for a non-admin user and leaves the event untouched', async () => {
      const event = await saveEvent();
      const res = await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer(await tokenFor('user')));
      expect(res.status).toBe(403);
      expect((await Event.findById(event._id)).isDeleted).toBeFalsy();
    });
  });

  describe('id validation', () => {
    it('returns 400 for a malformed id', async () => {
      const res = await request(app)
        .delete('/api/events/not-an-id')
        .set(bearer(await tokenFor('admin')));
      expect(res.status).toBe(400);
    });

    it('returns 404 for a well-formed id that does not exist', async () => {
      const res = await request(app)
        .delete(`/api/events/${new mongoose.Types.ObjectId()}`)
        .set(bearer(await tokenFor('admin')));
      expect(res.status).toBe(404);
    });
  });

  describe('soft delete', () => {
    it('returns 200 with a success message when an admin deletes an event', async () => {
      const event = await saveEvent();
      const res = await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer(await tokenFor('admin')));
      expect(res.status).toBe(200);
      expect(res.body.message).toEqual(expect.any(String));
    });

    it('keeps the document in the database flagged as deleted', async () => {
      const event = await saveEvent();
      await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer(await tokenFor('admin')));
      const stored = await Event.findById(event._id);
      expect(stored).not.toBeNull();
      expect(stored.isDeleted).toBe(true);
      expect(stored.deletedAt).toBeInstanceOf(Date);
    });

    it('hides the deleted event from the list and search endpoints', async () => {
      const event = await saveEvent();
      const adminToken = await tokenFor('admin');
      await request(app).delete(`/api/events/${event._id}`).set(bearer(adminToken));

      const list = await request(app).get('/api/events').set(bearer(adminToken));
      const search = await request(app).get('/api/events/search?name=Rock').set(bearer(adminToken));

      expect(list.body.events.map((e) => e.eventCode)).not.toContain('CONC-001');
      expect(search.body.events.map((e) => e.eventCode)).not.toContain('CONC-001');
    });

    it('returns 404 when updating a deleted event', async () => {
      const event = await saveEvent();
      const adminToken = await tokenFor('admin');
      await request(app).delete(`/api/events/${event._id}`).set(bearer(adminToken));
      const res = await request(app)
        .put(`/api/events/${event._id}`)
        .set(bearer(adminToken))
        .send({ price: 750 });
      expect(res.status).toBe(404);
    });

    it.todo('returns 404 when booking a deleted event (add with Feature 10)');
    it.todo('returns 404 when adding seats to a deleted event (add with Feature 9)');

    it('returns 404 when the same event is deleted twice', async () => {
      const event = await saveEvent();
      const adminToken = await tokenFor('admin');
      await request(app).delete(`/api/events/${event._id}`).set(bearer(adminToken));
      const res = await request(app).delete(`/api/events/${event._id}`).set(bearer(adminToken));
      expect(res.status).toBe(404);
    });

    it('can delete an event whose status was set to cancelled', async () => {
      const event = await saveEvent({ status: 'cancelled' });
      const res = await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer(await tokenFor('admin')));
      expect(res.status).toBe(200);
      expect((await Event.findById(event._id)).isDeleted).toBe(true);
    });
  });

  describe('event code confirmation', () => {
    it('deletes when the supplied eventCode matches', async () => {
      const event = await saveEvent();
      const res = await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer(await tokenFor('admin')))
        .send({ eventCode: 'CONC-001' });
      expect(res.status).toBe(200);
      expect((await Event.findById(event._id)).isDeleted).toBe(true);
    });

    it('returns 400 and does not delete when the supplied eventCode is wrong', async () => {
      const event = await saveEvent();
      const res = await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer(await tokenFor('admin')))
        .send({ eventCode: 'WRONG-999' });
      expect(res.status).toBe(400);
      expect((await Event.findById(event._id)).isDeleted).toBeFalsy();
    });

    it('deletes when no eventCode is supplied', async () => {
      const event = await saveEvent();
      const res = await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer(await tokenFor('admin')))
        .send({});
      expect(res.status).toBe(200);
    });
  });

  describe('event code reuse', () => {
    const newEventBody = () => ({
      eventCode: 'CONC-001',
      name: 'Rock Night',
      venue: 'Ahmedabad Arena',
      category: 'concert',
      date: daysFromNow(30).toISOString(),
      price: 500,
      seatsAvailable: 100,
    });

    it('allows a new event to reuse the code of a deleted event', async () => {
      const event = await saveEvent();
      const adminToken = await tokenFor('admin');
      await request(app).delete(`/api/events/${event._id}`).set(bearer(adminToken));
      const res = await request(app)
        .post('/api/events')
        .set(bearer(adminToken))
        .send(newEventBody());
      expect(res.status).toBe(201);
    });

    it('still rejects a duplicate code while the original event is live', async () => {
      await saveEvent();
      const res = await request(app)
        .post('/api/events')
        .set(bearer(await tokenFor('admin')))
        .send(newEventBody());
      expect(res.status).toBe(409);
    });
  });

  describe('existing bookings', () => {
    it('leaves bookings of the deleted event unchanged', async () => {
      const event = await saveEvent();
      const user = await User.create({
        name: 'Test',
        email: 'booker@example.com',
        password: 'not-used-in-these-tests',
      });
      const booking = await Booking.create({
        user: user._id,
        event: event._id,
        tickets: 2,
        pricePerTicket: 500,
        totalPrice: 1000,
      });
      await request(app)
        .delete(`/api/events/${event._id}`)
        .set(bearer(await tokenFor('admin')));
      const stored = await Booking.findById(booking._id);
      expect(stored.status).toBe('confirmed');
      expect(stored.tickets).toBe(2);
    });
   });
});