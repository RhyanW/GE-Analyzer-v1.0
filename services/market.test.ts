import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MembershipStatus, RiskLevel, StrategyType, FlipSettings } from '../types';

const now = Math.floor(Date.now() / 1000);

const mapping = [
    { id: 1, name: 'Profitable sword', members: false, limit: 1000, value: 1000, highalch: 600, lowalch: 400, icon: '', examine: '' },
    { id: 2, name: 'Stale shield', members: false, limit: 1000, value: 1000, highalch: 600, lowalch: 400, icon: '', examine: '' },
    { id: 3, name: 'Members bow', members: true, limit: 1000, value: 1000, highalch: 600, lowalch: 400, icon: '', examine: '' },
    { id: 4, name: 'Unpriced relic', members: true, limit: 0, value: 0, highalch: 0, lowalch: 0, icon: '', examine: '' },
    { id: 5, name: 'Alchable platebody', members: true, limit: 100, value: 5000, highalch: 3000, lowalch: 2000, icon: '', examine: '' },
    { id: 561, name: 'Nature rune', members: false, limit: 18000, value: 180, highalch: 108, lowalch: 72, icon: '', examine: '' },
];

const latest = {
    data: {
        1: { high: 1100, highTime: now, low: 1000, lowTime: now },
        2: { high: 1100, highTime: now - 86400, low: 1000, lowTime: now - 86400 },
        3: { high: 1100, highTime: now, low: 1000, lowTime: now },
        5: { high: 2500, highTime: now, low: 2400, lowTime: now },
        561: { high: 110, highTime: now, low: 100, lowTime: now },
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
        const body = url.endsWith('/mapping') ? mapping : url.endsWith('/latest') ? latest : volumes;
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
