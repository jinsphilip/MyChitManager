const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/calculate', async (req, res) => {
  const { config, historicalAuctions, financials, bidAnalysis } = req.body;
  if (!config || !financials || !bidAnalysis)
    return res.status(400).json({ error: 'Missing required fields' });
  try {
    const result = await db.saveAll(config, historicalAuctions || [], financials, bidAnalysis);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Save error:', err);
    res.status(500).json({ error: 'Failed to save calculation' });
  }
});

app.get('/api/history', async (_req, res) => {
  try {
    res.json(await db.getHistory());
  } catch (err) {
    console.error('History error:', err);
    res.status(500).json({ error: 'Failed to load history' });
  }
});

app.get('/api/history/:id', async (req, res) => {
  try {
    const detail = await db.getCalculationDetail(parseInt(req.params.id));
    if (!detail) return res.status(404).json({ error: 'Not found' });
    res.json(detail);
  } catch (err) {
    console.error('Detail error:', err);
    res.status(500).json({ error: 'Failed to load calculation' });
  }
});

app.delete('/api/history/:id', async (req, res) => {
  try {
    await db.deleteCalculation(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    console.error('Delete error:', err);
    res.status(500).json({ error: 'Failed to delete calculation' });
  }
});

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3000;

db.init()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () =>
      console.log(`Chit Fund Calculator running at http://localhost:${PORT}`)
    );
  })
  .catch(err => {
    console.error('Database init failed:', err.message);
    process.exit(1);
  });
