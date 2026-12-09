import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MembershipStatus, RiskLevel, StrategyType, FlipSettings } from '../types';

const now = Math.floor(Date.now() / 1000);

const mapping = [
    { id: 1, name: 'Profitable sword', members: false, limit: 1000, value: 1000, highalch: 600, lowalch: 400, icon: '', examine: '' },
    { id: 2, name: 'Stale shield', members: false, limit: 1000, value: 1000, highalch: 600, lowalch: 400, icon: '', examine: '' },
    { id: 3, name: 'Members bow', members: true, limit: 1000, value: 1000, highalch: 600, lowalch: 400, icon: '', examine: '' },
    { id: 4, name: 'Unpriced relic', members: true, limit: 0, value: 0, highalch: 0, lowalch: 0, icon: '', examine: '' },
    { id: 5, name: 'Alchable platebody', members: true, limit: 100, value: 5000, highalch: 3000, lowalch: 2000, icon: '', examine: '' },
    { id: 6, name: 'Spiky gem', members: false, limit: 1000, value: 1000, highalch: 0, lowalch: 0, icon: '', examine: '' },
    { id: 7, name: 'Fake margin ore', members: false, limit: 1000, value: 1000, highalch: 0, lowalch: 0, icon: '', examine: '' },
    { id: 561, name: 'Nature rune', members: false, limit: 18000, value: 180, highalch: 108, lowalch: 72, icon: '', examine: '' },
];

const latest = {
    data: {
        1: { high: 1100, highTime: now, low: 1000, lowTime: now },
        2: { high: 1100, highTime: now - 86400, low: 1000, lowTime: now - 86400 },
        3: { high: 1100, highTime: now, low: 1000, lowTime: now },
        5: { high: 2500, highTime: now, low: 2400, lowTime: now },
        6: { high: 2000, highTime: now, low: 1000, lowTime: now },
        7: { high: 1200, highTime: now, low: 1000, lowTime: now },
        561: { high: 110, highTime: now, low: 100, lowTime: now },
    },
};

// Last hour's averages: the gem's 2000 sale was a one-off, the ore really trades at a loss
const hour = {
    data: {
        6: { avgHighPrice: 1050, highPriceVolume: 500, avgLowPrice: 1000, lowPriceVolume: 500 },
        7: { avgHighPrice: 1000, highPriceVolume: 500, avgLowPrice: 1010, lowPriceVolume: 500 },
    },
};

const volumes = {
    data: {
        1: { avgHighPrice: 1100, highPriceVolume: 48000, avgLowPrice: 1000, lowPriceVolume: 48000 },
        3: { avgHighPrice: 1100, highPriceVolume: 48000, avgLowPrice: 1000, lowPriceVolume: 48000 },
        5: { avgHighPrice: 2500, highPriceVolume: 2400, avgLowPrice: 2400, lowPriceVolume: 2400 },
    },
};

const settings = (overrides: Partial<FlipSettings> = {}): FlipSettings => ({
    budget: 10_000_000,
    membership: MembershipStatus.P2P,
    risk: RiskLevel.HIGH,
    strategy: StrategyType.FLIPPING,
    resultCount: 100,
    ...overrides,
});

let analyzeMarket: typeof import('./market').analyzeMarket;

beforeEach(async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        const body = url.endsWith('/mapping') ? mapping : url.endsWith('/latest') ? latest : url.endsWith('/1h') ? hour : volumes;
        return new Response(JSON.stringify(body), { status: 200 });
    }));
    vi.resetModules(); // fresh mapping cache per test
    ({ analyzeMarket } = await import('./market'));
});

afterEach(() => vi.unstubAllGlobals());

describe('analyzeMarket (flipping)', () => {
    it('fetches the Wiki API directly, without proxies', async () => {
        await analyzeMarket(settings());
        const urls = (fetch as any).mock.calls.map((c: any[]) => c[0]);
        expect(urls.every((u: string) => u.startsWith('https://prices.runescape.wiki/'))).toBe(true);
    });

    it('computes margin after 2% GE tax', async () => {
        const { parsedItems } = await analyzeMarket(settings());
        const sword = parsedItems.find(i => i.id === 1)!;
        expect(sword.buy).toBe(1000);
        expect(sword.sell).toBe(1100);
        expect(sword.profit).toBe(1100 - 1000 - 22);
        expect(sword.marketLow).toBe(1000);
        expect(sword.marketHigh).toBe(1100);
    });

    it('values a margin from recent averages, not a one-off trade', async () => {
        const { parsedItems } = await analyzeMarket(settings());
        const gem = parsedItems.find(i => i.id === 6)!;
        expect(gem.sell).toBe(1050);
        expect(gem.profit).toBe(1050 - 1000 - 21);
        expect(gem.marketHigh).toBe(2000);
        expect(gem.priceBasis).toBe('average');
    });

    it('drops items whose margin disappears on average prices', async () => {
        const { parsedItems } = await analyzeMarket(settings());
        expect(parsedItems.some(i => i.id === 7)).toBe(false);
    });

    it('skips prices older than 12 hours', async () => {
        const { parsedItems } = await analyzeMarket(settings());
        expect(parsedItems.some(i => i.id === 2)).toBe(false);
    });

    it('excludes members items for F2P', async () => {
        const { parsedItems } = await analyzeMarket(settings({ membership: MembershipStatus.F2P }));
        expect(parsedItems.some(i => i.id === 3)).toBe(false);
        expect(parsedItems.some(i => i.id === 1)).toBe(true);
    });

    it('returns finite numbers for a searched item with no price data', async () => {
        const { parsedItems } = await analyzeMarket(settings({ itemName: 'unpriced relic' }));
        expect(parsedItems).toHaveLength(1);
        const relic = parsedItems[0];
        for (const value of [relic.roi, relic.potentialProfit, relic.hourlyProfit, relic.profit]) {
            expect(Number.isFinite(value)).toBe(true);
        }
    });

    it('matches every word of a search, in any order, and comma-separated alternatives', async () => {
        const one = await analyzeMarket(settings({ itemName: 'sword profitable' }));
        expect(one.parsedItems.map(i => i.id)).toEqual([1]);
        const two = await analyzeMarket(settings({ itemName: 'sword, bow' }));
        expect(two.parsedItems.map(i => i.id).sort()).toEqual([1, 3]);
    });

    it('matches a picked item exactly', async () => {
        const { parsedItems } = await analyzeMarket(settings({ itemName: 'profitable sword', itemExact: true }));
        expect(parsedItems.map(i => i.id)).toEqual([1]);
        const none = await analyzeMarket(settings({ itemName: 'profitable', itemExact: true }));
        expect(none.parsedItems).toHaveLength(0);
    });

    it('applies the scan filters before picking the top results', async () => {
        const ids = async (o: Partial<FlipSettings>) => (await analyzeMarket(settings(o))).parsedItems.map(i => i.id).sort((x, y) => x - y);
        // Margins after tax: sword/bow 78 (7.8%), platebody 50 (2.1%), gem 29 (2.9%), nature rune 8 (8%)
        expect(await ids({})).toEqual([1, 3, 5, 6, 561]);
        expect(await ids({ minProfit: 50 })).toEqual([1, 3, 5]);
        expect(await ids({ minRoi: 5 })).toEqual([1, 3, 561]);
        expect(await ids({ minVolume: 1000 })).toEqual([1, 3, 5]);
        expect(await ids({ maxPrice: 999 })).toEqual([561]);
        expect(await ids({ minLimit: 5000 })).toEqual([561]);
    });

    it('writes a plain-text summary', async () => {
        const { text } = await analyzeMarket(settings());
        expect(text).not.toContain('**');
    });
});

describe('analyzeMarket (high alchemy)', () => {
    it('subtracts the item and nature rune cost from the alch value', async () => {
        const { parsedItems } = await analyzeMarket(settings({ strategy: StrategyType.HIGH_ALCH }));
        const plate = parsedItems.find(i => i.id === 5)!;
        expect(plate.buy).toBe(2500);
        expect(plate.profit).toBe(3000 - 2500 - 100);
    });
});

describe('averageSides', () => {
    it('ignores an hourly average built from a single trade', async () => {
        const { averageSides } = await import('./market');
        const hour = { avgHighPrice: 50000, highPriceVolume: 1, avgLowPrice: 16914, lowPriceVolume: 5 };
        const day = { avgHighPrice: 14594, highPriceVolume: 150, avgLowPrice: 14708, lowPriceVolume: 433 };
        expect(averageSides(hour, day)).toEqual({ low: 16914, high: 14594 });
        expect(averageSides(undefined, { avgHighPrice: 10, highPriceVolume: 2, avgLowPrice: 9, lowPriceVolume: 2 })).toBeNull();
    });
});

describe('realisticPrices', () => {
    it('pays the higher buy and expects the lower sell', async () => {
        const { realisticPrices } = await import('./market');
        expect(realisticPrices(100, 130, { low: 110, high: 120 })).toEqual({ buy: 110, sell: 120, basis: 'average' });
        expect(realisticPrices(100, 130, null)).toEqual({ buy: 100, sell: 130, basis: 'latest' });
    });
});

describe('rankItemMatches', () => {
    it('puts exact and prefix matches before matches inside a name', async () => {
        const { rankItemMatches } = await import('./market');
        const items = ['Rune scimitar', 'Dragon scimitar', 'Scimitar', 'Scimitar (or)', 'Adamant platebody'].map(name => ({ name }));
        expect(rankItemMatches(items, 'scimitar').map(i => i.name)).toEqual(['Scimitar', 'Scimitar (or)', 'Rune scimitar', 'Dragon scimitar']);
        expect(rankItemMatches(items, 'adamant plate').map(i => i.name)).toEqual(['Adamant platebody']);
        expect(rankItemMatches(items, 'body adamant').map(i => i.name)).toEqual(['Adamant platebody']);
    });
});
