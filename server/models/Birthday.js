const mongoose = require('mongoose');

// One birthday celebrated by a member (utils/birthday.js).
const birthdaySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true }, // YYYY-MM-DD, India time
    year: { type: Number, required: true },
    // The extra XP for that day. null until the day is over and counted for good;
    // before that it's worked out each time.
    bonusXp: { type: Number, default: null },
    // bonusXp is up to date: worked out with the daily XP limit (utils/xpLimit.js), and
    // no project from that day was approved since. false has it worked out again.
    limited: { type: Boolean, default: false },
    notifiedAt: { type: Date, default: null },
    emailedAt: { type: Date, default: null },
    emailTries: { type: Number, default: 0 },
    gift: {
      xp: { type: Number, default: 0 },
      openedAt: { type: Date, default: null },
    },
    // Ready-made wishes from other members, one each.
    wishes: [{
      _id: false,
      from: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      wish: String,
      at: Date,
    }],
  },
  { timestamps: true },
);

birthdaySchema.index({ user: 1, year: 1 }, { unique: true });
birthdaySchema.index({ day: 1 });

module.exports = mongoose.model('Birthday', birthdaySchema);
