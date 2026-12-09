/**
 * A tiny key-value store on IndexedDB, for data too big for localStorage (a year of
 * daily prices for hundreds of items). Every call fails soft: if IndexedDB is missing or
 * blocked (private windows, tests), reads return undefined and writes do nothing.
 */

const DB_NAME = 'osrs-suite';
const STORE = 'kv';

let dbPromise: Promise<IDBDatabase | null> | null = null;

const open = (): Promise<IDBDatabase | null> => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
        try {
            if (typeof indexedDB === 'undefined') return resolve(null);
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(STORE);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
            req.onblocked = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
    return dbPromise;
};

const run = async <T,>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T | undefined> => {
    const db = await open();
    if (!db) return undefined;
    return new Promise(resolve => {
        try {
            const req = fn(db.transaction(STORE, mode).objectStore(STORE));
            req.onsuccess = () => resolve(req.result as T);
            req.onerror = () => resolve(undefined);
        } catch {
            resolve(undefined);
        }
    });
};

export const idbGet = <T,>(key: string) => run<T>('readonly', s => s.get(key));
export const idbSet = (key: string, value: unknown) => run('readwrite', s => s.put(value, key)).then(() => undefined);
export const idbDelete = (key: string) => run('readwrite', s => s.delete(key)).then(() => undefined);

/** Remove every key starting with `prefix` whose value fails `keep`. */
export const idbPrune = async (prefix: string, keep: (value: any) => boolean) => {
    const db = await open();
    if (!db) return;
    try {
        const tx = db.transaction(STORE, 'readwrite');
        const req = tx.objectStore(STORE).openCursor(IDBKeyRange.bound(prefix, prefix + '￿'));
        req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) return;
            if (!keep(cursor.value)) cursor.delete();
            cursor.continue();
        };
    } catch {
        /* ignore */
    }
};

/** Deletes every cached entry. */
export const idbClear = () => run('readwrite', s => s.clear()).then(() => undefined);
