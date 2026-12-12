require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');

// Connects to a separate Atlas database used only by tests
async function connect() {
  const uri = process.env.MONGO_URI_TEST;

  // Safety check: tests delete all data, so never run them on the real database
  if (!uri || !uri.includes('test')) {
    throw new Error('Set MONGO_URI_TEST to a database whose name contains "test"');
  }
  await mongoose.connect(uri);
}

// Empties every collection between tests
async function clear() {
  const collections = mongoose.connection.collections;
  for (const name in collections) {
    await collections[name].deleteMany({});
  }
}

// Closes the connection
async function close() {
  await mongoose.disconnect();
}

module.exports = { connect, clear, close };