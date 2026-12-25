const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getAiStatus } = require('../services/aiService');

const router = express.Router();

router.get('/status', authenticate, (_req, res) => {
  res.json(getAiStatus());
});

module.exports = router;
