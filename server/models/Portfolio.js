const mongoose = require('mongoose');

// A member's public page at /p/<username> (utils/portfolio.js). No row means off.
const portfolioSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    on: { type: Boolean, default: false },
    // Whether search engines may list it.
    indexable: { type: Boolean, default: false },
    // The sections the member switched off, or on where they start off.
    sections: { type: Map, of: Boolean, default: {} },
    // null: the first six, their own first. A list: exactly these, in this order.
    projects: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }], default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Portfolio', portfolioSchema);
