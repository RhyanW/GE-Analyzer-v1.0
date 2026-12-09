import { KEYS, readJson, readString, writeJson } from './storage';

/** An item the player follows on the home page. */
export interface WatchItem {
    id: number;
    name: string;
    addedAt: number;
}

export const MAX_WATCHED = 50;
const EVENT = 'watchlistUpdated';

const parse = (): WatchItem[] => {
    const list = readJson<unknown>(KEYS.watchlist, []);
    return Array.isArray(list)
        ? list.filter((w): w is WatchItem => !!w && typeof w.id === 'number' && typeof w.name === 'string')
        : [];
};

// Cached by the stored text so React gets the same array until it really changes
let cache: { raw: string | null; list: WatchItem[] } = { raw: undefined as unknown as null, list: [] };

export const getWatchlist = (): WatchItem[] => {
    const raw = readString(KEYS.watchlist);
    if (raw !== cache.raw) cache = { raw, list: parse() };
    return cache.list;
};

const save = (list: WatchItem[]) => {
    writeJson(KEYS.watchlist, list);
    window.dispatchEvent(new Event(EVENT));
};

export const isWatched = (id: number) => getWatchlist().some(w => w.id === id);

/** Adds the item, or removes it if it is already watched. Returns whether it is now watched. */
export const toggleWatch = (item: { id: number; name: string }, now = Date.now()): boolean => {
    const list = getWatchlist();
    if (list.some(w => w.id === item.id)) {
        save(list.filter(w => w.id !== item.id));
        return false;
    }
    save([{ id: item.id, name: item.name, addedAt: now }, ...list].slice(0, MAX_WATCHED));
    return true;
};

export const removeFromWatchlist = (id: number) => save(getWatchlist().filter(w => w.id !== id));

/** Calls `listener` when the watchlist changes in this tab or another. */
export const subscribeWatchlist = (listener: () => void) => {
    const onStorage = (e: StorageEvent) => { if (e.key === KEYS.watchlist || e.key === null) listener(); };
    window.addEventListener(EVENT, listener);
    window.addEventListener('storage', onStorage);
    return () => {
        window.removeEventListener(EVENT, listener);
        window.removeEventListener('storage', onStorage);
    };
};

/** What the watchlist shows for one item, from the latest prices and 24h averages. */
export const watchStats = (
    price: { high: number; low: number } | undefined,
    avg24: { avgHighPrice: number | null; avgLowPrice: number | null; highPriceVolume: number; lowPriceVolume: number } | undefined,
    tax: (sellPrice: number) => number,
) => {
    const high = price?.high || null;
    const low = price?.low || null;
    const margin = high && low ? high - tax(high) - low : null;
    const mid = high && low ? (high + low) / 2 : high ?? low;
    const sides = [avg24?.avgHighPrice, avg24?.avgLowPrice].filter((v): v is number => typeof v === 'number' && v > 0);
    const avg = sides.length ? sides.reduce((a, b) => a + b, 0) / sides.length : null;
    return {
        buy: low,
        sell: high,
        margin,
        roi: margin !== null && low ? (margin / low) * 100 : null,
        change24h: mid && avg ? (mid - avg) / avg : null,
        volume24h: avg24 ? avg24.highPriceVolume + avg24.lowPriceVolume : null,
    };
};
