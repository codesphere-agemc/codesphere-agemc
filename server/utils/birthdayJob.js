// Runs every 10 minutes: starts today's birthdays just after midnight with a
// notification, sends the birthday email from 7 AM, and counts the XP of
// finished ones for good (utils/birthday.js).
//
// BIRTHDAYS=off disables it, =on also allows it outside the live server (a local
// copy uses the real members, so it never runs by default).
const Birthday = require('../models/Birthday');
const User = require('../models/User');
const { dateInIndia } = require('./progress');
const { notify } = require('./notify');
const { birthDaysOn, birthdayToday, settle } = require('./birthday');

const CHECK_MS = 10 * 60 * 1000;
const EMAIL_HOURS = [7, 21]; // first and last hour, India time
const EMAIL_TRIES = 3;

const enabled = () => {
  if (process.env.BIRTHDAYS === 'off') return false;
  if (process.env.BIRTHDAYS === 'on') return true;
  return Boolean(process.env.RENDER) || process.env.NODE_ENV === 'production';
};

/** Today's birthdays as [{ user, birthday }], started if they haven't been. */
async function startToday(today) {
  const users = await User.find({ role: 'user', dateOfBirth: { $regex: `-(${birthDaysOn(today).join('|')})$` } })
    .select('name email role dateOfBirth birthdayEmailsOptOut').lean();
  const rows = [];
  for (const user of users) {
    const birthday = await birthdayToday(user, today);
    if (birthday) rows.push({ user, birthday });
  }
  return rows;
}

const hourInIndia = (date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(date)) % 24;
const firstNameOf = (user) => (user.name || '').trim().split(/\s+/)[0] || 'friend';

// Marks something as done before doing it, so two servers never do it twice.
const claim = async (birthday, field, extra = {}) => (await Birthday.updateOne({ _id: birthday._id, [field]: null }, { $set: { [field]: new Date() }, ...extra })).modifiedCount > 0;

async function tell({ user, birthday }) {
  if (birthday.notifiedAt || !(await claim(birthday, 'notifiedAt'))) return false;
  await notify(user._id, {
    type: 'birthday',
    title: `Happy birthday, ${firstNameOf(user)}!`,
    body: 'Everything you do on CodeSphere earns triple XP until midnight. There’s a gift box waiting for you too.',
    link: '/user/overview',
  });
  return true;
}

// What they've done so far, in one sentence. '' for someone who has just joined.
async function storySoFar(user) {
  const { stats } = await require('./badges').syncBadges(user._id);
  const parts = [
    [stats.bugsFixed, 'bug fixed', 'bugs fixed'],
    [stats.aptitudeSolved, 'aptitude question solved', 'aptitude questions solved'],
    [stats.challengesSolved + stats.reverseSolved, 'coding challenge solved', 'coding challenges solved'],
    [stats.eventsAttended, 'event attended', 'events attended'],
  ].filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  if (!parts.length) return '';
  return `Look how far you’ve come with us: ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}. We’re glad you’re here.`;
}

async function birthdayEmail(user) {
  const { apiUrl, escapeHtml, preferencesUrl, renderEmail, siteUrl } = require('./emailTemplates');
  const { unsubscribeToken } = require('./newsletter');
  const firstName = firstNameOf(user);
  const unsubscribe = `${apiUrl()}/newsletter/unsubscribe?u=${user._id}&t=${unsubscribeToken(user._id)}&list=birthday`;
  const url = `${siteUrl()}/user/overview`;
  const story = await storySoFar(user).catch(() => '');
  const intro = 'Everyone at CodeSphere wishes you a wonderful day and a great year ahead.';
  const gifts = [
    ['Triple XP until midnight', 'In every section, from the daily bug to projects.'],
    ['A gift box', 'Open it on your dashboard for surprise XP. It’s there today only.'],
    ['A birthday badge and card', 'Keep the badge on your profile and share the card with your friends.'],
  ];
  return {
    subject: `Happy birthday, ${firstName}! Your gifts are ready`,
    htmlContent: renderEmail({
      preheader: 'Triple XP until midnight, and a gift box to open.',
      title: `Happy birthday, ${firstName}!`,
      intro,
      body: `${story ? `<p style="margin:0 0 18px;font-size:15px">${escapeHtml(story)}</p>` : ''}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${gifts.map(([title, text], i) => `
          <tr><td style="padding:14px 0;${i ? 'border-top:1px solid #e6edf4' : ''}">
            <div style="color:#12293f;font-size:16px;font-weight:800">${escapeHtml(title)}</div>
            <div style="margin-top:3px;color:#52677a;font-size:14px;line-height:1.6">${escapeHtml(text)}</div>
          </td></tr>`).join('')}</table>`,
      ctaLabel: 'Open my gifts',
      ctaUrl: url,
      footerNote: 'We send this once a year, on your birthday.',
      unsubscribeUrl: unsubscribe,
      preferencesUrl: preferencesUrl(),
    }),
    textContent: [`Happy birthday, ${firstName}!`, intro, story, ...gifts.map(([title, text]) => `${title}: ${text}`), `Open my gifts: ${url}`, `Stop birthday emails: ${unsubscribe}`].filter(Boolean).join('\n\n'),
  };
}

async function sendEmails(rows) {
  const { isEmailConfigured } = require('./newsletter');
  const waiting = rows.filter(({ user, birthday }) => user.email && !user.birthdayEmailsOptOut && !birthday.emailedAt && birthday.emailTries < EMAIL_TRIES);
  if (!waiting.length || !isEmailConfigured()) return 0;
  const { emailQuota, sendEmail } = require('./mailer');
  const { bulkLeft } = await emailQuota({ fresh: true });
  let sent = 0;
  for (const { user, birthday } of waiting.slice(0, Math.max(0, bulkLeft))) {
    if (!(await claim(birthday, 'emailedAt', { $inc: { emailTries: 1 } }))) continue;
    try {
      await sendEmail({
        sender: { name: process.env.BREVO_SENDER_NAME || 'CodeSphere', email: process.env.BREVO_SENDER_EMAIL },
        to: [{ email: user.email, name: user.name }],
        ...(await birthdayEmail(user)),
      }, { kind: 'reminders' });
      sent += 1;
    } catch {
      await Birthday.updateOne({ _id: birthday._id }, { $set: { emailedAt: null } }); // again in 10 minutes, three times at most
    }
  }
  return sent;
}

async function tick(now = new Date()) {
  if (!enabled()) return null;
  const today = dateInIndia(now);
  const rows = await startToday(today);
  let told = 0;
  for (const row of rows) told += Number(await tell(row));
  const hour = hourInIndia(now);
  const emailed = hour >= EMAIL_HOURS[0] && hour <= EMAIL_HOURS[1] ? await sendEmails(rows) : 0;
  if (told || emailed) console.log(`Birthdays: ${rows.length} today, ${told} told, ${emailed} emailed.`);
  await settle(today);
  return { birthdays: rows.length, told, emailed };
}

function startBirthdays() {
  if (!enabled()) return;
  const run = () => tick().catch((error) => console.error('Birthday error:', error.message));
  setTimeout(run, 30 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

module.exports = { startBirthdays, startToday, birthdayEmail, tick, enabled };
