const mongoose = require('mongoose');

// A browser (phone or computer) whose owner allowed notifications from the
// website. One row per browser; it moves to whoever signed in last on it.
const webPushSubscriptionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

module.exports = mongoose.model('WebPushSubscription', webPushSubscriptionSchema);
