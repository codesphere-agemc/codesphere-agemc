const mongoose = require('mongoose');

// What an admin decided about a member's day of very fast answers (utils/fastAnswers.js).
// The flags themselves aren't saved: they are worked out from the answers.
const answerReviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true }, // YYYY-MM-DD, India time
    outcome: { type: String, enum: ['fine', 'suspicious'], required: true },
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
