// Build Challenges (Project Hub): short, spec-driven projects, graded by a
// reviewer against a rubric. One BuildSubmission row per attempt.
const mongoose = require('mongoose');

const { Schema } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const TYPES = ['implementation', 'debugging', 'system-design', 'ai-engineering'];
const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const PASS_RATIO = 0.7; // share of rubric points needed to pass

const challengeSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    summary: { type: String, trim: true, maxlength: 280, default: '' },
    type: { type: String, enum: TYPES, default: 'implementation', index: true },
    difficulty: { type: String, enum: DIFFICULTIES, default: 'Easy', index: true },
    minutes: { type: Number, min: 10, max: 600, default: 60 },
    topics: [{ type: String, trim: true, maxlength: 40 }],
    languages: [{ type: String, trim: true, maxlength: 30 }],
    brief: { type: String, maxlength: 6000, default: '' },
    requirements: [{ type: String, maxlength: 400 }],
    acceptance: [{ type: String, maxlength: 400 }],
    rubric: [{ _id: false, criterion: { type: String, maxlength: 300 }, points: { type: Number, min: 1, max: 50 } }],
    hints: [{ type: String, maxlength: 400 }],
    starterRepo: { type: String, default: '' },
    xp: { type: Number, min: 0, max: 500, default: 40 },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true },
    order: { type: Number, default: 100 },
    createdBy: ObjectId,
  },
  { timestamps: true },
);

const submissionSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    challenge: { type: ObjectId, ref: 'BuildChallenge', required: true, index: true },
    attempt: { type: Number, default: 1 },
    status: { type: String, enum: ['started', 'submitted', 'passed', 'returned'], default: 'started', index: true },
    startedAt: { type: Date, default: Date.now },
    submittedAt: Date,
    repoUrl: { type: String, default: '' },
    demoUrl: { type: String, default: '' },
    notes: { type: String, maxlength: 2000, default: '' },
    scores: [{ _id: false, points: Number, comment: { type: String, maxlength: 500, default: '' } }],
    score: Number,
    maxScore: Number,
    feedback: { type: String, maxlength: 3000, default: '' },
    reviewer: { type: ObjectId, ref: 'User' },
    reviewedAt: Date,
    xp: { type: Number, default: 0 },
  },
  { timestamps: true },
);
// One attempt being worked on or waiting for review at a time.
submissionSchema.index({ user: 1, challenge: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['started', 'submitted'] } }, name: 'one_open_attempt' });
// XP for a challenge can be paid only once per student.
submissionSchema.index({ user: 1, challenge: 1 }, { unique: true, partialFilterExpression: { xp: { $gt: 0 } }, name: 'one_xp_award_per_challenge' });

module.exports = {
  BuildChallenge: mongoose.model('BuildChallenge', challengeSchema),
  BuildSubmission: mongoose.model('BuildSubmission', submissionSchema),
  CHALLENGE_TYPES: TYPES,
  CHALLENGE_DIFFICULTIES: DIFFICULTIES,
  PASS_RATIO,
};
