const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const db = require('./helpers/db');

beforeAll(() => db.connect());
afterEach(() => db.clear());
afterAll(() => db.close());

describe('POST /api/auth/login', () => {
  const credentials = { email: 'test@example.com', password: 'Secret123' };

  // Every test starts with one registered user
  beforeEach(async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', ...credentials });
  });

  it('logs in and returns a token plus the user without password', async () => {
    const res = await request(app).post('/api/auth/login').send(credentials);

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.email).toBe('test@example.com');
    expect(res.body.user.password).toBeUndefined();
  });

  it('puts the user id and role inside the token', async () => {
    const res = await request(app).post('/api/auth/login').send(credentials);
    const payload = jwt.verify(res.body.token, process.env.JWT_SECRET);

    expect(payload.id).toBe(res.body.user.id);
    expect(payload.role).toBe('user');
  });

  it('rejects a wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ ...credentials, password: 'WrongPass1' });

    expect(res.status).toBe(401);
  });

  it('rejects an unknown email with the same message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'Secret123' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('rejects missing fields', async () => {
    const res = await request(app).post('/api/auth/login').send({});

    expect(res.status).toBe(400);
  });
});