import { useState } from 'react';
import { MAX_AGE, MIN_AGE, MONTHS, daysIn, toDate } from '../lib/memberDetails';
import '../css/MemberDetails.css';

const split = (value) => {
  const [year = '', month = '', day = ''] = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').map((n) => String(Number(n))) : [];
  return { year, month, day };
};

/** Day, month and year lists. Calls onChange with YYYY-MM-DD, or '' until all three are chosen. */
export default function BirthDateInput({ id, value = '', onChange, disabled = false }) {
  const [parts, setParts] = useState(() => split(value));
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: MAX_AGE - MIN_AGE + 1 }, (_, i) => thisYear - MIN_AGE - i);

  const change = (key, next) => {
    const now = { ...parts, [key]: next };
    // 31 stops existing when the month changes to February.
    if (Number(now.day) > daysIn(Number(now.year), Number(now.month))) now.day = '';
    setParts(now);
    onChange(now.year && now.month && now.day ? toDate(now.year, now.month, now.day) : '');
  };

  return (
    <div className="bdate" role="group" aria-labelledby={`${id}-label`}>
      <select id={id} aria-label="Day" value={parts.day} disabled={disabled} required onChange={(e) => change('day', e.target.value)}>
        <option value="">Day</option>
        {Array.from({ length: daysIn(Number(parts.year), Number(parts.month)) }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
      </select>
      <select aria-label="Month" value={parts.month} disabled={disabled} required onChange={(e) => change('month', e.target.value)}>
        <option value="">Month</option>
        {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
      </select>
      <select aria-label="Year" value={parts.year} disabled={disabled} required onChange={(e) => change('year', e.target.value)}>
        <option value="">Year</option>
        {years.map((year) => <option key={year} value={year}>{year}</option>)}
      </select>
    </div>
  );
}
