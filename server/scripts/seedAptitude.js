// Load the aptitude question bank into MongoDB. Safe to re-run: questions are
// matched by code and updated in place; an admin's draft/archived status is kept.
// Usage (from server/): node scripts/seedAptitude.js
require('dotenv').config();
const mongoose = require('mongoose');
const { prepared, retired } = require('../data/aptitudeQuestions');
const { AptitudeQuestion, AptitudeTest } = require('../models/Aptitude');
const sampleTests = require('../data/aptitudeTests');
const { buildTopicTests } = require('../data/aptitudeTopicTests');

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    // Questions an editor changed in the admin panel are left alone.
    const edited = new Set(await AptitudeQuestion.distinct('code', { source: { $ne: 'codesphere' } }));
    const questions = prepared().filter((q) => !edited.has(q.code));
    const ops = questions.map(({ verify, ...q }) => ({
      updateOne: {
        filter: { code: q.code },
        update: { $set: { ...q, source: 'codesphere' }, $setOnInsert: { status: 'published' } },
        upsert: true,
      },
    }));
    const result = await AptitudeQuestion.bulkWrite(ops, { ordered: false });
    console.log(`Aptitude questions: ${result.upsertedCount} added, ${result.modifiedCount} updated, ${questions.length} in the bank${edited.size ? `, ${edited.size} edited by admins left as they are` : ''}.`);

    // Sample mock tests: content is refreshed, an admin's status choice is kept.
    const tests = await AptitudeTest.bulkWrite(sampleTests.map(({ slug, ...t }) => ({
      updateOne: { filter: { slug }, update: { $set: t, $setOnInsert: { slug, status: 'published' } }, upsert: true },
    })), { ordered: false });
    console.log(`Mock tests: ${tests.upsertedCount} added, ${tests.modifiedCount} updated.`);

    // Topic mini-tests: one per topic with at least 10 questions. Content is
    // refreshed; an admin's status choice is kept.
    const topicTests = buildTopicTests(prepared());
    const tt = await AptitudeTest.bulkWrite(topicTests.map(({ slug, ...t }) => ({
      updateOne: { filter: { slug }, update: { $set: t, $setOnInsert: { slug, status: 'published' } }, upsert: true },
    })), { ordered: false });
    console.log(`Topic tests: ${tt.upsertedCount} added, ${tt.modifiedCount} updated (${topicTests.length} topics).`);

    // Retired questions are archived, never deleted: students' attempts keep working.
    const retiredCodes = Object.keys(retired);
    if (retiredCodes.length) {
      const r = await AptitudeQuestion.updateMany({ code: { $in: retiredCodes }, status: { $ne: 'archived' } }, { $set: { status: 'archived' } });
      console.log(`Retired questions: ${r.modifiedCount} archived (${retiredCodes.length} on the list).`);
    }

    // Fixed 20-question practice sets: the same paper for everyone.
    const sets = require('../data/aptitudeTestSets.json');
    const codes = [...new Set(sets.flatMap((s) => s.questionCodes))];
    const found = await AptitudeQuestion.find({ code: { $in: codes }, status: 'published' }).select('_id code').lean();
    const idOf = new Map(found.map((q) => [q.code, q._id]));
    const setOps = [];
    for (const { slug, questionCodes, order, ...t } of sets) {
      const missing = questionCodes.filter((c) => !idOf.has(c));
      if (missing.length) {
        console.warn(`Skipped ${t.title}: ${missing.length} of its questions are not published (${missing.slice(0, 3).join(', ')}…).`);
        continue;
      }
      setOps.push({
        updateOne: {
          filter: { slug },
          update: { $set: { ...t, questions: questionCodes.map((c) => idOf.get(c)), sections: [] }, $setOnInsert: { slug, status: 'published' } },
          upsert: true,
        },
      });
    }
    if (setOps.length) {
      const r = await AptitudeTest.bulkWrite(setOps, { ordered: false });
      console.log(`Practice sets: ${r.upsertedCount} added, ${r.modifiedCount} updated (${setOps.length} sets of 20).`);
    }
  } catch (error) {
    console.error('Seeding failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
