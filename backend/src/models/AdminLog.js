const mongoose = require('mongoose');

// One row per change an admin makes (create, price, seats, cancel, delete).
const adminLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    adminName: { type: String, required: true },
    message: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AdminLog', adminLogSchema);