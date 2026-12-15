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
const PORT = Number(process.env.PORT || 3001);
const isProduction = process.env.NODE_ENV === 'production';
const allowedOrigins = (process.env.CORS_ORIGINS || (isProduction ? '' : 'http://localhost:5173,http://127.0.0.1:5173'))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Do not use wildcard CORS for an API that handles personal data.
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Small per-process limit to reduce accidental abuse. Use a shared store for multi-instance production.
const requestCounts = new Map();
app.use('/api', (req, res, next) => {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const current = requestCounts.get(key);
  if (!current || now - current.startedAt > 60_000) {
    requestCounts.set(key, { startedAt: now, count: 1 });
    return next();
  }
  current.count += 1;
  if (current.count > 120) return res.status(429).json({ error: 'Too many requests. Try again later.' });
  return next();
});

// This project currently has client-side demo authentication, not a verifiable
// server-side user session. Never treat a client-supplied user ID as identity.
// Until proper server-side authentication is integrated, keep private data and
// all writes behind a server-only bearer token.
function requireApiWriteToken(req, res, next) {
  const configuredToken = process.env.API_WRITE_TOKEN;
  const suppliedToken = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!configuredToken || !suppliedToken || suppliedToken !== configuredToken) {
    return res.status(503).json({ error: 'Protected API operation unavailable until server authentication is configured.' });
  }
  return next();
}

function requirePrivateDataToken(req, res, next) {
  return requireApiWriteToken(req, res, next);
}

const privateCollections = new Set(['users', 'saved_items', 'saved_trips']);
const publicCollections = new Set(['places', 'businesses', 'categories']);
const VALID_COLLECTIONS = new Set([...publicCollections, ...privateCollections]);

function removePrivateFields(value) {
  if (Array.isArray(value)) return value.map(removePrivateFields);
  if (!value || typeof value !== 'object') return value;
  const safe = {};
  for (const [key, child] of Object.entries(value)) {
    if (/(password|email|phone|token|secret|credential|ownerid|userid|user_id|session)/i.test(key)) continue;
    safe[key] = removePrivateFields(child);
  }
  return safe;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'RoamIQ API', timestamp: new Date().toISOString() });
});

// Reset is a destructive operation and must never be publicly callable.
app.post('/api/reset', requireApiWriteToken, (_req, res) => {
  try {
    const fresh = resetDb();
    res.json({ ok: true, message: 'Database reset to factory demo data.', data: fresh });
  } catch (error) {
    reqLogError(error);
    res.status(500).json({ error: 'Failed to reset database' });
  }
});

app.get('/api/:collection', (req, res, next) => {
  const { collection } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) return res.status(404).json({ error: 'Collection not found.' });
  if (privateCollections.has(collection)) return requirePrivateDataToken(req, res, () => {
    res.json(getCollection(collection));
  });
  return res.json(removePrivateFields(getCollection(collection)));
});

app.get('/api/:collection/:id', (req, res) => {
  const { collection, id } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) return res.status(404).json({ error: 'Collection not found.' });
  if (privateCollections.has(collection)) {
    return requirePrivateDataToken(req, res, () => {
      const item = getRecord(collection, id);
      if (!item) return res.status(404).json({ error: 'Record not found.' });
      return res.json(item);
    });
  }
  const item = getRecord(collection, id);
  if (!item) return res.status(404).json({ error: 'Record not found.' });
  return res.json(removePrivateFields(item));
});

app.post('/api/:collection', requireApiWriteToken, (req, res) => {
  const { collection } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) return res.status(404).json({ error: 'Collection not found.' });
  try {
    const record = req.body;
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      return res.status(400).json({ error: 'A JSON object is required.' });
    }
    if (!record.id) record.id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const saved = saveRecord(collection, record);
    return res.status(201).json(saved);
  } catch (error) {
    reqLogError(error);
    return res.status(400).json({ error: 'Invalid record.' });
  }
});

app.put('/api/:collection', requireApiWriteToken, (req, res) => {
  const { collection } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) return res.status(404).json({ error: 'Collection not found.' });
  try {
    let records = req.body;
    if (records && !Array.isArray(records) && typeof records === 'object') records = Object.values(records);
    if (!Array.isArray(records) || records.length > 5000) {
      return res.status(400).json({ error: 'Payload must be an array of at most 5000 records.' });
    }
    replaceCollection(collection, records);
    return res.json({ ok: true, count: records.length });
  } catch (error) {
    reqLogError(error);
    return res.status(400).json({ error: 'Invalid collection payload.' });
  }
});

app.put('/api/:collection/:id', requireApiWriteToken, (req, res) => {
  const { collection, id } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) return res.status(404).json({ error: 'Collection not found.' });
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'A JSON object is required.' });
    }
    const saved = saveRecord(collection, { ...req.body, id });
    return res.json(saved);
  } catch (error) {
    reqLogError(error);
    return res.status(400).json({ error: 'Invalid record.' });
  }
});

app.delete('/api/:collection/:id', requireApiWriteToken, (req, res) => {
  const { collection, id } = req.params;
  if (!VALID_COLLECTIONS.has(collection)) return res.status(404).json({ error: 'Collection not found.' });
  try {
    return res.json({ ok: true, deleted: deleteRecord(collection, id) });
  } catch (error) {
    reqLogError(error);
    return res.status(400).json({ error: 'Delete failed.' });
  }
});

function reqLogError(error) {
  // Avoid returning stack traces or internal details to API clients.
  console.error('RoamIQ API operation failed:', error?.message || 'Unknown error');
}

if (isProduction && allowedOrigins.length === 0) {
  console.error('CORS_ORIGINS must be configured in production; browser API requests will be rejected.');
}

const distDir = path.join(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(distDir, 'index.html'));
    }
    return next();
  });
}

app.use((error, _req, res, _next) => {
  if (error?.message === 'Origin not allowed by CORS') return res.status(403).json({ error: 'Origin not allowed.' });
  console.error('Unhandled API error:', error?.message || 'Unknown error');
  return res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`RoamIQ API listening on port ${PORT}`);
});
