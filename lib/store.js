// JSON-file data store. Single in-memory db object, persisted atomically
// (tmp file + rename) so a crash mid-write never corrupts data/db.json.
const fs = require('fs');
const path = require('path');
const { seed } = require('./seed');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

let db = null;

function load() {
  if (db) return db;
  if (fs.existsSync(DB_PATH)) {
    db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } else {
    db = seed();
    persist();
    console.log(`Seeded ${db.users.length} demo users into ${DB_PATH}`);
  }
  return db;
}

function persist() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_PATH);
}

let saveTimer = null;
function save() {
  // Coalesce bursts of writes (e.g. an import) into one disk write.
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persist();
  }, 150);
}

process.on('exit', () => {
  if (saveTimer) {
    clearTimeout(saveTimer);
    persist();
  }
});

module.exports = { load, save };
