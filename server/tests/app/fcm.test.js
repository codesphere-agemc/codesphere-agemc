// FCM client: the signed service-account JWT and the HTTP v1 message, with the
// network faked. Usage (from server/): node tests/app/fcm.test.js
const crypto = require('crypto');
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

(async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sa = { project_id: 'codesphere-test', client_email: 'push@codesphere-test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  process.env.FIREBASE_SERVICE_ACCOUNT = Buffer.from(JSON.stringify(sa)).toString('base64');

  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.includes('oauth2')) return { ok: true, json: async () => ({ access_token: 'ya29.test', expires_in: 3600 }) };
    if (options.body.includes('dead-token')) return { ok: false, status: 404, text: async () => '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}' };
    return { ok: true, json: async () => ({ name: 'projects/x/messages/1' }) };
  };

  const { isPushConfigured, sendToToken } = require(path.join(SERVER, 'utils/fcm'));
  check('base64 service account is read', isPushConfigured());
  const first = await sendToToken('good-token', { title: 'Hi', body: 'There', link: '/app', type: 'app-update' });
  const second = await sendToToken('good-token', { title: 'Again' });
  check('messages report sent', first === 'sent' && second === 'sent');

  const auth = calls.filter((c) => c.url.includes('oauth2'));
  check('the OAuth token is reused', auth.length === 1, auth.length);
  const assertion = new URLSearchParams(auth[0].options.body).get('assertion');
  const [h, c, sig] = assertion.split('.');
  const verified = crypto.createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(sig.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
  const claims = JSON.parse(Buffer.from(c.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
  check('JWT is signed with the service-account key', verified);
  check('JWT asks for the messaging scope', claims.iss === sa.client_email && claims.scope === 'https://www.googleapis.com/auth/firebase.messaging' && claims.exp - claims.iat === 3600);

  const send = calls.find((c) => c.url.includes('fcm.googleapis.com'));
  const body = JSON.parse(send.options.body);
  check('message goes to the project with the bearer token', send.url === 'https://fcm.googleapis.com/v1/projects/codesphere-test/messages:send' && send.options.headers.Authorization === 'Bearer ya29.test');
  check('message carries the link and channel', body.message.token === 'good-token' && body.message.data.link === '/app' && body.message.android.notification.channel_id === 'updates');
  check('an unregistered token is reported dead', (await sendToToken('dead-token', { title: 'x' })) === 'invalid');

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
