require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { completePastEvents } = require('./services/eventStatusService');

const PORT = process.env.PORT || 5000;

connectDB(process.env.MONGO_URI)
  .then(() => {
    // Mark finished events as completed every minute.
    setInterval(() => completePastEvents().catch((err) => console.error(err)), 60 * 1000).unref();
    app.listen(PORT, () => console.log(`Server on port ${PORT}`));
  })
  .catch((err) => {
    console.error('DB connection failed:', err.message);
    process.exit(1);
  });