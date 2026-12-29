// The one place that sends email (through Brevo). It counts what was sent,
// knows how many emails are left today, and keeps a reserve so announcements
// can never use up the emails needed for sign-up codes and password resets.
//
// Env: EMAIL_RESERVE (default 50), BREVO_DAILY_LIMIT (default 300, free plan).

const { DailyStat, EmailEvent } = require('../models/Insight');
const { dateInIndia } = require('./progress');

const QUOTA_CACHE_MS = 60 * 1000;
const sendUrl = () => process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email';
const accountUrl = () => sendUrl().replace(/\/smtp\/email\/?$/, '/account');
const whole = (value, fallback) => (Number.isInteger(Number(value)) && Number(value) >= 0 && value !== '' && value !== undefined ? Number(value) : fallback);
const dailyLimit = () => whole(process.env.BREVO_DAILY_LIMIT, 300);
const reserve = () => whole(process.env.EMAIL_RESERVE, 50);
const withoutAddresses = (text) => String(text || '').replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, '(address)').slice(0, 200);

// ---------- counting (never stops an email from being sent) ----------

async function count(kind, outcome, n) {
  const write = () => DailyStat.updateOne({ _id: dateInIndia() }, { $inc: { [`emails.${kind}.${outcome}`]: n } }, { upsert: true });
  try {
    await write().catch((error) => (error.code === 11000 ? write() : Promise.reject(error)));
  } catch (error) {
    console.error('Email count error:', error.message);
  }
}

const logEvent = (event) => EmailEvent.create({ ...event, subject: withoutAddresses(event.subject), reason: withoutAddresses(event.reason) })
  .catch((error) => console.error('Email log error:', error.message));

async function sentToday() {
  const stat = await DailyStat.findById(dateInIndia()).select('emails').lean();
  return Object.values(stat?.emails || {}).reduce((n, k) => n + (k.sent || 0), 0);
}

// ---------- how many are left ----------

let cache = null; // { at, left, free }

async function fetchCredits() {
  const response = await fetch(accountUrl(), {
    headers: { 'api-key': process.env.BREVO_API_KEY, accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Brevo account ${response.status}`);
  const plans = ((await response.json()).plan || []).filter((p) => p.type !== 'sms' && Number.isFinite(p.credits));
  if (!plans.length) throw new Error('Brevo did not report any credits');
  const best = plans.reduce((a, b) => (b.credits > a.credits ? b : a));
  return { at: Date.now(), left: best.credits, free: best.type === 'free' };
}

/**
 * { left, limit, reserve, bulkLeft, source }. source is "brevo" when Brevo
 * reported it, or "estimate" (daily limit minus what we sent) when it didn't.
 * limit is null on paid plans, where credits aren't a daily allowance.
 */
async function emailQuota({ fresh = false } = {}) {
  let quota;
  if (!fresh && cache && Date.now() - cache.at < QUOTA_CACHE_MS) {
    quota = { left: cache.left, limit: cache.free ? dailyLimit() : null, source: 'brevo' };
  } else {
    try {
      cache = await fetchCredits();
      quota = { left: cache.left, limit: cache.free ? dailyLimit() : null, source: 'brevo' };
    } catch (error) {
      console.error('Email quota check failed:', error.message);
      cache = null;
      quota = { left: Math.max(0, dailyLimit() - await sentToday()), limit: dailyLimit(), source: 'estimate' };
    }
  }
  return { ...quota, reserve: reserve(), bulkLeft: Math.max(0, quota.left - reserve()) };
}

// ---------- sending ----------

/**
 * Send one Brevo request. kind: 'codes' | 'announcements' | 'reminders' | 'contact'.
 * recipients: how many people it reaches. Throws if Brevo refuses it.
 */
async function sendEmail(payload, { kind, recipients = 1 }) {
  let reason = '';
  try {
    const response = await fetch(sendUrl(), {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) reason = `${response.status} ${(await response.text()).slice(0, 300)}`;
  } catch (error) {
    reason = error.message;
  }
  if (reason) {
    console.error(`Email failed (${kind}):`, reason);
    // Not awaited: the caller shouldn't wait for our record keeping.
    count(kind, 'failed', recipients);
    logEvent({ kind, status: 'failed', subject: payload.subject, count: recipients, reason });
    throw new Error('Unable to send email.');
  }
  if (cache) cache.left = Math.max(0, cache.left - recipients);
  count(kind, 'sent', recipients);
}

// One bulk send at a time, so two can't both claim the same remaining emails.
let queue = Promise.resolve();

/**
 * Run a bulk send only if everyone can be emailed without touching the reserve.
 * send() must return { sent, attempted }. When stopped, returns
 * { sent: 0, attempted, blocked: true, message } and nothing is sent.
 */
function sendBulk({ kind, subject, recipients }, send) {
  const run = async () => {
    const quota = await emailQuota({ fresh: true });
    if (recipients > quota.bulkLeft) {
      const message = `Email not sent: it needs ${recipients} emails, but only ${quota.bulkLeft} can be used right now. ${quota.left} are left today and ${quota.reserve} of them are kept for sign-up codes and password resets.`;
      await Promise.all([
        count(kind, 'stopped', recipients),
        logEvent({ kind, status: 'stopped', subject, count: recipients, reason: `Only ${quota.bulkLeft} available after the reserve of ${quota.reserve}` }),
      ]);
      return { sent: 0, attempted: recipients, skipped: false, blocked: true, message };
    }
    const result = await send();
    if (result.sent) await logEvent({ kind, status: 'sent', subject, count: result.sent });
    return result;
  };
  const result = queue.then(run);
  queue = result.catch(() => {});
  return result;
}

module.exports = { sendEmail, sendBulk, emailQuota };
