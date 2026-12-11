const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { authenticate, requireAdmin } = require('../src/middleware/authMiddleware');
const { signToken } = require('../src/utils/token');
const errorHandler = require('../src/middleware/errorHandler');

// A tiny app used only for testing the middleware (no database needed)
const app = express();
app.get('/protected', authenticate, (req, res) => res.json({ user: req.user }));
app.get('/admin-only', authenticate, requireAdmin, (req, res) => res.json({ ok: true }));
app.use(errorHandler);

// Fake users, used only to create tokens
const normalUser = { _id: 'user-123', role: 'user' };
const adminUser = { _id: 'admin-456', role: 'admin' };

describe('authenticate', () => {
  it('rejects a request with no Authorization header', async () => {
    const res = await request(app).get('/protected');
    expect(res.status).toBe(401);
  });

  it('rejects a header that is not in "Bearer <token>" format', async () => {
    const res = await request(app).get('/protected').set('Authorization', 'abc123');
    expect(res.status).toBe(401);
  });

  it('rejects a token that is invalid', async () => {
    const res = await request(app).get('/protected').set('Authorization', 'Bearer not.a.token');
    expect(res.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const expired = jwt.sign({ id: 'user-123', role: 'user' }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/protected').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  it('accepts a valid token and attaches id and role to req.user', async () => {
    const token = signToken(normalUser);
    const res = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: 'user-123', role: 'user' });
  });
});

describe('requireAdmin', () => {
  it('blocks a normal user with 403', async () => {
    const token = signToken(normalUser);
    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('lets an admin through', async () => {
    const token = signToken(adminUser);
    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });
});