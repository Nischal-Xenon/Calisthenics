import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Minimal key/value contract so the persistence layer can be swapped for a
 * remote implementation (e.g. Supabase) without touching feature code.
 */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export class AsyncStorageStore implements KeyValueStore {
  async getItem(key: string): Promise<string | null> {
    return AsyncStorage.getItem(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  }
}

export class MemoryStore implements KeyValueStore {
  private cache = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.cache.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.cache.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.cache.delete(key);
  }
}

export const localStore: KeyValueStore = new AsyncStorageStore();

export const StorageKeys = {
  profile: 'calisthenics.profile.v1',
  progress: 'calisthenics.progress.v1',
  workouts: 'calisthenics.workouts.v1',
} as const;

export async function readJson<T>(store: KeyValueStore, key: string, fallback: T): Promise<T> {
  try {
    const raw = await store.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson<T>(
  store: KeyValueStore,
  key: string,
  value: T
): Promise<void> {
  try {
    await store.setItem(key, JSON.stringify(value));
  } catch {
    // Persistence is best-effort; the app stays fully functional offline.
  }
}
