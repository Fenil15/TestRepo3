const { Router } = require('express');

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).type('text/plain').send('ok');
});

module.exports = router;
