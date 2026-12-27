const mongoose = require('mongoose');

// The Lost Commit treasure hunt (utils/hunt.js). One settings document, and one
// progress document per member. The clues live only here, never in the code:
// this repository is public.
const huntSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    enabled: { type: Boolean, default: false },
    seed: { type: String, required: true }, // makes every member's own numbers
    clues: { type: [mongoose.Schema.Types.Mixed], default: [] },
    finishers: { type: Number, default: 0 }, // places given so far
    updatedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
  { timestamps: true, minimize: false },
);

const huntProgressSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    found: { type: [Number], default: [] }, // days whose clue they have opened
    solved: { type: [{ _id: false, day: Number, at: Date }], default: [] },
    wrong: { type: Number, default: 0 }, // wrong answers since the last right one
    lockedUntil: { type: Date, default: null },
    finishedAt: { type: Date, default: null, index: true },
    ranked: { type: Boolean, default: false }, // the CodeSphere team plays without a place
    place: { type: Number, default: null },
    placingAt: { type: Date, default: null }, // when a request started giving them a place
  },
  { timestamps: true },
);

module.exports = {
  Hunt: mongoose.model('Hunt', huntSchema),
  HuntProgress: mongoose.model('HuntProgress', huntProgressSchema),
};
