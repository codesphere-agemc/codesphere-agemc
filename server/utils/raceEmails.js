// Half-year race emails: the admin's "Send race update" and the automatic
// winners email. Both go only to members whose race emails are on
// (User.raceEmailsOptOut is false), each with its own unsubscribe link.
const User = require('../models/User');
const SeasonResult = require('../models/SeasonResult');
const { notify } = require('./notify');
const { sendUpdateEmails } = require('./broadcast');
const { escapeHtml, renderEmail, siteUrl, preferencesUrl } = require('./emailTemplates');
const { REWARDS, seasonRange, nextSeasonId } = require('./seasons');
const { XP_PER_MERGED_PR } = require('./openSource');

const RACE_LINK = '/leaderboard#race';
const AUDIENCE = { role: 'user', email: { $nin: ['', null] }, raceEmailsOptOut: { $ne: true } };

const raceAudienceCount = () => User.countDocuments(AUDIENCE);

const formatDay = (date) => new Date(date).toLocaleDateString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});
// The season's end is exclusive (00:00 on the 1st), so its last day is a moment earlier.
const lastDay = (season) => formatDay(new Date(new Date(season.end).getTime() - 1));

const firstName = (name) => String(name || '').split(' ')[0] || 'Member';

function statusLine(season) {
  if (season.status === 'upcoming') {
    return `Starts ${formatDay(season.start)}${season.daysToStart ? ` (in ${season.daysToStart} day${season.daysToStart === 1 ? '' : 's'})` : ''}.`;
  }
  return `Live now: ends ${lastDay(season)}${season.daysLeft != null ? `, ${season.daysLeft} day${season.daysLeft === 1 ? '' : 's'} left` : ''}.`;
}

function topRows(top) {
  return top.slice(0, 3).map((row) => {
    const place = REWARDS.places.find((p) => p.rank === row.rank);
    return `<tr>
      <td style="padding:6px 0;color:#10243a;font-size:15px">${place ? place.emoji : `#${row.rank}`} <strong>${escapeHtml(firstName(row.name))}</strong></td>
      <td style="padding:6px 0;color:#2875a8;font-size:15px;font-weight:700;text-align:right">${Number(row.xp || 0).toLocaleString('en-IN')} XP</td>
    </tr>`;
  }).join('');
}

// The fixed part of every race announcement: dates, prizes, the GitHub rule
// and (when the race is live) the current top 3.
function raceCardHtml({ season, top = [] }) {
  const places = REWARDS.places.map((p) => `<td style="padding:10px 6px;text-align:center;background:#f3f7fb;border-radius:10px;font-size:13px;color:#10243a">
      <div style="font-size:22px">${p.emoji}</div><strong>${escapeHtml(p.title)}</strong></td>`).join('<td style="width:8px"></td>');
  const standings = season.status === 'live' && top.length
    ? `<p style="margin:18px 0 6px;color:#10243a;font-weight:700">Top of the race right now</p>
       <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${topRows(top)}</table>`
    : '';
  return `<div style="margin:0 0 6px;padding:16px 18px;border-radius:14px;border:1px solid #d9e6f2;background:#ffffff">
    <p style="margin:0;color:#f05a36;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase">Half-year race · ${escapeHtml(season.label)}</p>
    <p style="margin:6px 0 12px;color:#10243a;font-size:17px;font-weight:700">${escapeHtml(REWARDS.headline)}</p>
    <p style="margin:0 0 12px;color:#34465a;font-size:14px">${escapeHtml(statusLine(season))} ${escapeHtml(REWARDS.note)}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${places}</tr></table>
    <p style="margin:14px 0 0;padding:10px 12px;border-radius:10px;background:#10243a;color:#eaf6ff;font-size:14px">
      <strong>GitHub counts double:</strong> every merged pull request to the CodeSphere repo earns ${XP_PER_MERGED_PR} XP.</p>
    ${standings}
  </div>`;
}

const messageHtml = (message) => (message
  ? `<div style="margin:0 0 18px;color:#34465a;font-size:15px;line-height:1.65">${escapeHtml(message).replace(/\n/g, '<br>')}</div>`
  : '');

function draftAnnouncement(season) {
  if (season.status === 'upcoming') {
    return {
      subject: `The CodeSphere Half-Year Race starts ${formatDay(season.start)}: top 3 win prizes`,
      message: `The first CodeSphere Half-Year Race (${season.label}) starts on ${formatDay(season.start)}. The top 3 on the board win a certificate, a badge and exciting prizes, so grab your spot!\n\nEvery problem you solve earns XP, and merged GitHub pull requests count double.`,
    };
  }
  return {
    subject: `Half-Year Race ${season.label}: ${season.daysLeft} day${season.daysLeft === 1 ? '' : 's'} left to win a prize`,
    message: `The CodeSphere Half-Year Race (${season.label}) is on. The top 3 win a certificate, a badge and exciting prizes, so grab your spot!\n\nEvery problem you solve earns XP, and merged GitHub pull requests count double.`,
  };
}

const textOf = ({ message, season }) => `${message ? `${message}\n\n` : ''}${REWARDS.headline}. ${statusLine(season)} Merged GitHub PRs earn ${XP_PER_MERGED_PR} XP each.`;

// What one member would receive, for the admin's preview.
function previewEmail({ subject, message, season, top, name = 'Member' }) {
  const greeting = `<p style="margin:0 0 14px;color:#34465a">Hi ${escapeHtml(firstName(name))},</p>`;
  return renderEmail({
    preheader: textOf({ message, season }).slice(0, 160),
    title: subject,
    body: greeting + messageHtml(message) + raceCardHtml({ season, top }),
    ctaLabel: 'View the race',
    ctaUrl: `${siteUrl()}${RACE_LINK}`,
    footerNote: 'You are receiving this because half-year race emails are on in your CodeSphere email preferences.',
    unsubscribeUrl: `${siteUrl()}/profile`,
    preferencesUrl: preferencesUrl(),
  });
}

async function sendRaceAnnouncement({ subject, message, season, top = [], sendNotification = false }) {
  const users = await User.find(AUDIENCE).select('_id name email raceEmailsOptOut').lean();
  const emails = await sendUpdateEmails(users, {
    title: subject,
    body: textOf({ message, season }),
    htmlBody: messageHtml(message) + raceCardHtml({ season, top }),
    link: RACE_LINK,
    list: 'race',
    ctaLabel: 'View the race',
  });
  if (sendNotification && !emails.skipped && !emails.blocked) {
    // In-app: every member, whatever their email choice.
    const ids = (await User.find({ role: 'user' }).select('_id').lean()).map((u) => u._id);
    if (ids.length) {
      await notify(ids, {
        type: 'announcement', title: subject.slice(0, 200), body: (message || REWARDS.headline).slice(0, 400), link: RACE_LINK,
      });
    }
  }
  return emails;
}

function winnersHtml(result) {
  const rows = result.winners
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .map((w) => {
      const place = REWARDS.places.find((p) => p.rank === w.rank);
      return `<tr>
        <td style="padding:8px 0;color:#10243a;font-size:16px">${place ? place.emoji : `#${w.rank}`} <strong>${escapeHtml(w.name || 'A member')}</strong>${place ? ` <span style="color:#617287;font-size:13px">${escapeHtml(place.title)}</span>` : ''}</td>
        <td style="padding:8px 0;color:#2875a8;font-size:16px;font-weight:700;text-align:right">${Number(w.xp || 0).toLocaleString('en-IN')} XP</td>
      </tr>`;
    }).join('');
  return rows ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 16px">${rows}</table>` : '';
}

// Sent once per finished season. Claiming winnersEmailedAt first means a
// second request (or a second server) finds it taken and sends nothing.
async function sendWinnersEmail(seasonId) {
  const result = await SeasonResult.findOneAndUpdate(
    { season: seasonId, winnersEmailedAt: null },
    { $set: { winnersEmailedAt: new Date() } },
    { returnDocument: 'after' },
  ).lean();
  if (!result || !result.winners?.length) return { sent: 0, attempted: 0, skipped: true };

  const range = seasonRange(seasonId);
  const next = seasonRange(nextSeasonId(seasonId));
  const subject = `The Half-Year Race ${range.label} winners are here 🏆`;
  const body = `The ${range.label} race is over. Congratulations to our top 3! Each of them wins a certificate, a badge and exciting prizes.`;
  const users = await User.find(AUDIENCE).select('_id name email raceEmailsOptOut').lean();
  return sendUpdateEmails(users, {
    title: subject,
    body: `${body} The ${next.label} race has started: every member begins at 0 XP.`,
    htmlBody: `<p style="margin:0 0 12px;color:#34465a;font-size:15px">${escapeHtml(body)}</p>${winnersHtml(result)}
      <p style="margin:0;color:#34465a;font-size:15px">The <strong>${escapeHtml(next.label)}</strong> race has already started and everyone begins at 0 XP. Grab your spot!</p>`,
    link: RACE_LINK,
    list: 'race',
    ctaLabel: 'Join the new race',
  });
}

module.exports = {
  RACE_LINK,
  raceAudienceCount,
  draftAnnouncement,
  previewEmail,
  sendRaceAnnouncement,
  sendWinnersEmail,
};
