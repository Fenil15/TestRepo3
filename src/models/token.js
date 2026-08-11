const crypto = require("crypto");
const cp = require("child_process");

function dbPath() {
  const url = process.env.DATABASE_URL || "file:dev.db";
  return url.startsWith("file:") ? url.slice(5) : url;
}

function generateToken(bytes) {
  const n = typeof bytes === "number" ? bytes : 32;
  return crypto.randomBytes(n).toString("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

function run(sql) {
  cp.execFileSync("sqlite3", [dbPath(), sql]);
}

function queryOne(sql) {
  const out = cp.execFileSync("sqlite3", [dbPath(), "-header", "-csv", sql], { encoding: "utf8" }).trim();
  const parts = out.split(/\r?\n/);
  if (parts.length < 2) return null;
  const header = parts[0].split(",");
  const row = parts[1].split(",");
  const obj = {};
  header.forEach((k, i) => (obj[k] = row[i]));
  return obj;
}

async function createResetTokenForUser(userId, ttlSeconds) {
  const ttl = typeof ttlSeconds === "number" ? ttlSeconds : 3600;
  const token = generateToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
  const sql = "INSERT INTO \"LoginToken\" (userId, tokenHash, type, expiresAt) VALUES (" +
    Number(userId) + ",  + tokenHash + , RESET,  + expiresAt + )";
  run(sql);
  return { token, expiresAt: new Date(expiresAt) };
}

async function verifyAndConsumeResetToken(rawToken) {
  const tokenHash = hashToken(rawToken);
  const row = queryOne("SELECT userId, type, usedAt, expiresAt FROM \"LoginToken\" WHERE tokenHash= + tokenHash +  LIMIT 1");
  if (!row) return { ok: false, error: "invalid" };
  if (row.type !== "RESET") return { ok: false, error: "invalid" };
  if (row.usedAt) return { ok: false, error: "used" };
  if (new Date(row.expiresAt) <= new Date()) return { ok: false, error: "expired" };

  const nowIso = new Date().toISOString();
  run("UPDATE \"LoginToken\" SET usedAt= + nowIso +  WHERE tokenHash= + tokenHash + ");
  run("UPDATE \"LoginToken\" SET usedAt= + nowIso +  WHERE userId=" + Number(row.userId) + " AND type=RESET AND usedAt IS NULL AND tokenHash!= + tokenHash + ");
  return { ok: true, userId: Number(row.userId) };
}

async function revokeAllForUser(userId) {
  const nowIso = new Date().toISOString();
  run("UPDATE \"LoginToken\" SET usedAt= + nowIso +  WHERE userId=" + Number(userId) + " AND usedAt IS NULL");
}

module.exports = {
  generateToken,
  hashToken,
  createResetTokenForUser,
  verifyAndConsumeResetToken,
  revokeAllForUser,
};
