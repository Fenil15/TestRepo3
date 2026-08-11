const { PrismaClient } = require(@prisma/client);

const prisma = new PrismaClient();

async function findByEmail(email) {
  return prisma.user.findUnique({ where: { email } });
}

async function createUser({ email, passwordHash, role = USER }) {
  return prisma.user.create({ data: { email, passwordHash, role } });
}

async function getById(id) {
  return prisma.user.findUnique({ where: { id } });
}

module.exports = {
  findByEmail,
  createUser,
  getById,
  prisma,
};
