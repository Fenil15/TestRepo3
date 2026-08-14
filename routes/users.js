const express = require('express');
const { load, save } = require('../lib/store');
const { hashPassword } = require('../lib/password');
const { requirePermission, ROLES } = require('../lib/auth');

const router = express.Router();

const ROLE_KEYS = Object.keys(ROLES);
const STATUSES = ['active', 'invited', 'suspended'];
const SORTABLE = ['name', 'email', 'role', 'status', 'createdAt', 'lastActiveAt'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(u) {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role, status: u.status,
    createdAt: u.createdAt, lastActiveAt: u.lastActiveAt,
  };
}

// ---- validation -----------------------------------------------------------

function validateUserInput(body, { partial = false, existing = null } = {}) {
  const errors = {};
  const out = {};
  const db = load();

  if (!partial || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) errors.name = 'Name is required';
    else if (name.length > 100) errors.name = 'Name must be 100 characters or fewer';
    else out.name = name;
  }
  if (!partial || body.email !== undefined) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!EMAIL_RE.test(email)) errors.email = 'A valid email is required';
    else if (db.users.some((u) => u.email.toLowerCase() === email && (!existing || u.id !== existing.id))) {
      errors.email = 'A user with this email already exists';
    } else out.email = email;
  }
  if (!partial || body.role !== undefined) {
    if (!ROLE_KEYS.includes(body.role)) errors.role = `Role must be one of: ${ROLE_KEYS.join(', ')}`;
    else out.role = body.role;
  }
  if (!partial || body.status !== undefined) {
    if (!STATUSES.includes(body.status)) errors.status = `Status must be one of: ${STATUSES.join(', ')}`;
    else out.status = body.status;
  }
  if (body.password !== undefined && body.password !== '') {
    if (typeof body.password !== 'string' || body.password.length < 8) {
      errors.password = 'Password must be at least 8 characters';
    } else out.password = body.password;
  }
  return { errors, out };
}

// Only admins may create/modify/delete admin accounts or grant the admin role.
function checkAdminBoundary(actor, target, requestedRole) {
  if (actor.role === 'admin') return null;
  if ((target && target.role === 'admin') || requestedRole === 'admin') {
    return 'Only admins can manage admin accounts';
  }
  return null;
}

function countOtherActiveAdmins(db, excludeId) {
  return db.users.filter((u) => u.id !== excludeId && u.role === 'admin' && u.status === 'active').length;
}

// ---- filtering shared by list + export ------------------------------------

function filterUsers(query) {
  const db = load();
  let items = db.users.slice();

  const search = (query.search || '').trim().toLowerCase();
  if (search) {
    items = items.filter((u) =>
      u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search));
  }
  if (query.role && ROLE_KEYS.includes(query.role)) {
    items = items.filter((u) => u.role === query.role);
  }
  if (query.status && STATUSES.includes(query.status)) {
    items = items.filter((u) => u.status === query.status);
  }
  if (query.createdFrom) {
    const from = new Date(query.createdFrom + 'T00:00:00Z').getTime();
    if (!Number.isNaN(from)) items = items.filter((u) => new Date(u.createdAt).getTime() >= from);
  }
  if (query.createdTo) {
    const to = new Date(query.createdTo + 'T23:59:59Z').getTime();
    if (!Number.isNaN(to)) items = items.filter((u) => new Date(u.createdAt).getTime() <= to);
  }

  const sort = SORTABLE.includes(query.sort) ? query.sort : 'createdAt';
  const dir = query.order === 'asc' ? 1 : query.order === 'desc' ? -1 : (sort === 'createdAt' ? -1 : 1);
  items.sort((a, b) => {
    const av = a[sort] || '';
    const bv = b[sort] || '';
    const cmp = typeof av === 'string' && typeof bv === 'string'
      ? av.localeCompare(bv, undefined, { sensitivity: 'base' })
      : (av < bv ? -1 : av > bv ? 1 : 0);
    return cmp * dir || a.id.localeCompare(b.id);
  });
  return { items, sort, order: dir === 1 ? 'asc' : 'desc' };
}

// ---- routes ---------------------------------------------------------------

router.get('/roles', requirePermission('users.view'), (req, res) => {
  res.json({
    roles: Object.entries(ROLES).map(([key, r]) => ({
      key, label: r.label, description: r.description, permissions: r.permissions,
    })),
    statuses: STATUSES,
  });
});

router.get('/users', requirePermission('users.view'), (req, res) => {
  const { items, sort, order } = filterUsers(req.query);
  const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 10, 1), 100);
  const totalPages = Math.max(Math.ceil(items.length / pageSize), 1);
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), totalPages);
  res.json({
    users: items.slice((page - 1) * pageSize, page * pageSize).map(publicUser),
    total: items.length, page, pageSize, totalPages, sort, order,
  });
});

// CSV cells that start with =, +, -, @ get a leading apostrophe so exported
// files can't smuggle formulas into spreadsheet apps.
function csvCell(value) {
  let s = String(value == null ? '' : value);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

router.get('/users/export', requirePermission('users.export'), (req, res) => {
  const { items } = filterUsers(req.query);
  const rows = items.map(publicUser);
  const stamp = new Date().toISOString().slice(0, 10);
  if (req.query.format === 'json') {
    res.setHeader('Content-Disposition', `attachment; filename="users-${stamp}.json"`);
    return res.json(rows);
  }
  const header = ['id', 'name', 'email', 'role', 'status', 'createdAt', 'lastActiveAt'];
  const csv = [header.join(',')]
    .concat(rows.map((r) => header.map((h) => csvCell(r[h])).join(',')))
    .join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="users-${stamp}.csv"`);
  res.send(csv);
});

router.post('/users/import', requirePermission('users.import'), (req, res) => {
  const { rows, mode } = req.body || {};
  if (!Array.isArray(rows)) return res.status(400).json({ error: 'Expected { rows: [...] }' });
  if (rows.length > 5000) return res.status(400).json({ error: 'Import is limited to 5000 rows' });
  const update = mode === 'update';
  const db = load();
  const report = { created: 0, updated: 0, skipped: 0, errors: [] };

  rows.forEach((row, i) => {
    const line = i + 1;
    const role = typeof row.role === 'string' && row.role.trim() ? row.role.trim().toLowerCase() : 'member';
    const status = typeof row.status === 'string' && row.status.trim() ? row.status.trim().toLowerCase() : 'invited';
    const body = { name: row.name, email: row.email, role, status };
    const existing = typeof body.email === 'string'
      ? db.users.find((u) => u.email.toLowerCase() === body.email.trim().toLowerCase())
      : null;

    const boundary = checkAdminBoundary(req.user, existing, body.role);
    if (boundary) { report.errors.push({ row: line, error: boundary }); return; }

    if (existing && !update) { report.skipped++; return; }

    const { errors, out } = validateUserInput(body, { partial: !!existing, existing });
    if (Object.keys(errors).length) {
      report.errors.push({ row: line, error: Object.values(errors).join('; ') });
      return;
    }
    if (existing) {
      Object.assign(existing, { name: out.name, role: out.role, status: out.status });
      report.updated++;
    } else {
      const id = String(db.users.reduce((m, u) => Math.max(m, Number(u.id) || 0), 0) + 1);
      db.users.push({
        id, name: out.name, email: out.email, role: out.role, status: out.status,
        createdAt: new Date().toISOString(), lastActiveAt: new Date().toISOString(),
        passwordHash: null, passwordSalt: null,
      });
      db.activity[id] = [];
      report.created++;
    }
  });

  if (report.created || report.updated) save();
  res.json(report);
});

router.post('/users', requirePermission('users.create'), (req, res) => {
  const boundary = checkAdminBoundary(req.user, null, (req.body || {}).role);
  if (boundary) return res.status(403).json({ error: boundary });
  const { errors, out } = validateUserInput(req.body || {});
  if (Object.keys(errors).length) return res.status(422).json({ errors });

  const db = load();
  const id = String(db.users.reduce((m, u) => Math.max(m, Number(u.id) || 0), 0) + 1);
  const creds = out.password ? hashPassword(out.password) : { hash: null, salt: null };
  const user = {
    id, name: out.name, email: out.email, role: out.role, status: out.status,
    createdAt: new Date().toISOString(), lastActiveAt: new Date().toISOString(),
    passwordHash: creds.hash, passwordSalt: creds.salt,
  };
  db.users.push(user);
  db.activity[id] = [];
  save();
  res.status(201).json({ user: publicUser(user) });
});

router.get('/users/:id', requirePermission('users.view'), (req, res) => {
  const user = load().users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: publicUser(user) });
});

router.patch('/users/:id', requirePermission('users.edit'), (req, res) => {
  const db = load();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const body = req.body || {};
  const boundary = checkAdminBoundary(req.user, user, body.role);
  if (boundary) return res.status(403).json({ error: boundary });

  const { errors, out } = validateUserInput(body, { partial: true, existing: user });
  if (Object.keys(errors).length) return res.status(422).json({ errors });

  // Never let the last active admin be demoted or deactivated.
  const losesAdmin = user.role === 'admin' &&
    ((out.role && out.role !== 'admin') || (out.status && out.status !== 'active'));
  if (losesAdmin && countOtherActiveAdmins(db, user.id) === 0) {
    return res.status(409).json({ error: 'Cannot demote or deactivate the last active admin' });
  }

  if (out.name !== undefined) user.name = out.name;
  if (out.email !== undefined) user.email = out.email;
  if (out.role !== undefined) user.role = out.role;
  if (out.status !== undefined) user.status = out.status;
  if (out.password) {
    const creds = hashPassword(out.password);
    user.passwordHash = creds.hash;
    user.passwordSalt = creds.salt;
  }
  save();
  res.json({ user: publicUser(user) });
});

router.delete('/users/:id', requirePermission('users.delete'), (req, res) => {
  const db = load();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.id === req.user.id) return res.status(409).json({ error: 'You cannot delete your own account' });
  if (user.role === 'admin' && countOtherActiveAdmins(db, user.id) === 0) {
    return res.status(409).json({ error: 'Cannot delete the last active admin' });
  }
  db.users = db.users.filter((u) => u.id !== user.id);
  delete db.activity[user.id];
  db.sessions = db.sessions.filter((s) => s.userId !== user.id);
  save();
  res.json({ ok: true });
});

module.exports = router;
