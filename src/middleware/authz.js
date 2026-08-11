function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: Unauthorized });
}

function requireAdmin(req, res, next) {
  const role = req.session?.user?.role;
  if (role === ADMIN) return next();
  return res.status(403).json({ error: Forbidden });
}

module.exports = { requireAuth, requireAdmin };
