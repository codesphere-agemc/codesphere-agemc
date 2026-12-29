// Firebase Cloud Messaging (HTTP v1) without the firebase-admin package: a
// service-account JWT is exchanged for an OAuth token (cached ~55 min), then
// each message is one HTTPS request. Configure with FIREBASE_SERVICE_ACCOUNT:
// the service-account JSON, as-is or base64-encoded. Unset = push is off.
const crypto = require('crypto');

let account;
let accessToken = null;
let transport = null; // tests replace the network calls

function serviceAccount() {
  if (account !== undefined) return account;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  account = null;
  if (!raw) return account;
  try {
    const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const parsed = JSON.parse(text);
    if (parsed.project_id && parsed.client_email && parsed.private_key) account = parsed;
    else console.error('FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key.');
  } catch (error) {
    console.error('FIREBASE_SERVICE_ACCOUNT is not valid JSON:', error.message);
  }
  return account;
}

const isPushConfigured = () => Boolean(transport || serviceAccount());

const b64url = (input) => Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

async function getAccessToken() {
  if (accessToken && accessToken.expiresAt - Date.now() > 5 * 60 * 1000) return accessToken.value;
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const signature = crypto.createSign('RSA-SHA256').update(`${header}.${claims}`).sign(sa.private_key);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${b64url(signature)}`,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`FCM auth ${response.status} ${(await response.text()).slice(0, 200)}`);
  const data = await response.json();
  accessToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 };
  return accessToken.value;
}

/**
 * Send one notification. Resolves 'sent', 'invalid' (the token is dead and
 * should be deleted) or 'failed' (try again another time). Never throws.
 */
async function sendToToken(token, { title, body = '', link = '', type = '' }) {
  const message = {
    token,
    notification: { title: String(title).slice(0, 200), body: String(body).slice(0, 400) },
    data: { link: String(link || ''), type: String(type || '') },
    android: { priority: 'HIGH', notification: { channel_id: 'updates' } },
  };
  try {
    if (transport) return await transport(message);
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${serviceAccount().project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await getAccessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) return 'sent';
    const text = await response.text();
    if (response.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(text)
      || (response.status === 400 && /registration token|INVALID_ARGUMENT/i.test(text))) return 'invalid';
    console.error('FCM send failed:', response.status, text.slice(0, 200));
    return 'failed';
  } catch (error) {
    console.error('FCM send error:', error.message);
    return 'failed';
  }
}

function setFcmTransportForTests(fn) {
  transport = fn;
}

module.exports = { isPushConfigured, sendToToken, setFcmTransportForTests };
