const mongoose = require('mongoose');

// The time capsule (utils/capsule.js): one private letter and one public wish
// per member.
const letterSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    // Left out of every query that doesn't ask for it by name. Only its writer
    // gets it back, and only after the capsule opens.
    text: { type: String, required: true, select: false },
    sealedAt: { type: Date, required: true },
    openedAt: { type: Date, default: null }, // first read after the capsule opened
    toldAt: { type: Date, default: null }, // when they were notified that it is open
    emailedAt: { type: Date, default: null },
    emailTries: { type: Number, default: 0 },
  },
);

const wishSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true }, // first name, as shown on the lantern
    text: { type: String, required: true },
    removedAt: { type: Date, default: null }, // taken down by an admin
  },
  { timestamps: true },
);

module.exports = {
  CapsuleLetter: mongoose.model('CapsuleLetter', letterSchema),
  Wish: mongoose.model('Wish', wishSchema),
};
