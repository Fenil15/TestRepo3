// Sessions + role-based access control.
// Session tokens are random 256-bit values handed to the browser in an
// httpOnly cookie; only their SHA-256 digest is persisted server-side.
const crypto = require('crypto');
const { load, save } = require('./store');

const SESSION_TTL_MS = 7 * 24 * 3600000;
const COOKIE_NAME = 'session';

const PERMISSIONS = [
  'users.view', 'users.create', 'users.edit', 'users.delete',
  'users.import', 'users.export', 'analytics.view',
];

const ROLES = {
  admin: {
    label: 'Admin',
    description: 'Full access, including deleting users and managing admins.',
    permissions: [...PERMISSIONS],
  },
  manager: {
    label: 'Manager',
    description: 'Manages users (except admins) and views analytics.',
    permissions: ['users.view', 'users.create', 'users.edit', 'users.import', 'users.export', 'analytics.view'],
  },
  analyst: {
    label: 'Analyst',
    description: 'Read-only access to users and analytics; can export.',
    permissions: ['users.view', 'users.export', 'analytics.view'],
  },
  member: {
    label: 'Member',
    description: 'Regular account with no access to the admin area.',
    permissions: [],
  },
};

function permissionsFor(role) {
  return (ROLES[role] || { permissions: [] }).permissions;
}

function hasPermission(user, permission) {
  return permissionsFor(user.role).includes(permission);
}

function tokenDigest(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createSession(userId) {
  const db = load();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.sessions.push({
    tokenHash: tokenDigest(token),
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: now + SESSION_TTL_MS,
  });
  save();
  return token;
}

function destroySession(token) {
  const db = load();
  const digest = tokenDigest(token);
  db.sessions = db.sessions.filter((s) => s.tokenHash !== digest);
  save();
}

function readToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookies = req.headers.cookie;
  if (!cookies) return null;
  for (const part of cookies.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === COOKIE_NAME) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return null;
}

function authenticate(req) {
  const token = readToken(req);
  if (!token) return null;
  const db = load();
  const digest = tokenDigest(token);
  const session = db.sessions.find((s) => s.tokenHash === digest && s.expiresAt > Date.now());
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'active') return null;
  return user;
}

function requireAuth(req, res, next) {
  const user = authenticate(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  req.user = user;
  next();
}

function requirePermission(permission) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (!hasPermission(req.user, permission)) {
        return res.status(403).json({ error: `Missing permission: ${permission}` });
      }
      next();
    });
  };
}

// Simple per-IP throttle for login attempts: 10 tries per 15 minutes.
const attempts = new Map();
function loginRateLimit(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  let entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    entry = { count: 0, resetAt: now + 15 * 60000 };
    attempts.set(key, entry);
  }
  if (entry.count >= 10) {
    return res.status(429).json({ error: 'Too many login attempts. Try again later.' });
  }
  entry.count++;
  next();
}

function sessionCookie(token, req) {
  const secure = req.secure ? '; Secure' : '';
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secure}`;
}

function clearCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

module.exports = {
  ROLES, PERMISSIONS, permissionsFor, hasPermission,
  createSession, destroySession, readToken, authenticate,
  requireAuth, requirePermission, loginRateLimit,
  sessionCookie, clearCookie,
};
