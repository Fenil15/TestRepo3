const path = require('path');
const express = require('express');
require('dotenv').config();

const applySecurity = require('./middleware/security');
const loadRoutes = require('./utils/loader');

const app = express();

// Security headers and basic hardening (no external deps)
applySecurity(app);

// Serve static files from repo root (same as original server.js)
app.use(express.static(path.join(__dirname, '..')));

// Existing tiny JSON API preserved
app.get('/api/user', (req, res) => {
  res.json({ name: process.env.USER_NAME || 'Guest' });
});

// Auto-load routes from src/routes (e.g., /health)
loadRoutes(app, path.join(__dirname, 'routes'));

module.exports = app;
