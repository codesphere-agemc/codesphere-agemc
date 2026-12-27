const day = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const stamp = (date) => new Date(date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).toUpperCase();

// A sealed letter, folded like an inland letter: from me now, to me in a year.
export default function InlandLetter({ name, sealedAt, opensAt, fresh }) {
  return (
    <div className={`cp-inland ${fresh ? 'is-fresh' : ''}`} role="img" aria-label={`A sealed letter from ${name}, ${day(sealedAt)}, to ${name}, ${day(opensAt)}`}>
      <svg className="cp-postmark" viewBox="0 0 220 110" aria-hidden="true">
        <defs><path id="cp-ring" d="M55 55m-37 0a37 37 0 1 1 74 0a37 37 0 1 1 -74 0" /></defs>
        <circle cx="55" cy="55" r="49" /><circle cx="55" cy="55" r="29" />
        <text className="cp-ring-text"><textPath href="#cp-ring" startOffset="2%">AGEMC ALIPURDUAR</textPath></text>
        <text x="55" y="53" textAnchor="middle">{stamp(sealedAt).slice(0, 6)}</text>
        <text x="55" y="66" textAnchor="middle">{stamp(sealedAt).slice(-4)}</text>
        <path d="M108 34q14 -9 28 0t28 0t28 0t28 0M108 48q14 -9 28 0t28 0t28 0t28 0M108 62q14 -9 28 0t28 0t28 0t28 0M108 76q14 -9 28 0t28 0t28 0t28 0" />
      </svg>
      <div className="cp-to"><small>To</small><b>{name}</b><span>{day(opensAt)}</span></div>
      <div className="cp-from"><small>From</small><b>{name}</b><span>{day(sealedAt)}</span></div>
    </div>
  );
}
