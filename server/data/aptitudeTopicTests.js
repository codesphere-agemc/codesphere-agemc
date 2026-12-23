// Topic mini-tests: one per topic with enough questions. Each attempt draws
// fresh random questions from that topic (a "section" test), so students can
// retake them as practice. Created by scripts/seedAptitude.js.
//
// Shown on each topic page and in the "Topic tests" tab of /aptitude/tests,
// not in the main mock-test list (kind 'topic' keeps them apart).

const { CATEGORIES } = require('./aptitudeTopics');

const QUESTIONS = 10;
const MINUTES = 10;
// GATE PYQs are past-paper questions, used by the GATE mock instead.
const SKIP_CATEGORIES = new Set(['gate-pyqs']);

const topicTestSlug = (topicSlug) => `topic-${topicSlug}`;

/** bank: questions (code, topic, category). Returns test definitions. */
function buildTopicTests(bank) {
  const count = {};
  bank.forEach((q) => { count[q.topic] = (count[q.topic] || 0) + 1; });
  const tests = [];
  CATEGORIES.forEach((c) => {
    if (SKIP_CATEGORIES.has(c.slug)) return;
    c.topics.forEach((t) => {
      if ((count[t.slug] || 0) < QUESTIONS) return;
      tests.push({
        slug: topicTestSlug(t.slug),
        title: `${t.name}: 10-question test`,
        description: `${QUESTIONS} random ${t.name} questions in ${MINUTES} minutes. New questions every attempt, so take it as often as you like.`,
        kind: 'topic',
        track: '',
        questions: [],
        sections: [{ name: t.name, category: c.slug, topics: [t.slug], count: QUESTIONS, difficulty: '' }],
        durationMinutes: MINUTES,
        marksPerQuestion: 1,
        negativeMarks: 0.25,
        shuffleQuestions: true,
        shuffleOptions: true,
        maxAttempts: 0,
      });
    });
  });
  return tests;
}

module.exports = { buildTopicTests, topicTestSlug, TOPIC_TEST_QUESTIONS: QUESTIONS };
