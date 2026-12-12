require('dotenv').config();
const mongoose = require('mongoose');

// Loading a model file registers it with mongoose. Add new models here.
require('../models/User');
require('../models/Event');
require('../models/Counter');
require('../models/Booking');

// Picks the database: the real one by default, the test one with "test".
function pickUri(target) {
  const isTest = target === 'test';
  const uri = isTest ? process.env.MONGO_URI_TEST : process.env.MONGO_URI;
  if (!uri) {
    throw new Error(`${isTest ? 'MONGO_URI_TEST' : 'MONGO_URI'} is not set in .env`);
  }
  if (isTest && !uri.includes('test')) {
    throw new Error('MONGO_URI_TEST must point to a database whose name contains "test"');
  }
  return uri;
}

// Creates every collection and builds its indexes (safe to run more than once).
async function initDb() {
  await mongoose.connect(pickUri(process.argv[2]));
  for (const model of Object.values(mongoose.models)) {
    await model.createCollection();
    await model.syncIndexes();
    console.log(`ready: ${model.collection.name}`);
  }
  await mongoose.disconnect();
}

initDb().catch((err) => {
  console.error('Database setup failed:', err.message);
  process.exit(1);
});