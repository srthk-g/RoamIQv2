/**
 * backend.ts — REST API Client for RoamIQ
 * Connects to the local/deployed Express API server with automatic localStorage fallback caching.
 */

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';

export const isBackendConfigured = true;

const LOCAL_PREFIX = 'roamiq_cache_';

export function readLocalCollection<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key) ?? localStorage.getItem(`${LOCAL_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalCollection<T>(key: string, records: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(records));
    localStorage.setItem(`${LOCAL_PREFIX}${key}`, JSON.stringify(records));
  } catch (err) {
    console.warn(`[localStorage write failed for ${key}]:`, err);
  }
}

function endpoint(path: string): string {
  const cleanPath = path.replace(/^\//, '');
  return rawApiUrl ? `${rawApiUrl}/api/${cleanPath}` : `/api/${cleanPath}`;
}

/**
 * Load a collection from the backend API.
 * Falls back to local storage cache if the server is offline or unreachable.
 */
export async function loadCollection<T>(collection: string): Promise<T[] | null> {
  try {
    const response = await fetch(endpoint(collection));
    if (!response.ok) {
      console.warn(`[Backend] Read failed for '${collection}' with status ${response.status}. Using local cache.`);
      const cached = readLocalCollection<T>(collection);
      return cached.length > 0 ? cached : null;
    }
    const data = (await response.json()) as T[] | Record<string, T> | null;
    const items = data ? (Array.isArray(data) ? data : Object.values(data)) : [];
    
    // Update local cache
    if (items.length > 0) {
      writeLocalCollection(collection, items);
    }
    return items;
  } catch (err) {
    console.warn(`[Backend] Could not reach backend for '${collection}'. Falling back to local cache:`, err);
    const cached = readLocalCollection<T>(collection);
    return cached.length > 0 ? cached : null;
  }
}

/**
 * Save or update a single record in the backend API.
 */
export async function saveRecord<T extends { id: string }>(collection: string, record: T): Promise<void> {
  // Update local cache first
  try {
    const list = readLocalCollection<T>(collection);
    const idx = list.findIndex((item) => item.id === record.id);
    if (idx >= 0) list[idx] = { ...list[idx], ...record };
    else list.push(record);
    writeLocalCollection(collection, list);
  } catch (err) {
    console.warn('Failed to update local cache:', err);
  }

  // Persist to backend
  try {
    const response = await fetch(endpoint(`${collection}/${encodeURIComponent(record.id)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
    if (!response.ok) {
      throw new Error(`Backend write failed (${response.status}).`);
    }
  } catch (err) {
    console.warn(`[Backend] Syncing record '${record.id}' to '${collection}' failed:`, err);
  }
}

/**
 * Delete a single record from the backend API.
 */
export async function deleteRecord(collection: string, id: string): Promise<void> {
  // Remove from local cache
  try {
    const list = readLocalCollection<{ id: string }>(collection).filter((item) => item.id !== id);
    writeLocalCollection(collection, list);
  } catch (err) {
    console.warn('Failed to delete from local cache:', err);
  }

  // Delete from backend
  try {
    const response = await fetch(endpoint(`${collection}/${encodeURIComponent(id)}`), {
      method: 'DELETE',
    });
    if (!response.ok) {
      throw new Error(`Backend delete failed (${response.status}).`);
    }
  } catch (err) {
    console.warn(`[Backend] Deleting record '${id}' from '${collection}' failed:`, err);
  }
}

/**
 * Replace entire collection on the backend API.
 */
export async function replaceCollection<T extends { id: string }>(collection: string, records: T[]): Promise<void> {
  writeLocalCollection(collection, records);

  try {
    const response = await fetch(endpoint(collection), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(records),
    });
    if (!response.ok) {
      throw new Error(`Backend collection write failed (${response.status}).`);
    }
  } catch (err) {
    console.warn(`[Backend] Replacing collection '${collection}' failed:`, err);
  }
}

/**
 * Reset database to factory demo seed.
 */
export async function resetBackendDatabase(): Promise<boolean> {
  try {
    const res = await fetch(endpoint('reset'), { method: 'POST' });
    return res.ok;
  } catch (err) {
    console.warn('[Backend] Reset request failed:', err);
    return false;
  }
}