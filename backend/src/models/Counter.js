const mongoose = require('mongoose');

//this  Remembers the last number handed out for a named sequence (e.g. "event").
const counterSchema = new mongoose.Schema({
    _id: { type: String },
    seq: { type: Number, default: 0 },
  });
  
  module.exports = mongoose.model('Counter', counterSchema);
