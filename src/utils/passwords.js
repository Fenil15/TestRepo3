const bcrypt = require(bcryptjs);

const ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || 10, 10);

async function hashPassword(password) {
  const salt = await bcrypt.genSalt(ROUNDS);
  return bcrypt.hash(password, salt);
}

async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

module.exports = { hashPassword, verifyPassword };
