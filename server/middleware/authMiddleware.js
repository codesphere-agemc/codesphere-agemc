const { findAccountById } = require('../utils/accounts');
const { verifyToken, isOutdated } = require('../utils/tokens');
const User = require('../models/User');

const APP_SEEN_MS = 12 * 60 * 60 * 1000;

// Remember who uses the Android app (daily reminders go only to them). Not
// awaited: the request shouldn't wait for it.
function noteAppUse(decoded, user) {
  if (!decoded.app || user.role !== 'user' || Date.now() - (user.appSeenAt?.getTime() || 0) < APP_SEEN_MS) return;
  User.updateOne({ _id: user._id }, { $set: { appSeenAt: new Date() } }, { timestamps: false })
    .catch((error) => console.error('App use error:', error.message));
}

async function protect(req, res, next) {
  try {
    const authorization = req.headers.authorization || '';
    const [scheme, token] = authorization.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    const decoded = verifyToken(token);
    const user = await findAccountById(decoded.id);

    if (!user) {
      return res.status(401).json({ message: 'Account not found.' });
    }

    if (isOutdated(decoded, user)) throw new Error('Password changed since sign-in.');

    req.auth = decoded;
    req.user = user;
    noteAppUse(decoded, user);
    next();
  } catch {
    return res.status(401).json({
      message: 'Invalid or expired authentication token.',
    });
  }
}

// A real admin account, or a student given the Admin staff role (who can do
// everything an admin can, except give or remove the Admin role itself).
function isAdmin(user) {
  return user?.role === 'admin' || Boolean(user?.staffRoles?.includes('admin'));
}

function adminOnly(req, res, next) {
  if (!isAdmin(req.user)) {
    return res.status(403).json({
      message: 'Administrator access required.',
    });
  }

  next();
}

// Like protect, but lets guests through: sets req.user only if a valid
// token is sent.
async function optionalAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return next();

  try {
    const decoded = verifyToken(token);
    const user = await findAccountById(decoded.id);
    if (user && !isOutdated(decoded, user)) req.user = user;
  } catch {
    // Invalid or expired token: continue as a guest.
  }
  return next();
}

const STAFF_ROLES = ['moderator', 'news-editor', 'challenge-editor', 'hackathon-organizer', 'project-reviewer', 'aptitude-editor', 'admin'];

// True for admins (including staff admins), or for users holding the given staff role.
function hasStaffRole(user, role) {
  return isAdmin(user) || Boolean(user?.staffRoles?.includes(role));
}

// Route guard: admins, or users with the given staff role. Use after protect.
function requireStaff(role) {
  return function staffOnly(req, res, next) {
    if (!hasStaffRole(req.user, role)) {
      return res.status(403).json({ message: 'You don\'t have permission to do that.' });
    }
    return next();
  };
}

module.exports = { protect, adminOnly, optionalAuth, requireStaff, hasStaffRole, isAdmin, STAFF_ROLES };