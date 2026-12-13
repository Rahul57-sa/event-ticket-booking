const request = require('supertest');
const app = require('../src/app');
const db = require('./helpers/db');
const User = require('../src/models/User');

beforeAll(() => db.connect());
afterEach(() => db.clear());
afterAll(() => db.close());

const newUser = { name: 'Ann', email: 'ann@example.com', password: 'OldSecret1' };
const reset = (body) => request(app).post('/api/auth/reset-password').send(body);
const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });

describe('POST /api/auth/reset-password', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(newUser);
  });

  it('rejects a request missing the email or the new password with 400', async () => {
    expect((await reset({ email: newUser.email })).status).toBe(400);
    expect((await reset({ password: 'NewSecret1' })).status).toBe(400);
  });

  it('rejects a new password shorter than 6 characters with 400', async () => {
    const res = await reset({ email: newUser.email, password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBeDefined();
  });

  it('returns 404 when no account has that email', async () => {
    const res = await reset({ email: 'nobody@example.com', password: 'NewSecret1' });
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('No account found with this email');
  });

  it('sets the new password so the user can log in with it', async () => {
    const res = await reset({ email: newUser.email, password: 'NewSecret1' });

    expect(res.status).toBe(200);
    expect((await login(newUser.email, 'NewSecret1')).status).toBe(200);
  });

  it('no longer accepts the old password after a reset', async () => {
    await reset({ email: newUser.email, password: 'NewSecret1' });

    expect((await login(newUser.email, newUser.password)).status).toBe(401);
  });

  it('does not store the new password as plain text', async () => {
    await reset({ email: newUser.email, password: 'NewSecret1' });

    const user = await User.findOne({ email: newUser.email });
    expect(user.password).not.toBe('NewSecret1');
  });
});