import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SEED_FILE = path.join(DATA_DIR, 'seed.json');

// Ensure directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadSeed() {
  if (fs.existsSync(SEED_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(SEED_FILE, 'utf-8'));
    } catch (e) {
      console.error('Error reading seed.json:', e);
    }
  }
  return {
    places: [],
    users: [],
    businesses: [],
    categories: [],
    saved_items: [],
    saved_trips: [],
  };
}

// Initialize db.json if not present
if (!fs.existsSync(DB_FILE)) {
  const seed = loadSeed();
  fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf-8');
}

/**
 * Read the entire database
 */
export function readDb() {
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (error) {
    console.error('Failed to read db.json, falling back to seed:', error);
    return loadSeed();
  }
}

/**
 * Write to db.json atomically
 */
export function writeDb(data) {
  const tmpFile = `${DB_FILE}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

/**
 * Get all records from a collection
 */
export function getCollection(collectionName) {
  const db = readDb();
  return db[collectionName] || [];
}

/**
 * Get single record by ID
 */
export function getRecord(collectionName, id) {
  const list = getCollection(collectionName);
  return list.find((item) => String(item.id) === String(id)) || null;
}

/**
 * Save or update a record
 */
export function saveRecord(collectionName, record) {
  if (!record || !record.id) {
    throw new Error('Record must have an id property.');
  }
  const db = readDb();
  const list = db[collectionName] || [];
  const idx = list.findIndex((item) => String(item.id) === String(record.id));

  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      ...record,
      updatedAt: new Date().toISOString(),
    };
  } else {
    list.push({
      ...record,
      createdAt: record.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  db[collectionName] = list;
  writeDb(db);
  return idx >= 0 ? list[idx] : list[list.length - 1];
}

/**
 * Delete a record by ID
 */
export function deleteRecord(collectionName, id) {
  const db = readDb();
  const list = db[collectionName] || [];
  const initialLen = list.length;
  db[collectionName] = list.filter((item) => String(item.id) !== String(id));
  writeDb(db);
  return db[collectionName].length < initialLen;
}

/**
 * Replace entire collection
 */
export function replaceCollection(collectionName, records) {
  const db = readDb();
  db[collectionName] = records;
  writeDb(db);
}

/**
 * Reset database to factory seed
 */
export function resetDb() {
  const seed = loadSeed();
  writeDb(seed);
  return seed;
}
