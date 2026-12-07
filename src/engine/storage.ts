import type {
  AppSettings,
  F1TeamLineupConfig,
  SavedSession,
  ThemeAssetMap,
  ThemeId,
} from '../types/photobooth';
import { DEFAULT_F1_LINEUPS } from './themeLibrary';

const DB_NAME = 'flashframe_studio_db';
const DB_VERSION = 1;
const STORE_SESSIONS = 'sessions';
const STORE_ASSETS = 'theme_assets';

const SETTINGS_KEY = 'flashframe_settings_v1';
const FAVORITES_KEY = 'flashframe_favorites_v1';
const LINEUPS_KEY = 'flashframe_f1_lineups_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultCameraFacing: 'user',
  defaultCameraQuality: 'high',
  mirrorFrontCamera: true,
  countdownAudio: true,
  autoStartCountdown: true,
  defaultOutputFormat: '4R',
  lowMemorySafeMode: false,
  jpgQuality: 0.94,
  saveSessionsLocally: true,
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadFavoriteThemes(): ThemeId[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return ['ferrari', 'frieren', 'lany'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return ['ferrari', 'frieren', 'lany'];
  }
}

export function saveFavoriteThemes(ids: ThemeId[]): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
  } catch {
    // Ignore
  }
}

export function loadF1Lineups(): F1TeamLineupConfig {
  try {
    const raw = localStorage.getItem(LINEUPS_KEY);
    if (!raw) return DEFAULT_F1_LINEUPS;
    const parsed = JSON.parse(raw);
    return {
      ferrari: { ...DEFAULT_F1_LINEUPS.ferrari, ...parsed.ferrari },
      mercedes: { ...DEFAULT_F1_LINEUPS.mercedes, ...parsed.mercedes },
      mclaren: { ...DEFAULT_F1_LINEUPS.mclaren, ...parsed.mclaren },
      redbull: { ...DEFAULT_F1_LINEUPS.redbull, ...parsed.redbull },
    };
  } catch {
    return DEFAULT_F1_LINEUPS;
  }
}

export function saveF1Lineups(lineups: F1TeamLineupConfig): void {
  try {
    localStorage.setItem(LINEUPS_KEY, JSON.stringify(lineups));
  } catch {
    // Ignore
  }
}

export async function loadRecentSessions(): Promise<SavedSession[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SESSIONS, 'readonly');
      const store = tx.objectStore(STORE_SESSIONS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as SavedSession[]) || [];
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list.slice(0, 12));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveRecentSession(session: SavedSession): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readwrite');
    tx.objectStore(STORE_SESSIONS).put(session);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteRecentSession(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readwrite');
    tx.objectStore(STORE_SESSIONS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllSessions(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readwrite');
    tx.objectStore(STORE_SESSIONS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadThemeAssets(): Promise<ThemeAssetMap> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, 'readonly');
      const store = tx.objectStore(STORE_ASSETS);
      const map: ThemeAssetMap = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            map[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(map);
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  } catch {
    return {};
  }
}

export async function saveThemeAsset(key: string, dataUrl: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put(dataUrl, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function removeThemeAsset(key: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
