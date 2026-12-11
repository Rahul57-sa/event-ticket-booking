const authService = require('../services/authService');

// Handles POST /api/auth/register
async function register(req, res, next) {
  try {
    const user = await authService.register(req.body);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

module.exports = { register };