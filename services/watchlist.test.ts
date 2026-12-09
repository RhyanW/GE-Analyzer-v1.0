import { beforeEach, describe, expect, it } from 'vitest';
import { stubBrowser } from '../test/browserStubs';
import { getWatchlist, isWatched, MAX_WATCHED, removeFromWatchlist, toggleWatch, watchStats } from './watchlist';
import { calculateGeTax } from '../utils/tax';

beforeEach(() => { stubBrowser(); });

describe('watchlist', () => {
    it('toggles items, newest first, and keeps the same array until it changes', () => {
        expect(toggleWatch({ id: 1, name: 'A' }, 1)).toBe(true);
        expect(toggleWatch({ id: 2, name: 'B' }, 2)).toBe(true);
        expect(getWatchlist().map(w => w.id)).toEqual([2, 1]);
        expect(getWatchlist()).toBe(getWatchlist());
        expect(toggleWatch({ id: 1, name: 'A' })).toBe(false);
        expect(isWatched(1)).toBe(false);
        removeFromWatchlist(2);
        expect(getWatchlist()).toEqual([]);
    });

    it(`keeps at most ${MAX_WATCHED} items`, () => {
        for (let i = 0; i < MAX_WATCHED + 5; i++) toggleWatch({ id: i, name: `Item ${i}` });
        expect(getWatchlist()).toHaveLength(MAX_WATCHED);
    });

    it('works out margin after tax and the move against the 24h average', () => {
        const s = watchStats({ high: 1100, low: 1000 }, { avgHighPrice: 1000, avgLowPrice: 900, highPriceVolume: 40, lowPriceVolume: 60 }, calculateGeTax);
        expect(s.margin).toBe(1100 - 22 - 1000);
        expect(s.roi).toBeCloseTo(7.8);
        expect(s.change24h).toBeCloseTo(1050 / 950 - 1);
        expect(s.volume24h).toBe(100);
        expect(watchStats(undefined, undefined, calculateGeTax)).toMatchObject({ margin: null, change24h: null, volume24h: null });
    });
});
