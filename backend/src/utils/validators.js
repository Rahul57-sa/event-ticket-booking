const AppError = require('./AppError');

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

// Throws 400 unless the id looks like a MongoDB id.
function assertValidId(id, label = 'event') {
  if (!OBJECT_ID_PATTERN.test(id)) {
    throw new AppError(`Invalid ${label} id`, 400);
  }
}

// Throws 400 unless the value is a whole number of at least `min`.
function assertWholeNumber(value, min, field) {
  if (!Number.isSafeInteger(value) || value < min) {
    throw new AppError(`${field} must be a whole number of ${min} or more`, 400);
  }
}

// Rounds an amount of money to 2 decimals, so 499.99 * 3 gives 1499.97
// and not 1499.9699999999998.
function roundMoney(amount) {
  return Math.round(amount * 100) / 100;
}

module.exports = { assertValidId, assertWholeNumber, roundMoney };