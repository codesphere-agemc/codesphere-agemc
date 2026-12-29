const mongoose = require('mongoose');

// Something a member built from snowballs on a box of a page (utils/snow.js).
const snowBuildSchema = new mongoose.Schema(
  {
    page: { type: String, required: true }, // its path, such as /events
    box: { type: String, required: true }, // which box on it (boxKey in client snowShare.js)
    at: { type: Number, required: true }, // where on the box, 0 (left) to 1
    // x from that point, h above the snow and r in px. by: who put it there.
    balls: [{ _id: false, x: Number, h: Number, r: Number, by: { type: mongoose.Schema.Types.ObjectId, default: null } }],
    user: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true }, // the builder's first name
    rev: { type: Number, default: 1 }, // goes up with every change
    meltsAt: { type: Date, required: true },
  },
  { timestamps: true },
);
snowBuildSchema.index({ page: 1, createdAt: 1 });
snowBuildSchema.index({ user: 1, page: 1 });
snowBuildSchema.index({ meltsAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('SnowBuild', snowBuildSchema);
