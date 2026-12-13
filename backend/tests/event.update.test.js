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

// Saves an event straight into the database, bypassing the API, so each test
// starts with a known event (and can also create past or cancelled ones).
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

// Sends PUT /api/events/:id with a token and the fields the admin changed.
const putEvent = (token, id, body) =>
  request(app).put(`/api/events/${id}`).set('Authorization', `Bearer ${token}`).send(body);

// Reads the event back from the database and checks that every field is the
// same as when it was saved, except the fields listed in "except".
const FIELDS = ['eventCode', 'name', 'venue', 'category', 'price', 'seatsAvailable', 'status'];
async function expectUnchanged(saved, except = []) {
  const fresh = await Event.findById(saved._id);
  FIELDS.filter((field) => !except.includes(field)).forEach((field) => {
    expect(fresh[field]).toBe(saved[field]);
  });
  if (!except.includes('date')) {
    expect(fresh.date.toISOString()).toBe(saved.date.toISOString());
  }
}

describe('PUT /api/events/:id', () => {
  describe('1. only an admin may update', () => {
    it('rejects a request with no token', async () => {
      const saved = await saveEvent();
      const res = await request(app).put(`/api/events/${saved._id}`).send({ price: 999 });

      expect(res.status).toBe(401);
      await expectUnchanged(saved);
    });

    it('rejects a normal user with 403 and changes nothing', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('user');

      const res = await putEvent(token, saved._id, { price: 999 });

      expect(res.status).toBe(403);
      await expectUnchanged(saved);
    });

    it('rejects a normal user with 403 even when the id does not exist', async () => {
      const token = await tokenFor('user');
      const res = await putEvent(token, '507f1f77bcf86cd799439011', { price: 999 });

      expect(res.status).toBe(403);
    });

    it('lets an admin update an event', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { price: 750 });

      expect(res.status).toBe(200);
      expect(res.body.event.id).toBe(saved._id.toString());
    });
  });

  describe('2. which event', () => {
    it('rejects an id that is not a valid id with 400', async () => {
      const token = await tokenFor('admin');
      const res = await putEvent(token, 'abc', { price: 750 });

      expect(res.status).toBe(400);
    });

    it('returns 404 for a valid id that belongs to no event', async () => {
      const token = await tokenFor('admin');
      const res = await putEvent(token, '507f1f77bcf86cd799439011', { price: 750 });

      expect(res.status).toBe(404);
    });
  });

  describe('3. price', () => {
    it('changes only the price when only price is sent', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { price: 750 });

      expect(res.status).toBe(200);
      expect(res.body.event.price).toBe(750);
      const fresh = await Event.findById(saved._id);
      expect(fresh.price).toBe(750);
      await expectUnchanged(saved, ['price']);
    });

    it('accepts a price of 0 for a free event', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { price: 0 });

      expect(res.status).toBe(200);
      expect(res.body.event.price).toBe(0);
    });

    it.each([
      ['a negative price', -5],
      ['a price given as text', '500'],
      ['a null price', null],
    ])('rejects %s with 400 and changes nothing', async (description, badPrice) => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { price: badPrice });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
      await expectUnchanged(saved);
    });
  });

  describe('4. seats', () => {
    it('changes only the seats when only seatsAvailable is sent', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { seatsAvailable: 40 });

      expect(res.status).toBe(200);
      expect(res.body.event.seatsAvailable).toBe(40);
      await expectUnchanged(saved, ['seatsAvailable']);
    });

    it('accepts 0 seats, which closes the event for booking', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { seatsAvailable: 0 });

      expect(res.status).toBe(200);
      expect(res.body.event.seatsAvailable).toBe(0);
    });

    it.each([
      ['seats that are not a whole number', 10.5],
      ['negative seats', -1],
      ['seats given as text', '10'],
      ['null seats', null],
    ])('rejects %s with 400 and changes nothing', async (description, badSeats) => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { seatsAvailable: badSeats });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
      await expectUnchanged(saved);
    });
  });

  describe('5. date', () => {
    it('changes only the date when only date is sent', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');
      const newDate = daysFromNow(60).toISOString();

      const res = await putEvent(token, saved._id, { date: newDate });

      expect(res.status).toBe(200);
      expect(new Date(res.body.event.date).toISOString()).toBe(newDate);
      const fresh = await Event.findById(saved._id);
      expect(fresh.date.toISOString()).toBe(newDate);
      await expectUnchanged(saved, ['date']);
    });

    it.each([
      ['an invalid date', 'banana'],
      ['a date in the past', daysFromNow(-1).toISOString()],
      ['a date given as a number', 12345],
    ])('rejects %s with 400 and changes nothing', async (description, badDate) => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { date: badDate });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
      await expectUnchanged(saved);
    });
  });

  describe('6. status (cancel an event)', () => {
    it('lets an admin change the status from upcoming to cancelled', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { status: 'cancelled' });

      expect(res.status).toBe(200);
      expect(res.body.event.status).toBe('cancelled');
      await expectUnchanged(saved, ['status']);
    });

    it('keeps a cancelled event in the list, marked cancelled', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      await putEvent(token, saved._id, { status: 'cancelled' });
      const list = await request(app).get('/api/events').set('Authorization', `Bearer ${token}`);

      expect(list.body.events.map((e) => e.status)).toEqual(['cancelled']);
    });

    it.each(['completed', 'upcoming', 'banana', ''])(
      'rejects the status "%s" with 400, because only "cancelled" may be set',
      async (badStatus) => {
        const saved = await saveEvent();
        const token = await tokenFor('admin');

        const res = await putEvent(token, saved._id, { status: badStatus });

        expect(res.status).toBe(400);
        await expectUnchanged(saved);
      }
    );

    it('(S) rejects any update to an event that is already cancelled with 409', async () => {
      const saved = await saveEvent({ status: 'cancelled' });
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { price: 750 });

      expect(res.status).toBe(409);
      await expectUnchanged(saved);
    });

    it('(S) cannot cancel the same event twice', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const first = await putEvent(token, saved._id, { status: 'cancelled' });
      const second = await putEvent(token, saved._id, { status: 'cancelled' });

      expect(first.status).toBe(200);
      expect(second.status).toBe(409);
    });
  });

  describe('7. event code', () => {
    it('lets an admin change the event code, converted to capitals', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { eventCode: 'new-code-1' });

      expect(res.status).toBe(200);
      expect(res.body.event.eventCode).toBe('NEW-CODE-1');
      await expectUnchanged(saved, ['eventCode']);
    });

    it('keeps the code unchanged when other fields are updated', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { price: 750 });

      expect(res.body.event.eventCode).toBe(saved.eventCode);
    });

    it('rejects a code that belongs to another event with 409 and a clear message', async () => {
      const saved = await saveEvent();
      await saveEvent({ eventCode: 'TAKEN-001' });
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { eventCode: 'TAKEN-001' });

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Event code already exists');
      await expectUnchanged(saved);
    });

    it('treats a code in a different letter case as a duplicate', async () => {
      const saved = await saveEvent();
      await saveEvent({ eventCode: 'TAKEN-001' });
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { eventCode: 'taken-001' });

      expect(res.status).toBe(409);
    });

    it("allows sending the event's own current code", async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { eventCode: saved.eventCode.toLowerCase() });

      expect(res.status).toBe(200);
      expect(res.body.event.eventCode).toBe(saved.eventCode);
    });

    it.each(['', 'bad code!', 'X'.repeat(21)])(
      'rejects the invalid code "%s" with 400',
      async (badCode) => {
        const saved = await saveEvent();
        const token = await tokenFor('admin');

        const res = await putEvent(token, saved._id, { eventCode: badCode });

        expect(res.status).toBe(400);
        await expectUnchanged(saved);
      }
    );
  });

  describe('8. several fields, and fields that are ignored', () => {
    it('changes every field that was sent, together', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');
      const newDate = daysFromNow(90).toISOString();

      const res = await putEvent(token, saved._id, {
        price: 800,
        seatsAvailable: 40,
        date: newDate,
      });

      expect(res.status).toBe(200);
      expect(res.body.event).toMatchObject({ price: 800, seatsAvailable: 40 });
      expect(new Date(res.body.event.date).toISOString()).toBe(newDate);
      await expectUnchanged(saved, ['price', 'seatsAvailable', 'date']);
    });

    it('saves nothing when one field is bad, even if the others are good', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { price: 900, seatsAvailable: -1 });

      expect(res.status).toBe(400);
      await expectUnchanged(saved);
    });

    it('rejects an empty body with 400', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, {});

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects a body with only fields that cannot be changed (name, venue, category)', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, {
        name: 'Hacked',
        venue: 'Nowhere',
        category: 'sports',
      });

      expect(res.status).toBe(400);
      await expectUnchanged(saved);
    });

    it('ignores fields that cannot be changed when valid fields are also sent', async () => {
      const saved = await saveEvent();
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, {
        price: 700,
        name: 'Hacked',
        id: 'something-else',
      });

      expect(res.status).toBe(200);
      expect(res.body.event.id).toBe(saved._id.toString());
      expect(res.body.event.name).toBe('Rock Night');
      await expectUnchanged(saved, ['price']);
    });
  });

  describe('9. events that have already started', () => {
    it('(S) rejects an update to an event whose date has passed with 409', async () => {
      const saved = await saveEvent({ date: daysFromNow(-1) });
      const token = await tokenFor('admin');

      const res = await putEvent(token, saved._id, { price: 750 });

      expect(res.status).toBe(409);
      await expectUnchanged(saved);
    });
  });
});