// All seed questions, ready to insert. Option order is shuffled once, in a
// fixed way per question code, so the correct answer isn't always "A" but a
// re-seed never moves it.
const batch1 = require('./batch1');
const batch2 = require('./batch2');
// Curated from a 100k template set: broken, mislabelled and repeated questions removed,
// at most 40 per topic. See docs/aptitude.md.
const batch3 = require('./batch3.json');
const batch4 = require('./batch4');
// Original questions for calendar, clocks, arithmetic, reasoning and the spatial topics.
const batch5 = require('./batch5');
const batch6Verbal = require('./batch6_verbal.json');
const batch6Di = require('./batch6_di.json');
// Placement-prep set (110k template questions): verified by recomputation, repeats and
// ambiguous antonyms removed, at most 60 per topic. Adds the Technical category.
const batch7 = require('./batch7_placement.json');
const batch7Extracted = require('./batch7_extracted.json');
// Original technical questions (DBMS, OS, networks, OOP, data structures).
const batch8 = require('./batch8_technical');
const batch8Standard = require('./batch8_standard.json');
const batch9Standard = require('./batch9_standard.json');
const batch10GateVerbal = require('./batch10_gate_verbal.json');
const batch11Di250 = require('./batch11_di_250.json');
const batch12Mixed = require('./batch12_mixed.json');
const batch13PracticeBank = require('./batch13_practice_bank.json');
const batch14_500 = require('./batch14_500.json');
const batch15GatePyqs = require('./batch15_gate_pyqs.json');
// The fixed 'Hard Aptitude Mock Test: Set 1' paper (see aptitudeTestSets.json).
const batch16HardMock = require('./batch16_hard_mock.json');

// Retired questions (duplicates and the like) are left out; see retired.js.
const retired = require('./retired');

const ALL = [...batch1, ...batch2, ...batch3, ...batch4, ...batch5, ...batch6Verbal, ...batch6Di, ...batch7, ...batch7Extracted, ...batch8, ...batch8Standard, ...batch9Standard, ...batch10GateVerbal, ...batch11Di250, ...batch12Mixed, ...batch13PracticeBank, ...batch14_500, ...batch15GatePyqs, ...batch16HardMock]
  .filter((q) => !retired[q.code]);

function seededShuffle(items, seedText) {
  let seed = 0;
  for (const ch of seedText) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const order = items.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function prepared() {
  return ALL.map((question) => {
    const order = seededShuffle(question.options, question.code);
    const options = order.map((i) => question.options[i]);
    const { verify, ...rest } = question;
    return { ...rest, options, answer: order.indexOf(question.answer), verify };
  });
}

module.exports = { raw: ALL, prepared, retired };
