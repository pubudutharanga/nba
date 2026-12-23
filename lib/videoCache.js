export const VIDEO_CACHE_NAME = "nba2k27-video-cache-v1";
const IDB_NAME = "nba2k27-media-cache";
const IDB_STORE = "videos";
const IDB_VERSION = 1;

function isValidBlob(blob, expectedSize) {
  if (!(blob instanceof Blob) || blob.size <= 0) return false;
  if (Number.isFinite(expectedSize) && expectedSize > 0 && blob.size !== expectedSize) {
    return false;
  }
  return true;
}

function openMediaDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
}

async function readFromCacheApi(key) {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(VIDEO_CACHE_NAME);
    const res = await cache.match(key);
    if (!res) return null;
    const expected = Number(res.headers.get("content-length") || 0);
    const blob = await res.blob();
    if (!isValidBlob(blob, expected)) {
      await cache.delete(key).catch(() => {});
      return null;
    }
    return blob;
  } catch {
    return null;
  }
}

async function writeToCacheApi(key, blob) {
  if (typeof caches === "undefined") return false;
  try {
    const cache = await caches.open(VIDEO_CACHE_NAME);
    const response = new Response(blob, {
      status: 200,
      headers: {
        "Content-Type": blob.type || "video/mp4",
        "Content-Length": String(blob.size),
      },
    });
    await cache.put(key, response);
    return true;
  } catch {
    return false;
  }
}

async function readFromIndexedDb(key) {
  let db;
  try {
    db = await openMediaDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const entry = req.result;
        if (!entry) {
          resolve(null);
          return;
        }
        const blob = entry instanceof Blob ? entry : entry.blob;
        const expected = entry instanceof Blob ? 0 : Number(entry.size || 0);
        resolve(isValidBlob(blob, expected) ? blob : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db?.close?.();
  }
}

async function writeToIndexedDb(key, blob) {
  let db;
  try {
    db = await openMediaDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({ blob, size: blob.size, savedAt: Date.now() }, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch {
    return false;
  } finally {
    db?.close?.();
  }
}

/**
 * Reads the cached video Blob from browser storage (Cache API first, IndexedDB fallback).
 * Returns null if not cached or storage is unavailable.
 */
export async function readCachedVideo(key) {
  const fromCache = await readFromCacheApi(key);
  if (fromCache) return fromCache;
  return readFromIndexedDb(key);
}

/**
 * Persists a complete video Blob in browser storage (Cache API first, IndexedDB fallback).
 * Note: localStorage is intentionally not used because its ~5 MB quota cannot hold a 14.4 MB video.
 */
export async function writeCachedVideo(key, blob) {
  if (!isValidBlob(blob, 0)) return false;
  const savedInCache = await writeToCacheApi(key, blob);
  if (savedInCache) return true;
  return writeToIndexedDb(key, blob);
}
