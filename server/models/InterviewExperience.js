const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// One member's account of an interview (utils/interviews.js). Readers only see
// published ones, and never the author of an anonymous one.
const interviewSchema = new mongoose.Schema(
  {
    author: { type: ObjectId, ref: 'User', required: true, index: true },
    anonymous: { type: Boolean, default: false },
    company: { type: String, required: true },
    companyKey: { type: String, required: true, index: true }, // lower case, so "TCS" and "tcs" are one company
    role: { type: String, required: true },
    kind: { type: String, enum: ['placement', 'internship'], required: true },
    year: { type: Number, required: true },
    result: { type: String, enum: ['selected', 'not-selected', 'waiting'], required: true },
    rounds: [{ _id: false, name: String, about: String }],
    questions: { type: String, default: '' },
    tips: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'published', 'returned'], default: 'pending' },
    note: { type: String, default: '' }, // from the admin who sent it back
    edits: { type: Number, default: 0 }, // so an admin can't approve a version they haven't read
    reviewedBy: { type: ObjectId },
    publishedAt: { type: Date, default: null },
    helpful: [{ type: ObjectId, ref: 'User' }],
  },
  { timestamps: true },
);

interviewSchema.index({ status: 1, publishedAt: -1 });

module.exports = mongoose.model('InterviewExperience', interviewSchema);
