const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['present', 'absent'],
      required: true,
      default: 'absent',
    },
    // 'qr': the member scanned the code at the door. 'admin': marked by hand.
    via: {
      type: String,
      enum: ['admin', 'qr'],
      default: 'admin',
    },

    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    markedAt: {
      type: Date,
      default: Date.now,
    },

    // Set once this person has been asked for feedback (utils/eventFeedback.js).
    feedbackAsk: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

// A member can have only one attendance record per event.
attendanceSchema.index({ event: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);