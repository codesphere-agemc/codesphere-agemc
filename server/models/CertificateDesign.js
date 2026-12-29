const mongoose = require('mongoose');

// How the certificates of one event or results board look and read
// (utils/certificateDesign.js). Pictures are small and kept as data URLs, so
// the certificate can always be drawn, also when the image host is down.
const certificateDesignSchema = new mongoose.Schema(
  {
    program: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true }, // an Event or a Result
    layout: { type: String, enum: ['ticket', 'classic', 'banner'], default: 'ticket' },
    accent: { type: String, default: '#f05a36' },
    heading: { type: String, default: '' }, // instead of "This certificate is for"
    title: { type: String, default: '' }, // instead of the program's own title
    text: { type: String, default: '' }, // instead of "a workshop by CodeSphere"
    logo: { type: String, default: '' },
    signatures: [{ _id: false, name: String, role: String, image: String }],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

module.exports = mongoose.model('CertificateDesign', certificateDesignSchema);
