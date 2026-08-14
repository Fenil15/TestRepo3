// Deterministic demo data: ~280 users signed up over the past 12 months with a
// growth trend, plus per-user daily activity history that drives the analytics
// dashboard (active users, retention). Fixed PRNG seed => same data every boot.
const crypto = require('crypto');
const { hashPassword } = require('./password');

const FIRST = ['Ava', 'Liam', 'Maya', 'Noah', 'Zoe', 'Ethan', 'Isla', 'Lucas', 'Nora', 'Owen',
  'Ruby', 'Caleb', 'Ivy', 'Felix', 'Lena', 'Miles', 'Aria', 'Jonas', 'Cleo', 'Dean',
  'Faye', 'Hugo', 'Iris', 'Jude', 'Kira', 'Levi', 'Mira', 'Nico', 'Opal', 'Pia',
  'Quinn', 'Rhea', 'Seth', 'Tess', 'Umar', 'Vera', 'Wade', 'Xena', 'Yara', 'Zane'];
const LAST = ['Adler', 'Brooks', 'Chen', 'Diaz', 'Ellis', 'Fischer', 'Grant', 'Hayes', 'Ito', 'Jain',
  'Khan', 'Lopez', 'Mori', 'Nash', 'Ortiz', 'Park', 'Quist', 'Rossi', 'Silva', 'Tran',
  'Ueda', 'Vance', 'Wolfe', 'Xu', 'Young', 'Zola', 'Baker', 'Cole', 'Dunn', 'Egan',
  'Ford', 'Gill', 'Holt', 'Ives', 'Jones', 'Kerr', 'Lane', 'Mason', 'Nolan', 'Reyes'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dayKey(d) {
  return d.toISOString().slice(0, 10);
}

function seed() {
  const rand = mulberry32(0xC0FFEE);
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const DAYS = 365;
  const start = new Date(today.getTime() - DAYS * 86400000);

  const users = [];
  const activity = {}; // userId -> sorted array of "YYYY-MM-DD" active days
  const usedEmails = new Set();
  let nextId = 1;

  function addUser({ name, email, role, status, createdAt, engagement, churnDay, password }) {
    const id = String(nextId++);
    const creds = password ? hashPassword(password) : { hash: null, salt: null };
    const user = {
      id, name, email, role, status,
      createdAt: createdAt.toISOString(),
      lastActiveAt: createdAt.toISOString(),
      passwordHash: creds.hash,
      passwordSalt: creds.salt,
    };
    // Daily activity from signup until churn (or today) at the user's engagement rate.
    const days = [];
    if (status !== 'invited') {
      const end = churnDay != null
        ? Math.min(churnDay, DAYS)
        : DAYS;
      const firstDay = Math.round((createdAt.getTime() - start.getTime()) / 86400000);
      for (let d = firstDay; d <= end; d++) {
        if (d === firstDay || rand() < engagement) {
          days.push(dayKey(new Date(start.getTime() + d * 86400000)));
        }
      }
    }
    if (days.length) user.lastActiveAt = new Date(days[days.length - 1] + 'T12:00:00Z').toISOString();
    activity[id] = days;
    users.push(user);
    return user;
  }

  // Known demo accounts, created near the start of the window.
  const demos = [
    { name: 'Alex Admin', email: 'admin@example.com', role: 'admin', password: 'Admin123!' },
    { name: 'Morgan Manager', email: 'manager@example.com', role: 'manager', password: 'Manager123!' },
    { name: 'Ana Analyst', email: 'analyst@example.com', role: 'analyst', password: 'Analyst123!' },
    { name: 'Mel Member', email: 'member@example.com', role: 'member', password: 'Member123!' },
  ];
  demos.forEach((d, i) => {
    usedEmails.add(d.email);
    addUser({
      ...d, status: 'active',
      createdAt: new Date(start.getTime() + (3 + i) * 86400000 + 9 * 3600000),
      engagement: 0.9, churnDay: null,
    });
  });

  // Organic signups with a gentle upward trend and weekly rhythm.
  for (let d = 0; d < DAYS; d++) {
    const date = new Date(start.getTime() + d * 86400000);
    const weekday = date.getUTCDay();
    const weekFactor = (weekday === 0 || weekday === 6) ? 0.45 : 1;
    const expected = (0.35 + 0.85 * (d / DAYS)) * weekFactor;
    let count = Math.floor(expected);
    if (rand() < expected - count) count++;
    for (let i = 0; i < count; i++) {
      const first = FIRST[Math.floor(rand() * FIRST.length)];
      const last = LAST[Math.floor(rand() * LAST.length)];
      let email = `${first}.${last}`.toLowerCase() + '@example.com';
      let n = 2;
      while (usedEmails.has(email)) {
        email = `${first}.${last}${n++}`.toLowerCase() + '@example.com';
      }
      usedEmails.add(email);

      const roleRoll = rand();
      const role = roleRoll < 0.05 ? 'manager' : roleRoll < 0.17 ? 'analyst' : 'member';
      const statusRoll = rand();
      const recent = d > DAYS - 10;
      const status = statusRoll < 0.04 ? 'suspended'
        : (recent && statusRoll < 0.30) || statusRoll < 0.03 + 0.04 ? 'invited'
        : 'active';
      // Engagement skewed low; ~30% of users churn at some point.
      const engagement = 0.04 + Math.pow(rand(), 2) * 0.75;
      const churnDay = rand() < 0.3 ? d + 15 + Math.floor(rand() * 200) : null;
      addUser({
        name: `${first} ${last}`, email, role, status,
        createdAt: new Date(date.getTime() + Math.floor(rand() * 86400000)),
        engagement, churnDay,
      });
    }
  }

  return { users, activity, sessions: [] };
}

module.exports = { seed };
