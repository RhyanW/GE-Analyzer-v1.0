import { describe, expect, it } from 'vitest';
import { NO_FILTERS, paramsToScan, scanToParams } from './scanLink';
import { filterAndSort } from '../components/results/sorting';
import { friendlyMessage } from '../services/http';
import { samePlayer } from '../context/PlayerContext';
import { MembershipStatus, ParsedItem, RiskLevel } from '../types';

describe('scan links', () => {
    const scan = {
        budget: '25m', membership: MembershipStatus.F2P, risk: RiskLevel.HIGH, resultCount: 50,
        filters: { ...NO_FILTERS, minProfit: '1k', minVolume: '500' }, itemName: 'Abyssal whip', itemExact: true,
    };

    it('round-trips every setting through the URL', () => {
        const params = scanToParams(scan);
        expect(params.toString()).toContain('budget=25m');
        expect(paramsToScan(new URLSearchParams(params.toString()))).toEqual(scan);
    });

    it('leaves out empty filters and items', () => {
        const params = scanToParams({ ...scan, itemName: '', itemExact: false, filters: NO_FILTERS });
        expect([...params.keys()].sort()).toEqual(['budget', 'members', 'n', 'risk']);
    });

    it('ignores URLs without a usable budget and repairs bad values', () => {
        expect(paramsToScan(new URLSearchParams(''))).toBeNull();
        expect(paramsToScan(new URLSearchParams('budget=abc'))).toBeNull();
        const s = paramsToScan(new URLSearchParams('budget=10m&members=xyz&risk=nope&n=9999'))!;
        expect(s.membership).toBe(MembershipStatus.P2P);
        expect(s.risk).toBe(RiskLevel.MEDIUM);
        expect(s.resultCount).toBe(100);
    });
});

describe('result sorting', () => {
    const item = (id: number, over: Partial<ParsedItem>): ParsedItem =>
        ({ id, name: `Item ${id}`, buy: 100, sell: 120, profit: 10, limit: 100, volume: 1000, marketLow: 100, marketHigh: 120, ...over }) as ParsedItem;
    const items = [
        item(1, { profit: 50, limit: 10 }),
        item(2, { profit: 5, limit: -1 }),
        item(3, { profit: 50, limit: 1000, name: 'Alpha' }),
        item(4, { profit: -2, limit: 100 }),
    ];
    const ids = (list: ParsedItem[]) => list.map(i => i.id);

    it('keeps the scan order for "recommended"', () => {
        expect(ids(filterAndSort(items, { minLimit: 0, minProfit: '' }, [{ field: 'recommended', desc: true }]))).toEqual([1, 2, 3, 4]);
    });

    it('sorts by several fields in turn', () => {
        const sorted = filterAndSort(items, { minLimit: 0, minProfit: '' }, [{ field: 'profit', desc: true }, { field: 'limit', desc: true }]);
        expect(ids(sorted)).toEqual([3, 1, 2, 4]);
    });

    it('treats unlimited buy limits as the largest and passes them through the limit filter', () => {
        expect(ids(filterAndSort(items, { minLimit: 0, minProfit: '' }, [{ field: 'limit', desc: true }]))[0]).toBe(2);
        expect(ids(filterAndSort(items, { minLimit: 500, minProfit: '' }, [{ field: 'recommended', desc: true }]))).toEqual([2, 3]);
    });

    it('filters on minimum profit and sorts names alphabetically', () => {
        expect(ids(filterAndSort(items, { minLimit: 0, minProfit: 10 }, [{ field: 'name', desc: false }]))).toEqual([3, 1]);
    });

    it('puts items without history last either way', () => {
        const withHistory = [item(1, {}), item(2, { history: { position: 0.2 } as any }), item(3, { history: { position: 0.9 } as any })];
        expect(ids(filterAndSort(withHistory, { minLimit: 0, minProfit: '' }, [{ field: 'yearPosition', desc: true }]))).toEqual([3, 2, 1]);
        expect(ids(filterAndSort(withHistory, { minLimit: 0, minProfit: '' }, [{ field: 'yearPosition', desc: false }]))).toEqual([2, 3, 1]);
    });
});

describe('friendly error messages', () => {
    it('explains rate limits, outages and connection problems', () => {
        expect(friendlyMessage('wom', 429)).toMatch(/Wise Old Man is limiting/);
        expect(friendlyMessage('prices', 503)).toMatch(/OSRS Wiki prices is having problems.*503/);
        expect(friendlyMessage('wiki', null)).toMatch(/Couldn't reach the OSRS Wiki|Couldn't reach OSRS Wiki/);
    });
});

describe('samePlayer', () => {
    it('ignores case, spaces, underscores and hyphens like the hiscores do', () => {
        expect(samePlayer('Lynx Titan', 'lynx_titan')).toBe(true);
        expect(samePlayer(' Zezima ', 'zezima')).toBe(true);
        expect(samePlayer('Zezima', 'Zezima2')).toBe(false);
        expect(samePlayer('', null)).toBe(true);
    });
});
