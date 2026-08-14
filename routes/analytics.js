const express = require('express');
const { load } = require('../lib/store');
const { requirePermission, ROLES } = require('../lib/auth');

const router = express.Router();
const DAY_MS = 86400000;

function parseDay(s, fallback) {
  if (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const t = new Date(s + 'T00:00:00Z').getTime();
    if (!Number.isNaN(t)) return t;
  }
  return fallback;
}

function dayKey(t) {
  return new Date(t).toISOString().slice(0, 10);
}

// Resolve the requested window: [from, to] as UTC day timestamps (inclusive),
// defaulting to the last 30 days, plus the equal-length window before it.
function resolveRange(query) {
  const today = parseDay(dayKey(Date.now()), 0);
  let to = Math.min(parseDay(query.to, today), today);
  let from = parseDay(query.from, to - 29 * DAY_MS);
  if (from > to) [from, to] = [to, from];
  const days = Math.round((to - from) / DAY_MS) + 1;
  return { from, to, days, prevFrom: from - days * DAY_MS, prevTo: from - DAY_MS };
}

function scopedUsers(db, query) {
  let users = db.users;
  if (query.role && ROLES[query.role]) users = users.filter((u) => u.role === query.role);
  return users;
}

function metricsFor(db, users, from, to) {
  const fromKey = dayKey(from);
  const toKey = dayKey(to);
  let newUsers = 0;
  let existingBefore = 0;
  let returning = 0;
  const activeIds = new Set();

  for (const u of users) {
    const created = u.createdAt.slice(0, 10);
    if (created >= fromKey && created <= toKey) newUsers++;
    const days = db.activity[u.id] || [];
    let activeInRange = false;
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i] < fromKey) break;
      if (days[i] <= toKey) { activeInRange = true; break; }
    }
    if (activeInRange) activeIds.add(u.id);
    if (created < fromKey) {
      existingBefore++;
      if (activeInRange) returning++;
    }
  }
  return {
    totalUsers: users.filter((u) => u.createdAt.slice(0, 10) <= toKey).length,
    newUsers,
    activeUsers: activeIds.size,
    retention: existingBefore ? returning / existingBefore : null,
    retainedUsers: returning,
    existingBefore,
  };
}

router.get('/analytics/summary', requirePermission('analytics.view'), (req, res) => {
  const db = load();
  const users = scopedUsers(db, req.query);
  const { from, to, days, prevFrom, prevTo } = resolveRange(req.query);
  const current = metricsFor(db, users, from, to);
  const previous = metricsFor(db, users, prevFrom, prevTo);

  const roleBreakdown = {};
  for (const key of Object.keys(ROLES)) roleBreakdown[key] = 0;
  const statusBreakdown = { active: 0, invited: 0, suspended: 0 };
  const toKey = dayKey(to);
  for (const u of users) {
    if (u.createdAt.slice(0, 10) > toKey) continue;
    if (roleBreakdown[u.role] !== undefined) roleBreakdown[u.role]++;
    if (statusBreakdown[u.status] !== undefined) statusBreakdown[u.status]++;
  }

  res.json({
    range: { from: dayKey(from), to: dayKey(to), days },
    previousRange: { from: dayKey(prevFrom), to: dayKey(prevTo) },
    current, previous, roleBreakdown, statusBreakdown,
  });
});

router.get('/analytics/timeseries', requirePermission('analytics.view'), (req, res) => {
  const db = load();
  const users = scopedUsers(db, req.query);
  const { from, to, days } = resolveRange(req.query);
  // Bucket width scales with the window so charts stay readable.
  const bucketDays = days <= 31 ? 1 : days <= 120 ? 7 : days <= 400 ? 14 : 30;

  const buckets = [];
  for (let start = from; start <= to; start += bucketDays * DAY_MS) {
    const end = Math.min(start + (bucketDays - 1) * DAY_MS, to);
    buckets.push({ from: dayKey(start), to: dayKey(end), newUsers: 0, active: new Set() });
  }
  const bucketIndex = (key) => {
    const t = new Date(key + 'T00:00:00Z').getTime();
    if (t < from || t > to) return -1;
    return Math.floor((t - from) / (bucketDays * DAY_MS));
  };

  const fromKey = dayKey(from);
  const toKey = dayKey(to);
  for (const u of users) {
    const created = u.createdAt.slice(0, 10);
    if (created >= fromKey && created <= toKey) {
      const bi = bucketIndex(created);
      if (bi >= 0 && buckets[bi]) buckets[bi].newUsers++;
    }
    const daysActive = db.activity[u.id] || [];
    for (let i = daysActive.length - 1; i >= 0; i--) {
      const d = daysActive[i];
      if (d < fromKey) break;
      if (d > toKey) continue;
      const bi = bucketIndex(d);
      if (bi >= 0 && buckets[bi]) buckets[bi].active.add(u.id);
    }
  }

  res.json({
    range: { from: fromKey, to: toKey, days },
    bucketDays,
    points: buckets.map((b) => ({
      from: b.from, to: b.to, newUsers: b.newUsers, activeUsers: b.active.size,
    })),
  });
});

module.exports = router;
