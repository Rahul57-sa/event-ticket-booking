const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const db = require('./helpers/db');
const User = require('../src/models/User');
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

// A date text N days from now, in the format a frontend would send.
const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

// A complete valid request body. Tests pass "overrides" to change one field.
const validEvent = (overrides = {}) => ({
  name: 'Rock Night',
  venue: 'Ahmedabad Arena',
  category: 'concert',
  date: daysFromNow(7),
  price: 500,
  seatsAvailable: 100,
  ...overrides,
});

// Sends POST /api/events with a token and a body.
const postEvent = (token, body) =>
  request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send(body);

// Counts saved events directly in the database ("events" is the collection
// that the Event model creates).
const countEvents = () => mongoose.connection.collection('events').countDocuments();

describe('POST /api/events', () => {
  describe('who may create events', () => {
    it('rejects a request with no token', async () => {
      const res = await request(app).post('/api/events').send(validEvent());
      expect(res.status).toBe(401);
    });

    it('rejects a normal user with 403 and saves nothing', async () => {
      const token = await tokenFor('user');
      const res = await postEvent(token, validEvent());

      expect(res.status).toBe(403);
      expect(await countEvents()).toBe(0);
    });

    it('lets an admin create an event with all fields', async () => {
      const token = await tokenFor('admin');
      const body = validEvent();
      const res = await postEvent(token, body);

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({
        name: 'Rock Night',
        venue: 'Ahmedabad Arena',
        category: 'concert',
        price: 500,
        seatsAvailable: 100,
        status: 'upcoming',
      });
      expect(res.body.event.id).toBeDefined();
      expect(new Date(res.body.event.date).toISOString()).toBe(body.date);
    });
  });

  describe('event code generation', () => {
    it('builds the first code from name, category and number 001', async () => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent());
      expect(res.body.event.eventCode).toBe('ROCCON001');
    });

    it('keeps counting for the next events', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent());
      const second = await postEvent(token, validEvent({ name: 'Tech Summit', category: 'conference' }));
      const third = await postEvent(token, validEvent({ name: 'Derby Day', category: 'sports' }));

      expect(second.body.event.eventCode).toBe('TECCON002');
      expect(third.body.event.eventCode).toBe('DERSPO003');
    });

    it('gives different codes to two events with the same name and category', async () => {
      const token = await tokenFor('admin');
      const first = await postEvent(token, validEvent());
      const second = await postEvent(token, validEvent());

      expect(first.body.event.eventCode).toBe('ROCCON001');
      expect(second.body.event.eventCode).toBe('ROCCON002');
    });

    it('(S) uses capital letters and skips spaces and symbols in the name', async () => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent({ name: 'go! fest', category: 'sports' }));
      expect(res.body.event.eventCode).toBe('GOFSPO001');
    });

    it('(S) pads a name shorter than 3 letters with X', async () => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent({ name: 'Go', category: 'theatre' }));
      expect(res.body.event.eventCode).toBe('GOXTHE001');
    });

    it('does not use up a number when a request is rejected', async () => {
      const token = await tokenFor('admin');
      const bad = await postEvent(token, validEvent({ price: -5 }));
      const good = await postEvent(token, validEvent());

      expect(bad.status).toBe(400);
      expect(good.body.event.eventCode).toBe('ROCCON001');
    });
  });

  describe('custom event code (optional)', () => {
    it('uses a code sent by the admin, converted to capitals', async () => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent({ eventCode: 'summer-01' }));

      expect(res.status).toBe(201);
      expect(res.body.event.eventCode).toBe('SUMMER-01');
    });

    it('rejects a duplicate custom code with 409 and a clear message', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent({ eventCode: 'SUMMER-01' }));
      const res = await postEvent(token, validEvent({ eventCode: 'SUMMER-01' }));

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Event code already exists');
      expect(await countEvents()).toBe(1);
    });

    it('treats a code in a different letter case as a duplicate', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent({ eventCode: 'SUMMER-01' }));
      const res = await postEvent(token, validEvent({ eventCode: 'summer-01' }));

      expect(res.status).toBe(409);
    });

    it('rejects a custom code that matches an already generated code', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent()); // gets ROCCON001
      const res = await postEvent(token, validEvent({ eventCode: 'roccon001' }));

      expect(res.status).toBe(409);
    });

    it('does not use up a number when the admin supplies the code', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent({ eventCode: 'SUMMER-01' }));
      const res = await postEvent(token, validEvent());

      expect(res.body.event.eventCode).toBe('ROCCON001');
    });

    it('skips a generated code that an admin already took by hand', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent({ eventCode: 'ROCCON001' }));
      const res = await postEvent(token, validEvent());

      expect(res.body.event.eventCode).toBe('ROCCON002');
    });

    it.each(['', '   ', 'bad code!', 'X'.repeat(21)])(
      'rejects the invalid custom code "%s"',
      async (badCode) => {
        const token = await tokenFor('admin');
        const res = await postEvent(token, validEvent({ eventCode: badCode }));

        expect(res.status).toBe(400);
        expect(await countEvents()).toBe(0);
      }
    );
  });

  describe('status', () => {
    it('sets status to upcoming on creation', async () => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent());
      expect(res.body.event.status).toBe('upcoming');
    });

    it('ignores a status sent by the client', async () => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent({ status: 'cancelled' }));
      expect(res.body.event.status).toBe('upcoming');
    });
  });

  describe('field validation', () => {
    it.each(['name', 'venue', 'category', 'date', 'price', 'seatsAvailable'])(
      'rejects a missing %s',
      async (field) => {
        const token = await tokenFor('admin');
        const body = validEvent();
        delete body[field];

        const res = await postEvent(token, body);
        expect(res.status).toBe(400);
        expect(await countEvents()).toBe(0);
      }
    );

    it.each([
      ['a blank name', { name: '   ' }],
      ['a blank venue', { venue: '' }],
      ['an unknown category', { category: 'party' }],
      ['an invalid date', { date: 'not-a-date' }],
      ['a negative price', { price: -5 }],
      ['a price given as text', { price: '500' }],
      ['seats that are not a whole number', { seatsAvailable: 10.5 }],
      ['zero seats', { seatsAvailable: 0 }],
      ['negative seats', { seatsAvailable: -3 }],
      ['(S) a date in the past', { date: daysFromNow(-1) }],
    ])('rejects %s', async (description, changes) => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent(changes));

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
      expect(await countEvents()).toBe(0);
    });

    it('(S) accepts a price of 0 for free events', async () => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent({ price: 0 }));
      expect(res.status).toBe(201);
    });
  });
});