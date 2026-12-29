const mongoose = require('mongoose');

// Site-wide settings that admins change from the dashboard, one document per
// key (e.g. 'themeVersions'). The value's shape belongs to whoever owns the key.
const siteSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed, default: {} },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
  { timestamps: true, minimize: false },
);

module.exports = mongoose.model('SiteSetting', siteSettingSchema);
