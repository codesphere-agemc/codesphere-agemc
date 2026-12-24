// Site analytics for the admin Analytics page.
const mongoose = require('mongoose');

const { Schema } = mongoose;

// One member on one day (India time). Deleted after 90 days.
const dailyActivitySchema = new Schema({
  day: { type: String, required: true }, // YYYY-MM-DD
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  firstAt: Date,
  lastAt: Date,
  views: { type: Number, default: 0 },
  sections: [String],
  expiresAt: { type: Date, expires: 0 },
});
dailyActivitySchema.index({ day: 1, user: 1 }, { unique: true });

// A visitor who isn't signed in: a one-way code that changes every day, so
// nobody can be followed from day to day. Only used to count each one once.
const dailyVisitorSchema = new Schema({
  _id: String,
  expiresAt: { type: Date, expires: 0 },
});

// Totals for a day, kept for good. No personal data.
const dailyStatSchema = new Schema({
  _id: String, // YYYY-MM-DD
  tracked: Boolean, // visits were being recorded that day
  members: Number,
  visitors: Number,
  views: Number,
  requests: Number,
  errorCount: Number,
  hours: { type: Schema.Types.Mixed }, // { "0": views, … "23": views }
  sections: { type: Schema.Types.Mixed }, // { forum: views }
  emails: { type: Schema.Types.Mixed }, // { codes: { sent, failed, stopped } }
});

// Bulk sends, failures and stopped emails. Never holds an email address.
const emailEventSchema = new Schema({
  at: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
  kind: String,
  status: { type: String, enum: ['sent', 'failed', 'stopped'] },
  subject: String,
  count: Number,
  reason: String,
});

module.exports = {
  DailyActivity: mongoose.model('DailyActivity', dailyActivitySchema),
  DailyVisitor: mongoose.model('DailyVisitor', dailyVisitorSchema),
  DailyStat: mongoose.model('DailyStat', dailyStatSchema),
  EmailEvent: mongoose.model('EmailEvent', emailEventSchema),
};
