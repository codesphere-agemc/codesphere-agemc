const User = require('../models/User');
const { notify } = require('./notify');
const { isEmailConfigured, unsubscribeToken } = require('./newsletter');
const { sendEmail: sendThroughBrevo, sendBulk } = require('./mailer');
const {
  escapeHtml,
  renderEmail,
  siteUrl,
  apiUrl,
  preferencesUrl,
} = require('./emailTemplates');

const BATCH_SIZE = 500;

// A real address people can reply to (BREVO_REPLY_TO, else the sender).
const replyTo = () => ({
  email: process.env.BREVO_REPLY_TO || process.env.BREVO_SENDER_EMAIL,
  name: process.env.BREVO_SENDER_NAME || 'CodeSphere',
});

// Email lists members can leave on their own: the opt-out field on User, the
// unsubscribe link's list and the footer line.
const LISTS = {
  updates: {
    optOut: 'updateEmailsOptOut',
    kind: 'announcements',
    footerNote: 'You are receiving this because you opted in to community update emails.',
  },
  race: {
    optOut: 'raceEmailsOptOut',
    kind: 'announcements', // counted with the other update emails
    footerNote: 'You are receiving this because half-year race emails are on in your CodeSphere email preferences.',
  },
};

async function sendUpdateEmails(users, {
  title, body, link, htmlBody = '', imageUrl = '', emailExcludeUserIds = [], list = 'updates', ctaLabel = '',
}) {
  if (!isEmailConfigured()) {
    console.warn('Update email delivery skipped: Brevo is not configured.');
    return { sent: 0, attempted: 0, skipped: true };
  }

  const settings = LISTS[list] || LISTS.updates;
  const excluded = new Set(emailExcludeUserIds.map(String));
  const recipients = users.filter((user) => !user[settings.optOut] && user.email && !excluded.has(String(user._id)));
  if (!recipients.length) return { sent: 0, attempted: 0, skipped: false };

  // Stopped when it would use the emails kept for sign-up codes (see mailer.js).
  return sendBulk({ kind: settings.kind, subject: title, recipients: recipients.length }, () => sendBatches(recipients, {
    title, body, link, htmlBody, imageUrl, list: LISTS[list] ? list : 'updates', settings, ctaLabel,
  }));
}

async function sendBatches(recipients, {
  title, body, link, htmlBody, imageUrl, list = 'updates', settings = LISTS.updates, ctaLabel = '',
}) {
  let sent = 0;
  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE);
    const versions = batch.map((user) => {
      const unsubscribe = `${apiUrl()}/newsletter/unsubscribe?u=${user._id}&t=${unsubscribeToken(user._id)}&list=${list}`;
      // A personal greeting reads like a message, not a newsletter (helps Gmail
      // keep it in the main inbox rather than Promotions).
      const firstName = (user.name || '').split(' ')[0] || 'there';
      const greeting = `<p style="margin:0 0 14px;color:#34465a">Hi ${escapeHtml(firstName)},</p>`;
      const content = greeting + (htmlBody || `<p style="color:#34465a">${escapeHtml(body)}</p>`);
      const htmlContent = renderEmail({
        preheader: body ? body.slice(0, 160) : title,
        title,
        imageUrl,
        body: content,
        ctaLabel: link ? (ctaLabel || 'Open on CodeSphere') : '',
        ctaUrl: link ? `${siteUrl()}${link}` : '',
        footerNote: settings.footerNote,
        unsubscribeUrl: unsubscribe,
        preferencesUrl: preferencesUrl(),
      });
      const textContent = `Hi ${firstName},\n\n${title}\n\n${body}\n\n${link ? `View update: ${siteUrl()}${link}\n` : ''}Unsubscribe: ${unsubscribe}`;
      return {
        to: [{ email: user.email, name: user.name }],
        htmlContent,
        textContent,
      };
    });

    try {
      await sendThroughBrevo({
        sender: {
          name: process.env.BREVO_SENDER_NAME || 'CodeSphere',
          email: process.env.BREVO_SENDER_EMAIL,
        },
        subject: title.slice(0, 150),
        replyTo: replyTo(),
        htmlContent: versions[0].htmlContent,
        messageVersions: versions,
      }, { kind: settings.kind, recipients: batch.length });
      sent += batch.length;
    } catch {
      // Already logged; carry on with the next batch.
    }
  }

  return { sent, attempted: recipients.length, skipped: false };
}

async function broadcastUpdate({
  title,
  body = '',
  link,
  htmlBody = '',
  imageUrl = '', // banner shown at the top of the email
  emailExcludeUserIds = [],
  notificationExcludeUserIds = [],
  recipientUserIds = null,
  notificationType = 'announcement',
  sendNotification = true,
  sendEmail = true,
  type = '', // 'event' or other category
}) {
  try {
    const isEvent = type === 'event' || notificationType === 'event' || String(link || '').startsWith('/events');
    const isAnnouncement = type === 'announcement' || (notificationType === 'announcement' && String(link || '').startsWith('/updates/'));
    const shouldSendEmail = Boolean(sendEmail) && (isEvent || isAnnouncement);

    const query = { role: 'user' };
    if (Array.isArray(recipientUserIds)) query._id = { $in: recipientUserIds };
    const users = await User.find(query)
      .select('_id name email updateEmailsOptOut')
      .lean();
    const excludedNotifications = new Set(notificationExcludeUserIds.map(String));
    const ids = users
      .filter((user) => !excludedNotifications.has(String(user._id)))
      .map((user) => user._id);

    const [, emailResult] = await Promise.all([
      sendNotification && ids.length ? notify(ids, {
        type: notificationType,
        title: title.slice(0, 200),
        body: body.slice(0, 400),
        link,
      }) : Promise.resolve(),
      shouldSendEmail
        ? sendUpdateEmails(users, { title, body, link, htmlBody, imageUrl, emailExcludeUserIds })
        : Promise.resolve({ sent: 0, attempted: 0, skipped: true, disabled: true }),
    ]);
    return { targeted: users.length, emails: emailResult };
  } catch (error) {
    console.error('Broadcast update error:', error.message);
    return { targeted: 0, notifications: { created: 0 }, emails: { sent: 0, attempted: 0, skipped: true } };
  }
}

function getBroadcastOptions(body = {}) {
  const enabled = (value) => value === undefined || value === true || value === 'true';
  return {
    sendNotification: enabled(body.sendNotification),
    sendEmail: enabled(body.sendEmail),
  };
}

module.exports = { broadcastUpdate, getBroadcastOptions, sendUpdateEmails };
