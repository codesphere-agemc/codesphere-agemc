const express = require('express');
const Event = require('../models/Event');
const { AptitudeTest } = require('../models/Aptitude');
const { Hackathon } = require('../models/Hackathon');

const router = express.Router();

const IST_OFFSET_MS = 5.5 * 3600000;

// Start and end of today in India, as UTC Dates.
function todayWindow(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const start = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS);
  return { start, end: new Date(start.getTime() + 86400000) };
}

const sameDay = (date, { start, end }) => date && date >= start && date < end;
const none = () => [];

// GET /api/today: everything scheduled for today (India time), so the home
// page "Today on CodeSphere" panel follows the calendar.
router.get('/', async (req, res) => {
  try {
    const win = todayWindow();
    const { start, end } = win;
    const overlapsToday = (from, to) => ({ [from]: { $lt: end }, $or: [{ [to]: { $gte: start } }, { [to]: null, [from]: { $gte: start } }] });

    const [events, tests, hackathons] = await Promise.all([
      Event.find({ status: 'published', ...overlapsToday('date', 'endDate') })
        .select('title slug category date endDate').sort({ date: 1 }).lean().catch(none),
      AptitudeTest.find({ status: 'published', ...overlapsToday('opensAt', 'closesAt') })
        .select('title slug kind opensAt closesAt durationMinutes').sort({ opensAt: 1 }).lean().catch(none),
      Hackathon.find({
        status: 'published',
        $or: [
          { regStart: { $lt: end }, regEnd: { $gte: start } },
          { submissionStart: { $lt: end }, submissionEnd: { $gte: start } },
        ],
      }).select('title slug regStart regEnd submissionStart submissionEnd').lean().catch(none),
    ]);

    const items = [
      ...events.map((e) => ({
        type: 'event',
        title: e.title,
        label: sameDay(e.date, win) ? `${e.category} · starts today` : `${e.category} · on now`,
        at: e.date,
        to: `/events/${e.slug}`,
      })),
      ...tests.map((t) => ({
        type: 'aptitude',
        title: t.title,
        label: sameDay(t.opensAt, win)
          ? `Aptitude test opens today · ${t.durationMinutes} min`
          : sameDay(t.closesAt, win) ? 'Aptitude test · closes today' : `Aptitude test · open now · ${t.durationMinutes} min`,
        at: t.opensAt,
        to: '/aptitude/tests',
      })),
      ...hackathons.map((h) => {
        const submitting = h.submissionStart < end && h.submissionEnd >= start;
        let label = submitting ? 'Hackathon · submissions open' : 'Hackathon · registration open';
        if (sameDay(h.submissionStart, win)) label = 'Hackathon · submissions open today';
        else if (sameDay(h.submissionEnd, win)) label = 'Hackathon · last day to submit';
        else if (!submitting && sameDay(h.regStart, win)) label = 'Hackathon · registration opens today';
        else if (!submitting && sameDay(h.regEnd, win)) label = 'Hackathon · last day to register';
        return { type: 'hackathon', title: h.title, label, at: submitting ? h.submissionStart : h.regStart, to: `/hackathons/${h.slug}` };
      }),
    ];
    // Things starting today first, then the rest.
    items.sort((a, b) => Number(/today/.test(b.label)) - Number(/today/.test(a.label)) || new Date(a.at) - new Date(b.at));

    return res.json({ date: start.toISOString(), items });
  } catch (error) {
    console.error('Today error:', error);
    return res.status(500).json({ message: 'Could not load today.' });
  }
});

module.exports = router;
