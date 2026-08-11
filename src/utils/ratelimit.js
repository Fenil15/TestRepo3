// Simple in-memory rate limiter (per-IP) for auth endpoints
// windowMs and max can be tuned via envs
const windowMs = parseInt(process.env.AUTH_RATE_WINDOW_MS || String(15 * 60 * 1000), 10);
const max = parseInt(process.env.AUTH_RATE_MAX || 10, 10);

const buckets = new Map();

function cleanup() {
  const now = Date.now();
  for (const [ip, info] of buckets) {
    if (now - info.start > windowMs) buckets.delete(ip);
  }
}

setInterval(cleanup, Math.min(windowMs, 60_000)).unref?.();

function limitAuth(req, res, next) {
  const ip = req.ip || req.connection?.remoteAddress || unknown;
  const now = Date.now();
  let info = buckets.get(ip);
  if (!info || now - info.start > windowMs) {
    info = { start: now, count: 0 };
    buckets.set(ip, info);
  }
  info.count += 1;
  if (info.count > max) {
    return res.status(429).json({ error: Too
