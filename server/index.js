import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  getCollection,
  getRecord,
  saveRecord,
  deleteRecord,
  replaceCollection,
  resetDb,
} from './db.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

// Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health Check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'RoamIQ API',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Database reset endpoint
app.post('/api/reset', (_req, res) => {
  try {
    const fresh = resetDb();
    res.json({ ok: true, message: 'Database reset to factory demo data.', data: fresh });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to reset database' });
  }
});

// Generic Collection Handlers
const VALID_COLLECTIONS = new Set([
  'places',
  'users',
  'businesses',
  'categories',
  'saved_items',
  'saved_trips',
]);

// GET all items in collection
app.get('/api/:collection', (req, res) => {
  const { collection } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) {
    return res.status(404).json({ error: `Collection '${collection}' not found.` });
  }
  const items = getCollection(collection);
  res.json(items);
});

// GET single item
app.get('/api/:collection/:id', (req, res) => {
  const { collection, id } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) {
    return res.status(404).json({ error: `Collection '${collection}' not found.` });
  }
  const item = getRecord(collection, id);
  if (!item) {
    return res.status(404).json({ error: `Record '${id}' not found in '${collection}'.` });
  }
  res.json(item);
});

// POST new item in collection
app.post('/api/:collection', (req, res) => {
  const { collection } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) {
    return res.status(404).json({ error: `Collection '${collection}' not found.` });
  }
  try {
    const record = req.body;
    if (!record.id) {
      record.id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    }
    const saved = saveRecord(collection, record);
    res.status(201).json(saved);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT / replace entire collection
app.put('/api/:collection', (req, res) => {
  const { collection } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) {
    return res.status(404).json({ error: `Collection '${collection}' not found.` });
  }
  try {
    let records = req.body;
    // If payload is object keyed by id, convert to array
    if (records && !Array.isArray(records) && typeof records === 'object') {
      records = Object.values(records);
    }
    if (!Array.isArray(records)) {
      return res.status(400).json({ error: 'Payload must be an array of records.' });
    }
    replaceCollection(collection, records);
    res.json({ ok: true, count: records.length });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT update single item
app.put('/api/:collection/:id', (req, res) => {
  const { collection, id } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) {
    return res.status(404).json({ error: `Collection '${collection}' not found.` });
  }
  try {
    const record = { ...req.body, id };
    const saved = saveRecord(collection, record);
    res.json(saved);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE single item
app.delete('/api/:collection/:id', (req, res) => {
  const { collection, id } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) {
    return res.status(404).json({ error: `Collection '${collection}' not found.` });
  }
  try {
    const deleted = deleteRecord(collection, id);
    res.json({ ok: true, deleted });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Static files in production
const distDir = path.join(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(distDir, 'index.html'));
    }
    next();
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 RoamIQ Backend running on http://localhost:${PORT}`);
});
