const express = require('express');
require('dotenv').config();

const { load } = require('./lib/store');

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json({ limit: '2mb' }));
app.use(express.static(__dirname));

app.get('/api/user', (req, res) => {
  res.json({ name: process.env.USER_NAME || 'Guest' });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/users'));
app.use('/api', require('./routes/analytics'));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ error: 'Invalid request body' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

load(); // seed demo data on first boot

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
