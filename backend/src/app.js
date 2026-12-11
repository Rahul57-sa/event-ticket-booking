const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Simple route to check that the server is running
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

module.exports = app;