const mongoose = require('mongoose');

// One "Send race update" from the admin dashboard: who sent it, what, and how
// many members it reached. The latest one powers "Last sent" and the
// 10-minute block against double sends.
const raceAnnouncementSchema = new mongoose.Schema(
  {
    season: { type: String, required: true }, // e.g. "2027-H1"
    subject: { type: String, required: true },
    message: { type: String, default: '' },
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sentByName: { type: String, default: '' },
    attempted: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    notified: { type: Boolean, default: false },
  },
  { timestamps: true },
);

module.exports = mongoose.model('RaceAnnouncement', raceAnnouncementSchema);
