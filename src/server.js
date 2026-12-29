const { PORT } = require('./config');
const { cleanupExpiredShares } = require('./shared/cleanup');

const app = require('./app');

setInterval(cleanupExpiredShares, 60 * 1000).unref();

app.listen(PORT, () => {
  console.log(`DropCode is running at http://localhost:${PORT}`);
});
