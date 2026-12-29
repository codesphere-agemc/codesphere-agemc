// Company-pattern mocks and the GATE General Aptitude mock. Like the other
// sample tests, each attempt draws fresh random questions from the bank.
//
// Section mixes follow each company's usual aptitude round as reported by
// recent candidates; companies change their papers, so treat them as practice
// patterns, not official ones. The older, shorter "TCS NQT Pattern Mock" and
// "Infosys Placement Mock" stay as they are (students have attempts on them).

const LABEL = {
  quantitative: 'Quantitative Aptitude',
  logical: 'Logical Reasoning',
  verbal: 'Verbal Ability',
  technical: 'Technical (CS fundamentals)',
};

// n questions of a category: about two-thirds medium, the rest hard.
// Technical has few hard questions, so it draws from any difficulty.
const part = (category, n) => {
  if (category === 'technical') return [{ name: LABEL.technical, category, difficulty: '', count: n }];
  const hard = Math.round(n / 3);
  return [
    { name: `${LABEL[category]} (Medium)`, category, difficulty: 'medium', count: n - hard },
    { name: `${LABEL[category]} (Hard)`, category, difficulty: 'hard', count: hard },
  ];
};

const company = ({ slug, title, track, minutes, mix, note }) => {
  const total = mix.reduce((s, [, n]) => s + n, 0);
  const listed = mix.map(([c, n]) => `${n} ${LABEL[c].replace(/ \(.*\)/, '')}`).join(', ');
  return {
    slug,
    title,
    description: `${total} questions in ${minutes} minutes on the ${title.replace(/ Full Pattern Mock| Pattern Mock/, '')} aptitude pattern: ${listed}. ${note} 0.25 negative marking.`,
    kind: 'placement',
    track,
    sections: mix.flatMap(([c, n]) => part(c, n)),
    durationMinutes: minutes,
    negativeMarks: 0.25,
    shuffleOptions: true,
    maxAttempts: 0,
  };
};

module.exports = [
  company({
    slug: 'tcs-nqt-full-pattern-mock',
    title: 'TCS NQT Full Pattern Mock',
    track: 'tcs-nqt',
    minutes: 75,
    mix: [['quantitative', 20], ['logical', 20], ['verbal', 15]],
    note: 'The full-length version of the foundation aptitude section.',
  }),
  company({
    slug: 'infosys-full-pattern-mock',
    title: 'Infosys Full Pattern Mock',
    track: 'infosys',
    minutes: 60,
    mix: [['logical', 15], ['quantitative', 10], ['verbal', 20]],
    note: 'Verbal-heavy, with puzzles and arrangements in reasoning.',
  }),
  company({
    slug: 'accenture-pattern-mock',
    title: 'Accenture Pattern Mock',
    track: 'accenture',
    minutes: 60,
    mix: [['verbal', 15], ['logical', 15], ['quantitative', 10], ['technical', 10]],
    note: 'Includes a CS-fundamentals section.',
  }),
  company({
    slug: 'capgemini-pattern-mock',
    title: 'Capgemini Pattern Mock',
    track: 'capgemini',
    minutes: 60,
    mix: [['quantitative', 15], ['logical', 15], ['verbal', 10], ['technical', 10]],
    note: 'Includes a CS-fundamentals section.',
  }),
  company({
    slug: 'wipro-pattern-mock',
    title: 'Wipro Pattern Mock',
    track: 'wipro',
    minutes: 48,
    mix: [['quantitative', 16], ['logical', 14], ['verbal', 22]],
    note: 'Fast-paced: under a minute per question.',
  }),
  {
    slug: 'gate-general-aptitude-mock',
    title: 'GATE General Aptitude Mock',
    description: 'The GATE General Aptitude section: 10 real previous-year GATE CSE questions (5 one-mark, 5 two-mark style) in 30 minutes. Each question shows the paper and year it came from. 1/3 negative marking, as in GATE.',
    kind: 'full',
    track: '',
    sections: [
      { name: 'GATE GA (1-mark level)', category: 'gate-pyqs', difficulty: 'medium', count: 5 },
      { name: 'GATE GA (2-mark level)', category: 'gate-pyqs', difficulty: 'hard', count: 5 },
    ],
    durationMinutes: 30,
    negativeMarks: 0.33,
    shuffleOptions: false,
    maxAttempts: 0,
  },
];
