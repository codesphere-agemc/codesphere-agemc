const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// Five aptitude questions two or more members answer against the clock
// (utils/friendChallenges.js). The link works for 7 days; scores stay for 30.
const friendChallengeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    creator: { type: ObjectId, ref: 'User', required: true, index: true },
    topic: { type: String, required: true },
    questions: [{ type: ObjectId, ref: 'AptitudeQuestion' }],
    expiresAt: { type: Date, required: true },
    players: [{
      _id: false,
      user: { type: ObjectId, ref: 'User' },
      startedAt: Date,
      finishedAt: { type: Date, default: null },
      answers: [Number], // -1 for a question left blank
      correct: { type: Number, default: 0 },
      seconds: { type: Number, default: 0 },
    }],
  },
  { timestamps: true },
);

friendChallengeSchema.index({ 'players.user': 1, createdAt: -1 });
friendChallengeSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model('FriendChallenge', friendChallengeSchema);
