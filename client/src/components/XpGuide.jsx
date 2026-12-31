import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DAILY_LIMIT, DAILY_MOST, SLOWDOWN, countedXp } from '../lib/xp';
import '../css/XpGuide.css';

// "How your score is calculated" on the leaderboard page: six steps with graphs.
// The points below repeat the server's (utils/progress.js, utils/activity.js,
// utils/openSource.js, routes/aptitude*Routes.js, data/buildChallenges.js).
const POINTS = [
  { name: 'Mock test question', icon: 'bi-ui-checks', least: 2, most: 2, note: 'for each right answer, on your first try of the test' },
  { name: 'Aptitude question', icon: 'bi-calculator', least: 2, most: 10, note: 'very easy 2, easy 4, medium 6, hard 10' },
  { name: 'Aptitude daily challenge', icon: 'bi-calendar-check', least: 4, most: 30, note: '4 for each of 5 questions, plus 10 if all are right' },
  { name: 'Reverse Coding', icon: 'bi-terminal', least: 10, most: 30, note: 'the points shown on the challenge, usually 10 to 30' },
  { name: 'Daily bug', icon: 'bi-bug-fill', least: 12, most: 50, note: 'harder bugs and longer streaks earn more' },
  { name: 'Coding challenge', icon: 'bi-code-square', least: 10, most: 50, note: 'beginner 10, easy 20, medium 30, hard 50' },
  { name: 'Treasure hunt', icon: 'bi-compass', least: 50, most: 50, note: 'for finishing the hunt' },
  { name: 'Merged GitHub pull request', icon: 'bi-github', least: 60, most: 60, note: 'no daily limit' },
  { name: 'Build challenge', icon: 'bi-hammer', least: 40, most: 120, note: 'easy 40, medium 80, hard 120' },
  { name: 'Guided project', icon: 'bi-kanban', least: 50, most: 150, note: 'beginner 50, intermediate 100, advanced 150' },
];
const POINTS_TOP = 150;

const BUGS = [['Beginner', 10], ['Easy', 15], ['Medium', 20], ['Hard', 30]];
const PR_XP = 60;

const DAY_SUM = [
  ['10 easy aptitude questions, right first time', '10 × 4', 40],
  ['Daily goals: 5 answered, then 10 answered', '10 + 20', 30],
  ['A medium daily bug, on day 4 of a streak', '20 + (4 × 2)', 28],
  ['1 easy coding challenge', '1 × 20', 20],
];
const DAY_TOTAL = DAY_SUM.reduce((sum, [, , xp]) => sum + xp, 0);

const DAY_EXAMPLES = [100, 250, 300, 400, 500, 1000, 5000];

const WEEK = [
  { label: 'Monday', earned: DAY_TOTAL },
  { label: 'Tuesday', earned: 400 },
  { label: 'Wednesday', earned: 250 },
].map((day) => ({ ...day, xp: countedXp(day.earned) }));

const TRY = [
  { key: 'easy', name: 'Easy aptitude questions', xp: 4, start: 10, max: 200 },
  { key: 'hard', name: 'Hard aptitude questions', xp: 10, start: 5, max: 200 },
  { key: 'reverse', name: 'Reverse Coding challenges (20 points)', xp: 20, start: 2, max: 50 },
  { key: 'coding', name: 'Medium coding challenges', xp: 30, start: 0, max: 2 },
  { key: 'pr', name: 'Merged GitHub pull requests', xp: PR_XP, start: 1, max: 20 },
];

const number = (n) => n.toLocaleString('en-IN');
const decimal = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

// The width of an element, so the graph's text stays readable on a phone.
function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function Step({ n, title, children }) {
  return (
    <li className="xg-step">
      <h3><span aria-hidden="true">{n}</span> {title}</h3>
      {children}
    </li>
  );
}

// XP earned in a day (across) against XP that counts (up), both on the same scale.
const CURVE_MAX = 1000;

function LimitCurve({ earned, onPick }) {
  const [ref, width] = useWidth();
  const height = width < 480 ? 260 : 320;
  const box = { left: 46, right: width - 14, top: 14, bottom: height - 42 };
  const x = (v) => box.left + (v / CURVE_MAX) * (box.right - box.left);
  const y = (v) => box.bottom - (v / CURVE_MAX) * (box.bottom - box.top);
  const points = Array.from({ length: CURVE_MAX / 10 + 1 }, (_, i) => i * 10);
  const curve = points.map((v) => `${x(v).toFixed(1)},${y(countedXp(v)).toFixed(1)}`).join(' ');
  const counted = countedXp(earned);
  const pick = (e) => {
    const { left } = e.currentTarget.getBoundingClientRect();
    const value = ((e.clientX - left - box.left) / (box.right - box.left)) * CURVE_MAX;
    onPick(Math.min(CURVE_MAX, Math.max(0, Math.round(value / 10) * 10)));
  };
  const nearRight = x(earned) > width - 130;

  return (
    <div ref={ref} className="xg-curve">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`Graph: XP that counts rises with XP earned up to ${DAILY_LIMIT}, then flattens out and never passes ${DAILY_MOST}.`}
        onPointerDown={pick}
        onPointerMove={(e) => { if (e.pointerType === 'mouse') pick(e); }}
      >
        {[0, 250, 500, 750, 1000].map((v) => (
          <g key={v}>
            <line className="xg-grid" x1={box.left} x2={box.right} y1={y(v)} y2={y(v)} />
            <text x={box.left - 8} y={y(v) + 4} textAnchor="end">{number(v)}</text>
            <text x={x(v)} y={box.bottom + 18} textAnchor={v === CURVE_MAX ? 'end' : 'middle'}>{number(v)}</text>
          </g>
        ))}
        <text x={(box.left + box.right) / 2} y={height - 6} textAnchor="middle">XP you earn in one day</text>
        <polygon className="xg-lost" points={`${curve} ${x(CURVE_MAX)},${y(CURVE_MAX)} ${x(DAILY_LIMIT)},${y(DAILY_LIMIT)}`} />
        <line className="xg-all" x1={x(0)} y1={y(0)} x2={x(CURVE_MAX)} y2={y(CURVE_MAX)} />
        <polyline className="xg-line" points={curve} />
        <line className="xg-cursor" x1={x(earned)} x2={x(earned)} y1={box.top} y2={box.bottom} />
        <circle className="xg-dot" cx={x(earned)} cy={y(counted)} r="6" />
        <text className="xg-value" x={x(earned) + (nearRight ? -10 : 10)} y={y(counted) + (earned < 120 ? -12 : 22)} textAnchor={nearRight ? 'end' : 'start'}>{number(counted)} counts</text>
      </svg>
    </div>
  );
}

// The equation, worked out for the XP picked on the graph.
function Equation({ earned }) {
  if (earned <= DAILY_LIMIT) {
    return (
      <p className="xg-work">
        You earned {number(earned)} XP. That isn&apos;t more than {DAILY_LIMIT}, so all of it counts: <strong>{number(earned)} XP</strong>.
      </p>
    );
  }
  const extra = earned - DAILY_LIMIT;
  const divide = 1 + SLOWDOWN * extra;
  return (
    <ol className="xg-work">
      <li><span>Find the extra XP</span> {number(earned)} − {DAILY_LIMIT} = <strong>{number(extra)}</strong></li>
      <li><span>Find what to divide it by</span> 1 + ({SLOWDOWN} × {number(extra)}) = <strong>{decimal(divide)}</strong></li>
      <li><span>Shrink the extra XP</span> {number(extra)} ÷ {decimal(divide)} = <strong>{decimal(extra / divide)}</strong></li>
      <li><span>Add it to the first {DAILY_LIMIT}</span> {DAILY_LIMIT} + {decimal(extra / divide)} = <strong>{number(countedXp(earned))} XP counts</strong> (rounded)</li>
    </ol>
  );
}

function SplitBar({ name, detail, earned, counted }) {
  return (
    <div className="xg-split">
      <p><strong>{name}</strong> {detail}</p>
      <div className="xg-split-bar" aria-hidden="true">
        <span className="is-counted" style={{ flexGrow: counted }} />
        {earned > counted && <span className="is-lost" style={{ flexGrow: earned - counted }} />}
      </div>
      <p className="xg-split-value"><strong>{number(counted)} XP counts</strong> of {number(earned)} earned</p>
    </div>
  );
}

// Each day stands on top of the ones before it, up to the total.
function Total() {
  const parts = [
    ...WEEK.map((day) => ({ label: day.label, xp: day.xp })),
    { label: '2 merged PRs', xp: 2 * PR_XP },
  ];
  const total = parts.reduce((sum, part) => sum + part.xp, 0);
  const columns = parts.map((part, i) => ({ ...part, from: parts.slice(0, i).reduce((sum, p) => sum + p.xp, 0) }));
  return (
    <figure className="xg-figure">
      <figcaption>Riya&apos;s score, added up</figcaption>
      <ol className="xg-total">
        {[...columns, { label: 'Score', xp: total, from: 0, isTotal: true }].map((c) => (
          <li key={c.label}>
            <div aria-hidden="true">
              <span className={c.isTotal ? 'is-total' : ''} style={{ bottom: `${(c.from / total) * 100}%`, height: `${(c.xp / total) * 100}%` }}>
                <b>{c.isTotal ? '' : '+'}{number(c.xp)}</b>
              </span>
            </div>
            <span>{c.label}<span className="visually-hidden">: {number(c.xp)} XP</span></span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function TryIt() {
  const [counts, setCounts] = useState(() => Object.fromEntries(TRY.map((item) => [item.key, item.start])));
  const set = (item, value) => setCounts((all) => ({ ...all, [item.key]: Math.min(item.max, Math.max(0, Math.round(Number(value)) || 0)) }));

  const answered = counts.easy + counts.hard;
  const goals = (answered >= 5 ? 10 : 0) + (answered >= 10 ? 20 : 0);
  const solved = TRY.filter((item) => item.key !== 'pr').reduce((sum, item) => sum + counts[item.key] * item.xp, 0);
  const earned = solved + goals;
  const counted = countedXp(earned);
  const github = counts.pr * PR_XP;

  return (
    <div className="xg-try">
      <ul>
        {TRY.map((item) => (
          <li key={item.key}>
            <label htmlFor={`xg-${item.key}`}>{item.name} <small>{item.xp} XP each</small></label>
            <div className="xg-stepper">
              <button type="button" onClick={() => set(item, counts[item.key] - 1)} disabled={counts[item.key] === 0} aria-label={`Fewer: ${item.name}`}>−</button>
              <input id={`xg-${item.key}`} type="number" inputMode="numeric" min="0" max={item.max} value={String(counts[item.key])} onChange={(e) => set(item, e.target.value)} />
              <button type="button" onClick={() => set(item, counts[item.key] + 1)} disabled={counts[item.key] === item.max} aria-label={`More: ${item.name}`}>+</button>
            </div>
          </li>
        ))}
      </ul>
      <dl aria-live="polite">
        <div><dt>Problems solved</dt><dd>{number(solved)} XP</dd></div>
        <div><dt>Aptitude daily goals</dt><dd>+ {goals} XP</dd></div>
        <div><dt>After the daily limit</dt><dd>{number(earned)} → {number(counted)} XP</dd></div>
        <div><dt>GitHub, no limit</dt><dd>+ {number(github)} XP</dd></div>
        <div className="is-total"><dt>Added to your score</dt><dd>{number(counted + github)} XP</dd></div>
      </dl>
    </div>
  );
}

export default function XpGuide() {
  const [earned, setEarned] = useState(400);

  return (
    <section className="xg" id="xp" aria-labelledby="xg-title">
      <h2 id="xg-title"><i className="bi bi-calculator" aria-hidden="true" /> How your score is calculated</h2>
      <p className="xg-short">
        <strong>In short:</strong> every problem you solve earns XP. The first {DAILY_LIMIT} XP of each day count in full, and
        extra XP counts for less. Your score is all your days added together, plus your GitHub XP.
      </p>

      <ol className="xg-steps">
        <Step n={1} title="Every problem you solve earns XP">
          <p>XP means points. Harder work earns more of them.</p>
          <figure className="xg-figure">
            <figcaption>XP for one solve</figcaption>
            <p className="xg-key"><span><i className="is-counted" /> the least you get</span> <span><i className="is-range" /> up to the most</span></p>
            <ul className="xg-points">
              {POINTS.map((p) => (
                <li key={p.name}>
                  <span className="xg-points-name"><i className={`bi ${p.icon}`} aria-hidden="true" /> {p.name}</span>
                  <span className="xg-points-bar" aria-hidden="true">
                    <span className="is-counted" style={{ width: `${(p.least / POINTS_TOP) * 80}%` }} />
                    {p.most > p.least && <span className="is-range" style={{ width: `${((p.most - p.least) / POINTS_TOP) * 80}%` }} />}
                    <b>{p.least === p.most ? p.most : `${p.least}–${p.most}`}</b>
                  </span>
                  <small>{p.note}</small>
                </li>
              ))}
            </ul>
          </figure>
          <details>
            <summary>What earns XP, and what doesn&apos;t</summary>
            <ul>
              <li><strong>Aptitude practice:</strong> only a right <em>first</em> answer earns XP, because the solution is shown after you answer.</li>
              <li><strong>Aptitude daily goals:</strong> answer 5 questions for +10, and 10 questions for +20 more. Every 7th day of your aptitude streak adds +25.</li>
              <li><strong>Reverse Coding:</strong> passing only some hidden tests earns up to half the points. Only your best score for each challenge counts, and hints are free.</li>
              <li><strong>Coding challenges and projects:</strong> each one pays once. Projects count on the day you submitted them, once they&apos;re approved.</li>
              <li><strong>GitHub:</strong> connect it on your profile so pull requests merged into the <Link to="/leaderboard#open-source" reloadDocument>CodeSphere repository</Link> are linked to you.</li>
            </ul>
            <p><strong>Daily bug:</strong> a correct fix earns its base XP, plus 2 XP for each day of your streak, up to 20 extra.</p>
            <table className="lb-table">
              <thead><tr><th>Difficulty</th><th>Base XP</th><th>Day 1 of streak</th><th>Day 10+ of streak</th></tr></thead>
              <tbody>
                {BUGS.map(([level, xp]) => <tr key={level}><td>{level}</td><td>{xp}</td><td>{xp + 2}</td><td>{xp + 20}</td></tr>)}
              </tbody>
            </table>
          </details>
        </Step>

        <Step n={2} title="Add up everything you solved that day">
          <p>Multiply how many you solved by the XP for each one, then add it all up. Here is Riya&apos;s Monday (Riya is a made-up member):</p>
          <table className="xg-sum">
            <tbody>
              {DAY_SUM.map(([what, sum, xp]) => <tr key={what}><th scope="row">{what}</th><td>{sum}</td><td>{xp} XP</td></tr>)}
            </tbody>
            <tfoot><tr><th scope="row">Earned on Monday</th><td /><td>{DAY_TOTAL} XP</td></tr></tfoot>
          </table>
          <p>{DAY_TOTAL} is less than {DAILY_LIMIT}, so <strong>all {DAY_TOTAL} XP count</strong>. A day starts and ends at midnight, India time.</p>
        </Step>

        <Step n={3} title={`After ${DAILY_LIMIT} XP in a day, extra XP counts for less`}>
          <p>
            Think of a glass. The first {DAILY_LIMIT} XP fill it easily. After that only a few more drops fit, however much
            you pour. One day can never count for more than <strong>{DAILY_MOST} XP</strong>.
          </p>
          <figure className="xg-figure">
            <figcaption>XP earned in a day, and how much of it counts</figcaption>
            <p className="xg-key xg-curve-key">
              <span><i className="is-counted" /> XP that counts</span> <span><i className="is-dashed" /> if there were no limit</span> <span><i className="is-lost" /> doesn&apos;t count</span>
            </p>
            <LimitCurve earned={earned} onPick={setEarned} />
            <label className="xg-slider">
              <span>Move the slider: you earn <strong>{number(earned)} XP</strong> in a day</span>
              <input type="range" min="0" max={CURVE_MAX} step="10" value={earned} onChange={(e) => setEarned(Number(e.target.value))} />
            </label>
          </figure>
          <div className="xg-equation">
            <h4>The equation</h4>
            <p className="xg-formula">
              counts = {DAILY_LIMIT} + extra ÷ <span>(1 + {SLOWDOWN} × extra)</span>
            </p>
            <p>&quot;Extra&quot; is the XP you earned above {DAILY_LIMIT} that day. For {number(earned)} XP it works out like this:</p>
            <Equation earned={earned} />
          </div>
          <details>
            <summary>Show more examples as a table</summary>
            <table className="lb-table">
              <thead><tr><th>XP earned in a day</th><th>XP that counts</th></tr></thead>
              <tbody>{DAY_EXAMPLES.map((v) => <tr key={v}><td>{number(v)}</td><td>{number(countedXp(v))}</td></tr>)}</tbody>
            </table>
          </details>
        </Step>

        <Step n={4} title="So steady practice beats one huge day">
          <p>Both members below earned 1,000 XP. Only the days are different.</p>
          <figure className="xg-figure">
            <figcaption>1,000 XP earned in two ways</figcaption>
            <p className="xg-key"><span><i className="is-counted" /> counts</span> <span><i className="is-lost" /> doesn&apos;t count</span></p>
            <SplitBar name="One huge day:" detail="1,000 XP in 1 day" earned={1000} counted={countedXp(1000)} />
            <SplitBar name="Steady practice:" detail="250 XP a day for 4 days" earned={1000} counted={4 * countedXp(250)} />
          </figure>
        </Step>

        <Step n={5} title="Add your days together, plus GitHub">
          <p>
            On Tuesday Riya earned 400 XP, so {WEEK[1].xp} count. On Wednesday Riya earned 250, so all 250 count. Two pull requests were also
            merged: 2 × {PR_XP} = {2 * PR_XP} XP. GitHub XP has no daily limit and doesn&apos;t use up your {DAILY_LIMIT}.
          </p>
          <Total />
          <p className="xg-formula">score = all your days + <span>GitHub XP</span> + <span>birthday bonus</span></p>
          <p><strong>Birthday bonus:</strong> the XP that counts on your birthday is tripled, and your gift box holds 20 to 100 XP more.</p>
        </Step>

        <Step n={6} title="Try it with your own numbers">
          <p>How many would you solve in one day?</p>
          <TryIt />
        </Step>
      </ol>

      <p className="xg-note">
        The daily limit is the same for everyone and covers every past day too, so some older scores went down. The half-year
        race uses the same steps, but only for XP earned during those six months.
      </p>
    </section>
  );
}
