const mongoose = require('mongoose');

const BOOKING_STATUSES = ['confirmed', 'cancelled'];

const bookingSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    tickets: { type: Number, required: true, min: 1 },
    // Ticket price at the moment of booking. Later price changes do not touch it.
    pricePerTicket: { type: Number, required: true, min: 0 },
    // pricePerTicket multiplied by tickets, rounded to 2 decimals.
    totalPrice: { type: Number, required: true, min: 0 },
    bookedAt: { type: Date, default: Date.now },
    status: { type: String, enum: BOOKING_STATUSES, default: 'confirmed' },
  },
  {
    // Show _id as id and hide __v when sent to the client.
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

// "My bookings" looks up one user's bookings, newest first.
bookingSchema.index({ user: 1, bookedAt: -1 });

module.exports = { Booking: mongoose.model('Booking', bookingSchema), BOOKING_STATUSES };