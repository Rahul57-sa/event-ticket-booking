const AdminLog = require('../models/AdminLog');
const User = require('../models/User');

// Saves one admin change, with the admin's name.
async function recordAdminChange(adminId, message) {
  const admin = await User.findById(adminId).select('name');
  await AdminLog.create({ admin: adminId, adminName: admin ? admin.name : 'Admin', message });
}

// Returns the latest 200 admin changes, newest first.
async function listAdminChanges() {
  const logs = await AdminLog.find().sort({ createdAt: -1 }).limit(200);
  return logs.map((log) => ({
    id: log._id,
    adminName: log.adminName,
    message: log.message,
    createdAt: log.createdAt,
  }));
}

module.exports = { recordAdminChange, listAdminChanges };