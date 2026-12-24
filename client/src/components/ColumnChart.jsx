import { useState } from 'react';

// Round the top of the scale up to a clean number (4, 6, 8, 10, 20, 40 …).
function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 6, 8, 10].map((n) => n * power).find((n) => n >= value);
}

/**
 * One series of columns, with hover, arrow-key and table access to every value.
 * data: [{ key, label, value, light, note }] (light = an estimate, drawn paler)
 */
export default function ColumnChart({ title, unit, data, onPick, pickLabel, tickEvery = 7 }) {
  const [active, setActive] = useState(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const shown = active === null ? null : data[active];
  const describe = (d) => `${d.label}: ${d.value.toLocaleString('en-IN')} ${d.value === 1 ? unit[0] : unit[1]}${d.note ? ` (${d.note})` : ''}`;

  const onKeyDown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) {
      e.preventDefault();
      setActive((i) => Math.min(data.length - 1, Math.max(0, i === null ? data.length - 1 : i + step)));
    } else if (e.key === 'Enter' && onPick && shown && !shown.light) {
      onPick(shown.key);
    }
  };

  return (
    <figure className="cc">
      <figcaption>
        <strong>{title}</strong>
        <span className="cc-readout" aria-live="polite">{shown ? describe(shown) : ''}</span>
      </figcaption>
      <div
        className="cc-plot"
        role="group"
        tabIndex={0}
        aria-label={`${title}. Use the left and right arrow keys to read each value.`}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onMouseLeave={() => setActive(null)}
      >
        <div className="cc-scale" aria-hidden="true"><span>{max.toLocaleString('en-IN')}</span><span>{(max / 2).toLocaleString('en-IN')}</span><span>0</span></div>
        <div className="cc-columns" aria-hidden="true">
          {data.map((d, i) => (
            <div
              key={d.key}
              className={`cc-slot ${active === i ? 'on' : ''} ${onPick && !d.light ? 'pick' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => (onPick && !d.light ? onPick(d.key) : setActive(i))}
            >
              <span className={d.light ? 'light' : ''} style={{ height: `${(d.value / max) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="cc-ticks" aria-hidden="true">
          {data.map((d, i) => <span key={d.key}>{(data.length - 1 - i) % tickEvery === 0 ? d.tick || d.label : ''}</span>)}
        </div>
      </div>
      <details className="cc-table">
        <summary>Show as a table</summary>
        <div>
          <table>
            <thead><tr><th scope="col">When</th><th scope="col">{title}</th></tr></thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.key}>
                  <th scope="row">{onPick && !d.light ? <button type="button" onClick={() => onPick(d.key)} title={pickLabel}>{d.label}</button> : d.label}</th>
                  <td>{d.value.toLocaleString('en-IN')}{d.note ? ` (${d.note})` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
