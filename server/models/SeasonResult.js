const mongoose = require('mongoose');

// The final top 3 of a finished half-year race (see utils/seasons.js). Saved
// once, the first time the board is opened after the season ends, so later
// activity can't change who won. Ties share a rank, so there may be more than 3.
const seasonResultSchema = new mongoose.Schema(
  {
    season: { type: String, required: true, unique: true }, // e.g. "2027-H1"
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    winners: [
      {
        _id: false,
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        name: String,
        username: String,
        rank: Number,
        xp: Number,
        githubXp: Number,
      },
    ],
    // Set (atomically) when the winners email starts, so it goes out once.
    winnersEmailedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model('SeasonResult', seasonResultSchema);
