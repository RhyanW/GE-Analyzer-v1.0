import { vi } from 'vitest';

/** An in-memory localStorage, enough for the storage helpers. */
export class MemoryStorage implements Storage {
    private map = new Map<string, string>();
    get length() { return this.map.size; }
    clear() { this.map.clear(); }
    getItem(key: string) { return this.map.has(key) ? this.map.get(key)! : null; }
    key(i: number) { return [...this.map.keys()][i] ?? null; }
    removeItem(key: string) { this.map.delete(key); }
    setItem(key: string, value: string) { this.map.set(key, String(value)); }
}

/** Gives Node a fresh `localStorage` and an event-dispatching `window` for each test. */
export const stubBrowser = () => {
    const storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', new EventTarget());
    return storage;
};
