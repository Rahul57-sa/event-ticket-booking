const mongoose = require('mongoose');

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];
const STATUSES = ['upcoming', 'completed', 'cancelled'];

const eventSchema = new mongoose.Schema(
  {
    // unique: true makes MongoDB itself refuse two events with the same code
    eventCode: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    category: { type: String, required: true, enum: CATEGORIES },
    date: { type: Date, required: true },
    price: { type: Number, required: true, min: 0 },
    seatsAvailable: { type: Number, required: true, min: 0 },
    status: { type: String, enum: STATUSES, default: 'upcoming' },
  },
  {
    timestamps: true,
    // When sent to the client, show _id as id and hide __v (MongoDB's internal counter).
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

module.exports = { Event: mongoose.model('Event', eventSchema), CATEGORIES, STATUSES };