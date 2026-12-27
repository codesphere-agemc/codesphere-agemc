const mongoose = require('mongoose');

// Proof that a member attended an event (utils/eventCertificates.js). It keeps
// its own copy of the names and dates, so it stays true when the member or the
// event is changed or deleted later.
const eventCertificateSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // EV-7KQ2M-9XWTR
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    title: { type: String, required: true },
    category: { type: String, default: '' },
    date: { type: Date, required: true },
    endDate: { type: Date, default: null },
    hostName: { type: String, default: '' }, // for events hosted by members
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    withdrawnAt: { type: Date, default: null },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

eventCertificateSchema.index({ event: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('EventCertificate', eventCertificateSchema);
