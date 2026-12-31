const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// A member who has graduated (utils/alumni.js): their request to be confirmed as
// alumni and, once an admin has confirmed it, what the alumni page shows.
const alumniSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, unique: true },
    status: { type: String, enum: ['pending', 'confirmed', 'declined'], default: 'pending', index: true },
    graduationYear: { type: String, required: true },
    about: { type: String, required: true }, // how they were part of the club, for admins only
    edits: { type: Number, default: 0 }, // so an admin can't decide on a version they haven't read
    askedAt: { type: Date, required: true },
    reason: { type: String, default: '' }, // why it was declined, shown to the member
    decidedBy: { type: ObjectId },
    decidedByName: { type: String, default: '' },
    decidedAt: { type: Date },
    yearBefore: { type: String, default: '' }, // their yearOfStudy before "Alumni", in case it's taken back

    // Filled in by the alum.
    company: { type: String, default: '' },
    role: { type: String, default: '' },
    city: { type: String, default: '' },
    advice: { type: String, default: '' },
    open: { type: Boolean, default: false }, // open to questions
  },
  { timestamps: true },
);

module.exports = mongoose.model('Alumni', alumniSchema);
