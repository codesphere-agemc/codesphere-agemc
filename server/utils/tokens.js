// Sign-in tokens. The website's last a day, because students use it on shared
// college computers. The Android app's last 90 days and are renewed as the app
// is used (GET /api/auth/me), so members stay signed in on their own phone
// without their password being saved there. Changing the password ends them all.
const jwt = require('jsonwebtoken');

const WEB_DAYS = 1;
const APP_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

function createToken(user, { app = false } = {}) {
  return jwt.sign(
    { id: user._id.toString(), ...(app ? { app: true } : {}) },
    process.env.JWT_SECRET,
    { expiresIn: `${app ? APP_DAYS : WEB_DAYS}d` },
  );
}

const verifyToken = (token) => jwt.verify(token, process.env.JWT_SECRET);

// Signed in before the password was last changed? Token times are whole seconds.
function isOutdated(decoded, user) {
  if (!user.passwordChangedAt) return false;
  return decoded.iat < Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
}

// A fresh app token at most once a day; undefined when none is needed.
function renewedToken(decoded, user) {
  if (!decoded?.app || Date.now() - decoded.iat * 1000 < DAY_MS) return undefined;
  return createToken(user, { app: true });
}

module.exports = { createToken, verifyToken, isOutdated, renewedToken };
