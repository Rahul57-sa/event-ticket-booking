const mongoose = require('mongoose');

// Connects to MongoDB using the URI given.
async function connectDB(uri) {
  await mongoose.connect(uri);
  console.log('MongoDB connected');
}

module.exports = connectDB;