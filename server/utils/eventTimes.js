// When an event starts and ends. An event without an end time counts until the
// end of its day in India, as on the event page.
const DAY_MS = 24 * 60 * 60 * 1000;
const INDIA_MS = 5.5 * 60 * 60 * 1000;

const EARLY_MS = 30 * 60 * 1000; // check-in opens this long before the start
const LATE_MS = 30 * 60 * 1000; // and stays open this long after the end, as events run over

const startOf = (event) => new Date(event.date).getTime();

function endOf(event) {
  const start = startOf(event);
  const end = event.endDate ? new Date(event.endDate).getTime() : 0;
  if (end > start) return end;
  return Math.floor((start + INDIA_MS) / DAY_MS + 1) * DAY_MS - INDIA_MS;
}

const checkInOpensAt = (event) => startOf(event) - EARLY_MS;
const checkInClosesAt = (event) => endOf(event) + (event.endDate ? LATE_MS : 0);

module.exports = { startOf, endOf, checkInOpensAt, checkInClosesAt };
