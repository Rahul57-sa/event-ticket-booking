const express = require('express');
const historyController = require('../controllers/historyController');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', authenticate, requireAdmin, historyController.listChanges);

module.exports = router;