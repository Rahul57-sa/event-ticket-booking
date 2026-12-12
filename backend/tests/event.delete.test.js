const request = require('supertest');
const app = require('../src/app');
const db = require('./helpers/db');
const User = require('../src/models/User');
const { Event } = require('../src/models/Event');
const { signToken } = require('../src/utils/token');

beforeAll(() => db.connect());
afterEach(() => db.clear());
afterAll(() => db.close());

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

let codeNumber = 0;
const saveEvent = (overrides = {}) => {
  codeNumber += 1;
  return Event.create({
    eventCode: `TEST${String(codeNumber).padStart(3, '0')}`,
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

const deleteEvent = (token, identifier) =>
  request(app)
    .delete(`/api/events/${encodeURIComponent(identifier)}`)
    .set('Authorization', `Bearer ${token}`);

describe('DELETE /api/events/:id', () => {
  describe('1. only an admin may delete', () => {
    it('rejects a request with no token and leaves event in db', async () => {
      const saved = await saveEvent();
      const res = await request(app).delete(`/api/events/${saved._id}`);

      expect(res.status).toBe(401);
      expect(await Event.findById(saved._id)).not.toBeNull();
    });

    it('rejects an invalid token', async () => {
      const saved = await saveEvent();
      const res = await deleteEvent('not.a.token', saved._id.toString());

      expect(res.status).toBe(401);
      expect(await Event.findById(saved._id)).not.toBeNull();
    });

    it('rejects a normal user with 403 and leaves event in db', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('user');

      const res = await deleteEvent(token, saved._id.toString());

      expect(res.status).toBe(403);
      expect(await Event.findById(saved._id)).not.toBeNull();
    });

    it('rejects a normal user with 403 even when the id does not exist', async () => {
      const token = await tokenFor('user');
      const res = await deleteEvent(token, '507f1f77bcf86cd799439011');

      expect(res.status).toBe(403);
    });
  });

  describe('2. which event (id or eventCode)', () => {
    it.each(['bad code!', '@@@', 'X'.repeat(21)])(
      'rejects invalid identifier "%s" with 400',
      async (badIdentifier) => {
        const token = await tokenFor('admin');
        const res = await deleteEvent(token, badIdentifier);

        expect(res.status).toBe(400);
        expect(res.body.message).toBeDefined();
      }
    );

    it('returns 404 for a valid ObjectId that belongs to no event', async () => {
      const token = await tokenFor('admin');
      const res = await deleteEvent(token, '507f1f77bcf86cd799439011');

      expect(res.status).toBe(404);
    });

    it('returns 404 for an eventCode that belongs to no event', async () => {
      const token = await tokenFor('admin');
      const res = await deleteEvent(token, 'NOPE999');

      expect(res.status).toBe(404);
    });
  });

  describe('3. deletion behavior', () => {
    it('deletes an event by MongoDB id and returns message and deleted event', async () => {
      const saved = await saveEvent({ eventCode: 'ROCCON001' });
      const token = await tokenFor('admin');

      const res = await deleteEvent(token, saved._id.toString());

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Event deleted');
      expect(res.body.event).toMatchObject({
        id: saved._id.toString(),
        eventCode: 'ROCCON001',
        name: 'Rock Night',
      });
      expect(res.body.event._id).toBeUndefined();
      expect(await Event.findById(saved._id)).toBeNull();
    });

    it('deletes an event by eventCode (case-insensitive)', async () => {
      const saved = await saveEvent({ eventCode: 'ROCCON001' });
      const token = await tokenFor('admin');

      const res = await deleteEvent(token, 'roccon001');

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Event deleted');
      expect(res.body.event.id).toBe(saved._id.toString());
      expect(await Event.findById(saved._id)).toBeNull();
    });

    it('removes the deleted event from GET /api/events', async () => {
      const saved = await saveEvent({ eventCode: 'ROCCON001' });
      const token = await tokenFor('admin');

      await deleteEvent(token, saved._id.toString());
      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${token}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.events).toEqual([]);
    });

    it('does not delete other events', async () => {
      const first = await saveEvent({ eventCode: 'FIRST001' });
      const second = await saveEvent({ eventCode: 'SECOND002' });
      const token = await tokenFor('admin');

      const res = await deleteEvent(token, first._id.toString());

      expect(res.status).toBe(200);
      expect(await Event.findById(first._id)).toBeNull();
      expect(await Event.findById(second._id)).not.toBeNull();
    });

    it('allows deleting a cancelled event', async () => {
      const saved = await saveEvent({ status: 'cancelled' });
      const token = await tokenFor('admin');

      const res = await deleteEvent(token, saved._id.toString());

      expect(res.status).toBe(200);
      expect(await Event.findById(saved._id)).toBeNull();
    });

    it('allows deleting a past event', async () => {
      const saved = await saveEvent({ date: daysFromNow(-2) });
      const token = await tokenFor('admin');

      const res = await deleteEvent(token, saved._id.toString());

      expect(res.status).toBe(200);
      expect(await Event.findById(saved._id)).toBeNull();
    });
  });
});
