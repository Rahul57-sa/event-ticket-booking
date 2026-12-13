const historyService = require('../services/historyService');

// Handles GET /api/history (admin only)
async function listChanges(req, res, next) {
  try {
    const entries = await historyService.listAdminChanges();
    res.status(200).json({ entries });
  } catch (err) {
    next(err);
  }
}

module.exports = { listChanges };