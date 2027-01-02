const mongoose = require('mongoose');

// An open internship from a company's job board or an official programme page.
// Filled by utils/internships.js; each links to the original listing.
const internshipSchema = new mongoose.Schema({
  _id: String, // source + the listing's own id
  source: { type: String, required: true, index: true },
  kind: { type: String, enum: ['company', 'programme', 'portal'], required: true }, // portal: AICTE's
  title: { type: String, required: true },
  organisation: { type: String, required: true },
  fields: [String],
  location: String,
  india: Boolean,
  mode: { type: String, enum: ['remote', 'hybrid', 'onsite'] },
  years: [Number], // years of study the listing names
  batches: [Number], // graduation years the listing names
  pay: String,
  eligibility: String,
  postedAt: Date,
  deadline: Date,
  note: String, // e.g. "Applications open soon", in the page's words
  url: { type: String, required: true },
  version: String, // the board's own "last updated", to skip what hasn't changed
  firstSeenAt: Date,
  confirmedAt: Date, // when the source last showed it
}, { versionKey: false });

// The latest check of one professor (utils/professors.js).
const professorCheckSchema = new mongoose.Schema({
  _id: String,
  title: String,
  checkedAt: Date,
  missing: Boolean, // no longer on the official page
  missingAt: Date,
  btechGone: Boolean, // their page no longer has the sentence behind the BTech label
  btechCheckedAt: Date,
}, { versionKey: false });

// The latest refresh: 'internships' and 'professors'.
const refreshSchema = new mongoose.Schema({
  _id: String,
  startedAt: Date,
  finishedAt: Date,
  updatedAt: Date, // the last refresh that read at least one source
  sources: [{ _id: false, name: String, url: String, ok: Boolean, count: Number, error: String, notes: [String] }],
}, { versionKey: false });

module.exports = {
  Internship: mongoose.models.Internship || mongoose.model('Internship', internshipSchema),
  ProfessorCheck: mongoose.models.ProfessorCheck || mongoose.model('ProfessorCheck', professorCheckSchema),
  OpportunityRefresh: mongoose.models.OpportunityRefresh || mongoose.model('OpportunityRefresh', refreshSchema),
};
