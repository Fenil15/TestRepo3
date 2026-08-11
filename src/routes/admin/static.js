const express = require('express');
const { requireAdmin } = require('../../middleware/authz');
const { csrfProtection } = require('../../middleware/csrf');

const router = express.Router();

router.get('/admin', requireAdmin, csrfProtection, (req, res) => {
  res.set('x-csrf-token', req.csrfToken());
  res.type('text').send('admin');
});

module.exports = router;
