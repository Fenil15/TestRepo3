// Minimal in-memory mailer for tests and local dev
const outbox = [];

async function sendResetEmail(to, resetUrl) {
  outbox.push({ to, resetUrl, at: new Date() });
  return { ok: true };
}

function last() {
  return outbox[outbox.length - 1] || null;
}

function clear() {
  outbox.length = 0;
}

module.exports = { sendResetEmail, outbox, last, clear };

