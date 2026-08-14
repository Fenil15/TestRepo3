const express = require('express');
const { load, save } = require('../lib/store');
const { verifyPassword } = require('../lib/password');
const {
  createSession, destroySession, readToken, requireAuth,
  loginRateLimit, sessionCookie, clearCookie, permissionsFor,
} = require('../lib/auth');

const router = express.Router();

function publicUser(u) {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role, status: u.status,
    createdAt: u.createdAt, lastActiveAt: u.lastActiveAt,
  };
}

router.post('/login', loginRateLimit, (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const db = load();
  const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'This account is not active' });
  }

  // Record today's activity so real logins show up in the analytics.
  const today = new Date().toISOString().slice(0, 10);
  const days = db.activity[user.id] || (db.activity[user.id] = []);
  if (days[days.length - 1] !== today) days.push(today);
  user.lastActiveAt = new Date().toISOString();

  const token = createSession(user.id);
  save();
  res.setHeader('Set-Cookie', sessionCookie(token, req));
  res.json({ user: publicUser(user), permissions: permissionsFor(user.role) });
});

router.post('/logout', (req, res) => {
  const token = readToken(req);
  if (token) destroySession(token);
  res.setHeader('Set-Cookie', clearCookie());
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user), permissions: permissionsFor(req.user.role) });
});

module.exports = router;
