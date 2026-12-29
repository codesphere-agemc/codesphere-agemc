// Smart revision: a question answered wrong comes back after 1, 3 and 7 days.
// A right answer moves it to the next gap, the third one marks it understood,
// and a wrong answer, here or anywhere else, starts it again.
// Kept on each entry of the mistake notebook (AptitudeProgress.mistakes).
const mongoose = require('mongoose');
const { AptitudeProgress, AptitudeQuestion } = require('../models/Aptitude');
const { dateInIndia, shiftDate } = require('./progress');

const GAPS = [1, 3, 7]; // days, by how many times in a row it was right
const EACH_DAY = 10;

const id = (value) => new mongoose.Types.ObjectId(String(value));
// Entries saved before revision existed come back the day after the mistake.
const dueOn = (m) => m.due || shiftDate(dateInIndia(new Date(m.at || 0)), GAPS[0]);
const doneOn = (mistakes, day) => mistakes.filter((m) => m.revised === day).length;

/** What a member can revise today, longest overdue first, before the daily limit. */
function dueList(mistakes, today) {
  return mistakes
    .filter((m) => !m.understood && m.revised !== today && dueOn(m) <= today)
    .sort((a, b) => dueOn(a).localeCompare(dueOn(b)) || new Date(a.at) - new Date(b.at));
}
const roomToday = (mistakes, today) => Math.max(0, EACH_DAY - doneOn(mistakes, today));

/** How many questions each member has to revise today: Map of user id to number. */
async function countsFor(progressList, today = dateInIndia()) {
  const due = progressList.map((p) => [String(p.user), dueList(p.mistakes || [], today), roomToday(p.mistakes || [], today)]);
  const ids = [...new Set(due.flatMap(([, list]) => list.map((m) => String(m.question))))];
  const published = new Set(ids.length ? (await AptitudeQuestion.find({ _id: { $in: ids }, status: 'published' }).select('_id').lean()).map((q) => String(q._id)) : []);
  return new Map(due.map(([user, list, room]) => [user, Math.min(room, list.filter((m) => published.has(String(m.question))).length)]));
}

/** Puts wrong answers in the notebook, once each; ones already there start again. */
async function addMistakes(userId, questionIds, now = new Date()) {
  const ids = [...new Set(questionIds.map(String))].map(id);
  if (!ids.length) return;
  const due = shiftDate(dateInIndia(now), GAPS[0]);
  await AptitudeProgress.updateOne({ user: userId }, { $setOnInsert: { user: userId } }, { upsert: true })
    .catch((error) => { if (error.code !== 11000) throw error; }); // a parallel request made it
  const progress = await AptitudeProgress.findOne({ user: userId }).select('mistakes').lean();
  const have = new Set((progress?.mistakes || []).map((m) => String(m.question)));
  const again = ids.filter((q) => have.has(String(q)));
  const fresh = ids.filter((q) => !have.has(String(q)));
  if (again.length) {
    await AptitudeProgress.updateOne(
      { user: userId },
      { $set: { 'mistakes.$[m].step': 0, 'mistakes.$[m].due': due, 'mistakes.$[m].understood': false } },
      { arrayFilters: [{ 'm.question': { $in: again } }] },
    );
  }
  // The filter keeps a double tap from adding the same question twice.
  if (fresh.length) {
    await AptitudeProgress.updateOne(
      { user: userId, 'mistakes.question': { $nin: fresh } },
      { $push: { mistakes: { $each: fresh.map((question) => ({ question, at: now, due })) } } },
    );
  }
}

/** Saves one revision answer, once a day per question. Null when it isn't up today. */
async function saveRevision(userId, questionId, correct, today = dateInIndia()) {
  const progress = await AptitudeProgress.findOne({ user: userId }).select('mistakes').lean();
  const mistakes = progress?.mistakes || [];
  const entry = dueList(mistakes, today).find((m) => String(m.question) === String(questionId));
  if (!entry || !roomToday(mistakes, today)) return null;
  const step = correct ? (entry.step || 0) + 1 : 0;
  const understood = step >= GAPS.length;
  const due = understood ? '' : shiftDate(today, GAPS[step]);
  const saved = await AptitudeProgress.updateOne(
    { user: userId, mistakes: { $elemMatch: { question: id(questionId), understood: { $ne: true }, revised: { $ne: today } } } },
    { $set: { 'mistakes.$.step': step, 'mistakes.$.due': due, 'mistakes.$.understood': understood, 'mistakes.$.revised': today } },
  );
  return saved.matchedCount ? { step, understood, due } : null;
}

module.exports = { GAPS, EACH_DAY, dueOn, doneOn, dueList, roomToday, countsFor, addMistakes, saveRevision };
