const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// A student's question to an alum (utils/alumni.js). A public one is shown on the
// alumni page with its answer, never with the student's name.
const alumniQuestionSchema = new mongoose.Schema(
  {
    alum: { type: ObjectId, ref: 'User', required: true, index: true },
    asker: { type: ObjectId, ref: 'User', required: true },
    text: { type: String, default: '' }, // emptied when it's taken back
    answer: { type: String, default: '' },
    // Ones taken back are kept, without their text, because they count toward the week's limit.
    status: { type: String, enum: ['waiting', 'answered', 'declined', 'removed'], default: 'waiting' },
    public: { type: Boolean, default: false },
    askedAt: { type: Date, required: true },
    answeredAt: { type: Date },
  },
  { timestamps: true },
);
alumniQuestionSchema.index({ asker: 1, askedAt: -1 });

module.exports = mongoose.model('AlumniQuestion', alumniQuestionSchema);
