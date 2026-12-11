const mongoose = require('mongoose');
const {MongoMemoryServer} = require('mongodb-memory-server');

let mongo;

// Starts a temporary database for tests
async function connect() {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
}

// Empties every collection between tests
async function clear() {
  const collections = mongoose.connection.collections;
  for (const name in collections) {
    await collections[name].deleteMany({});
  }
}

// Shuts the temporary database down
async function close() {
  await mongoose.disconnect();
  await mongo.stop();
}

module.exports = { connect, clear, close };