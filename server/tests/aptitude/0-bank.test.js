// The question bank itself: the checker must pass, and the code rule shared by
// the checker and the admin editor must accept every code in the bank (older
// batches use prefixes like GATE-QA-1 or DI-12) while rejecting junk.
const path = require('path');
const { spawnSync } = require('child_process');

const SERVER = path.resolve(__dirname, '../..');
const { validateQuestion, CODE_RE } = require(path.join(SERVER, 'utils/aptitudeValidate'));
const { raw, retired } = require(path.join(SERVER, 'data/aptitudeQuestions'));
const sets = require(path.join(SERVER, 'data/aptitudeTestSets.json'));

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

const run = spawnSync(process.execPath, [path.join(SERVER, 'scripts/checkAptitude.js')], { cwd: SERVER, encoding: 'utf8' });
const problems = (run.stdout.match(/^ {2}- .*/gm) || []);
check('question checker passes', run.status === 0, problems.slice(0, 3).join(' | '));

const badCodes = raw.filter((q) => !CODE_RE.test(q.code));
check('every code in the bank fits the shared code rule', badCodes.length === 0, badCodes.slice(0, 3).map((q) => q.code).join(', '));

const sample = { topic: 'percentage', difficulty: 'easy', statement: 'What is 10% of 50?', options: ['5', '10', '15', '20'], answer: 0, explanation: '10% of 50 is 50 ÷ 10 = 5.' };
const codeOk = (code) => !validateQuestion({ ...sample, code }).errors.some((e) => /^Code /.test(e));
check('admin editor accepts older codes (GATE-QA-1, DI-12, B8-QA-ALG-3, PB-QA-248)', ['GATE-QA-1', 'DI-12', 'B8-QA-ALG-3', 'PB-QA-248', 'QA-PCT-004'].every(codeOk));
check('admin editor rejects malformed codes', !['qa pct 4', 'QA_PCT_4', '-QA-1', 'QA', 'QA-', 'A-VERY-LONG-CODE-THAT-IS-TOO-LONG-1'].some(codeOk));

const retiredInBank = raw.filter((q) => retired[q.code]);
check('retired questions are left out of the bank', retiredInBank.length === 0);
const codes = new Set(raw.map((q) => q.code));
const missing = sets.flatMap((s) => s.questionCodes).filter((c) => !codes.has(c));
check('every practice-set question is in the bank (none retired)', missing.length === 0, missing.slice(0, 3).join(', '));

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exitCode = fails ? 1 : 0;
