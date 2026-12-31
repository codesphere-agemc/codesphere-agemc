const mongoose = require('mongoose');

// What an admin decided about a member's day of very fast answers (utils/fastAnswers.js).
// The flags are worked out from the answers each time; the ones the admin saw are kept here.
const answerReviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true }, // YYYY-MM-DD, India time
    outcome: { type: String, enum: ['fine', 'suspicious'], required: true },
    // Sections whose XP from that day doesn't count (utils/periodXp.js leaves it out), like
    // 'aptitude'. The answers keep their XP, so undoing this brings it all back.
    removed: [String],
    flags: { type: [mongoose.Schema.Types.Mixed], default: [] },
    note: { type: String, default: '', maxlength: 300 },
    // How many answers were flagged when it was decided: more of them later the same
    // day puts it back in the list.
    seen: { type: Number, default: 0 },
    by: { type: mongoose.Schema.Types.ObjectId, required: true },
    byName: { type: String, default: '' },
  },
  { timestamps: true },
);
answerReviewSchema.index({ user: 1, day: 1 }, { unique: true });

module.exports = mongoose.model('AnswerReview', answerReviewSchema);
