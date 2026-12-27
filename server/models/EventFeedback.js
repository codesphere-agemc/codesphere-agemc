const mongoose = require('mongoose');

// What an attendee thought of an event (utils/eventFeedback.js). `user` is only
// here so everyone answers once; admins never see it.
const eventFeedbackSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    useful: { type: String, default: '', maxlength: 1000 },
    change: { type: String, default: '', maxlength: 1000 },
  },
  { timestamps: true },
);

eventFeedbackSchema.index({ event: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('EventFeedback', eventFeedbackSchema);
