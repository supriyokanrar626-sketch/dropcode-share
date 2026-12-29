const express = require('express');
const { PUBLIC_DIR } = require('./config');
const { loadData } = require('./shared/dataStore');
const { errorHandler } = require('./shared/errorHandler');

loadData();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/share', require('./features/create/create.routes'));
app.use('/api/share', require('./features/open/open.routes'));
app.use('/api/share', require('./features/download/download.routes'));
app.use('/api/share', require('./features/delete/delete.routes'));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Only public/ is served statically. uploads/ is never exposed directly.
app.use(express.static(PUBLIC_DIR));
app.use(errorHandler);

module.exports = app;
