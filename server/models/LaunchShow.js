const mongoose = require('mongoose');

// What members did at a New Year launch, one document per room ('main', or a
// rehearsal's own). Names are the first names shown on fireworks around
// midnight, so the replay can show them again.
const launchShowSchema = new mongoose.Schema(
  {
    room: { type: String, required: true, unique: true },
    fireworks: { type: Number, default: 0 },
    names: { type: [String], default: [] },
  },
  { timestamps: true },
);

module.exports = mongoose.model('LaunchShow', launchShowSchema);
