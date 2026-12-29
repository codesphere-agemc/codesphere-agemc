// Everything around the day of an event: checking in at the door, and
// certificates and feedback afterwards.
// Mounted on /api/events, before eventRoutes.
const express = require('express');
const mongoose = require('mongoose');
const { protect, adminOnly, optionalAuth } = require('../middleware/authMiddleware');
const { createLimiter } = require('../utils/rateLimit');
const checkIn = require('../utils/checkIn');
const certificates = require('../utils/eventCertificates');
const feedback = require('../utils/eventFeedback');

const router = express.Router();
const writeLimiter = createLimiter({ windowMs: 10 * 60 * 1000, max: 30 });

// Runs work(req) and sends what it returns: { status?, ...body }.
const handle = (message, work) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { status, ...body } = await work(req);
    return res.status(status || 200).json(body);
  } catch (error) {
    console.error('Event day error:', error);
    return res.status(500).json({ message });
  }
};

router.param('id', (req, res, next, id) => (mongoose.isValidObjectId(id) ? next() : res.status(400).json({ message: 'Invalid event ID.' })));

function memberOnly(req, res, next) {
  if (req.user?.role === 'user') return next();
  return res.status(403).json({ message: 'This is for members. Sign in with your member account.' });
}

// ---------- check-in ----------

// POST /api/events/:id/check-in/scan { code } -> { pass, event }
// No limit per address: a whole hall shares one Wi-Fi, and codes can't be guessed.
router.post('/:id/check-in/scan', handle('Could not read that code. Try again.', (req) => checkIn.scan(req.params.id, req.body?.code)));

// POST /api/events/:id/check-in { pass }
router.post('/:id/check-in', protect, memberOnly, writeLimiter, handle('Could not check you in. Try again.', (req) => checkIn.checkIn(req.params.id, req.user, req.body?.pass)));

// GET /api/events/admin/:id/check-in: the organiser's screen.
router.get('/admin/:id/check-in', protect, adminOnly, handle('Could not load check-in.', (req) => checkIn.screen(req.params.id)));

// ---------- certificates ----------

// GET /api/events/certificates/EV-7KQ2M-9XWTR: open to anyone who has the code.
router.get('/certificates/:code', optionalAuth, handle('Could not load the certificate.', (req) => certificates.read(req.params.code, req.user)));
router.get('/certificates/member/:username', protect, handle('Could not load certificates.', (req) => certificates.listByUsername(req.params.username)));
router.get('/my-certificates', protect, handle('Could not load your certificates.', (req) => certificates.listOf(req.user._id)));

router.get('/admin/:id/certificates', protect, adminOnly, handle('Could not load certificates.', (req) => certificates.adminList('event', req.params.id)));
router.post('/admin/:id/certificates', protect, adminOnly, handle('Could not issue the certificates. Try again.', (req) => certificates.issue('event', req.params.id, req.user._id)));
router.put('/admin/:id/certificates/design', protect, adminOnly, handle('Could not save the design.', (req) => certificates.saveDesign('event', req.params.id, req.body || {}, req.user._id)));

// PATCH /api/events/admin/certificates/:code { name?, award?, withdrawn? }
router.patch('/admin/certificates/:code', protect, adminOnly, handle('Could not change the certificate.', (req) => certificates.change('event', req.params.code, req.body || {}, req.user._id)));

// ---------- feedback ----------

router.get('/:id/feedback', protect, memberOnly, handle('Could not load the form.', (req) => feedback.overview(req.params.id, req.user)));
// POST /api/events/:id/feedback { rating, useful, change }
router.post('/:id/feedback', protect, memberOnly, writeLimiter, handle('Could not send your feedback. Try again.', (req) => feedback.save(req.params.id, req.user, req.body || {})));
router.get('/admin/:id/feedback', protect, adminOnly, handle('Could not load the feedback.', (req) => feedback.summary(req.params.id)));

module.exports = router;
