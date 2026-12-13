const bcrypt = require('bcryptjs');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { signToken } = require('../utils/token');

// Picks only the fields that are safe to send to the client
function toPublicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role };
}

// Creates a new user. Public sign-up always creates a normal "user".
async function register({ name, email, password }) {
  if (!name || !email || !password) {
    throw new AppError('name, email and password are required', 400);
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new AppError('Email already registered', 409);
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, password: hashedPassword });

  return toPublicUser(user);
}

async function login({ email, password }) {
  if (!email || !password) {
    throw new AppError('email and password are required', 400);
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  const passwordMatches = user && (await bcrypt.compare(password, user.password));

  if (!passwordMatches) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = signToken(user);
  return { token, user: toPublicUser(user) };
}

// Sets a new password for the account with this email.
// Data in:  email and new password from the request body.
// Data out: a success message. The password is stored hashed, never as typed.
async function resetPassword({ email, password }) {
  if (!email || !password) {
    throw new AppError('email and new password are required', 400);
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw new AppError('new password must be at least 6 characters', 400);
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    throw new AppError('No account found with this email', 404);
  }

  user.password = await bcrypt.hash(password, 10);
  await user.save();

  return { message: 'Password updated. You can log in now.' };
}

module.exports = { register, login, resetPassword, toPublicUser };