const mongoose = require('mongoose');

// APK releases already announced by push, so a re-run of the release workflow
// never notifies twice.
const appReleaseSchema = new mongoose.Schema(
  {
    versionCode: { type: Number, required: true, unique: true },
    versionName: { type: String, default: '' },
    notifiedDevices: { type: Number, default: 0 },
  },
  { timestamps: true },
);

module.exports = mongoose.model('AppRelease', appReleaseSchema);
