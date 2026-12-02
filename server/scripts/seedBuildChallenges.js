// Load the starter Build Challenges into MongoDB. Safe to re-run: challenges
// are matched by slug. Content is refreshed, but a challenge an editor has
// changed in the admin panel (or archived) is left alone.
// Usage (from server/): node scripts/seedBuildChallenges.js
require('dotenv').config();
const mongoose = require('mongoose');
const challenges = require('../data/buildChallenges');
const { BuildChallenge } = require('../models/BuildChallenge');

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const edited = new Set(await BuildChallenge.distinct('slug', { createdBy: { $exists: true } }));
    const list = challenges.filter((c) => !edited.has(c.slug));
    const result = list.length
      ? await BuildChallenge.bulkWrite(list.map(({ slug, status, ...c }) => ({
        updateOne: { filter: { slug, createdBy: { $exists: false } }, update: { $set: c, $setOnInsert: { slug, status } }, upsert: true },
      })), { ordered: false })
      : { upsertedCount: 0, modifiedCount: 0 };
    console.log(`Build challenges: ${result.upsertedCount} added, ${result.modifiedCount} updated, ${challenges.length} in the starter set${edited.size ? `, ${edited.size} edited by reviewers left as they are` : ''}.`);
  } catch (error) {
    console.error('Seeding failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
