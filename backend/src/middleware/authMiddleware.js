const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');

// Checks that the request carries a valid login token.
// Data in:  the "Authorization" header, e.g. "Bearer eyJhbGci..."
// Data out: req.user = { id, role }, so later code knows who is calling.
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new AppError('Authentication required', 401));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role };
    next();
  } catch (err) {
    next(new AppError('Invalid or expired token', 401));
  }
}

// Allows only admins through. Must run AFTER authenticate,
// because it reads req.user which authenticate creates.
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new AppError('Admin access required', 403));
  }
  next();
}

module.exports = { authenticate, requireAdmin };