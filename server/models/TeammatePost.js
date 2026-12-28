const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// "Looking for a team" and "Our team needs someone" (utils/teammates.js), on a
// hackathon or in Project Hub. Whether a post is still open is worked out from
// the team itself, never stored.
const teammatePostSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true }, // one post per person and place
    kind: { type: String, enum: ['looking', 'team'], required: true },
    author: { type: ObjectId, ref: 'User', required: true, index: true },
    hackathon: { type: ObjectId, ref: 'Hackathon' },
    team: { type: ObjectId, ref: 'HackathonTeam' }, // kind "team" on a hackathon
    project: { type: ObjectId, ref: 'Project' }, // kind "team" in Project Hub
    text: { type: String, required: true },
    postedAt: { type: Date, required: true },
    requests: [{
      _id: false,
      user: { type: ObjectId, ref: 'User' },
      project: { type: ObjectId, ref: 'Project' }, // which project they're inviting to
      message: { type: String, default: '' },
      status: { type: String, enum: ['waiting', 'accepted', 'declined'], default: 'waiting' },
      at: { type: Date, default: Date.now },
    }],
  },
  { timestamps: true },
);

teammatePostSchema.index({ hackathon: 1, postedAt: -1 });
teammatePostSchema.index({ postedAt: 1 }, { expireAfterSeconds: 120 * 24 * 60 * 60 });

module.exports = mongoose.model('TeammatePost', teammatePostSchema);
