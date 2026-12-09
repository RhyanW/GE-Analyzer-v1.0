import { beforeEach, describe, expect, it } from 'vitest';
import { stubBrowser } from '../test/browserStubs';
import { addAlert, getAlerts, getFlipHistory, importFlips, isAlertTriggered, markTrackedFlipSold, trackedFlipStats } from './alerts';
import { AlertCategory, AlertType, CompletedFlip } from '../types';

beforeEach(() => { stubBrowser(); });

const flip = (over: Partial<CompletedFlip>): CompletedFlip => ({
    id: 4151, name: 'Abyssal whip', purchasePrice: 1000, sellPrice: 1100, quantity: 10, profit: 780, roi: 7.8, timestamp: 1_700_000_000_000, ...over,
});

describe('isAlertTriggered', () => {
    const base = { alertType: AlertType.PROFIT, targetPrice: 100 };
    it('fires above or below the target', () => {
        expect(isAlertTriggered({ ...base, condition: 'above' }, 100)).toBe(true);
        expect(isAlertTriggered({ ...base, condition: 'above' }, 99)).toBe(false);
        expect(isAlertTriggered({ ...base, condition: 'below' }, 100)).toBe(true);
        expect(isAlertTriggered({ ...base, condition: 'below' }, 101)).toBe(false);
    });
    it('fires a stop loss when the price falls to it, whatever the condition says', () => {
        expect(isAlertTriggered({ alertType: AlertType.STOP_LOSS, condition: 'above', targetPrice: 100 }, 90)).toBe(true);
        expect(isAlertTriggered({ alertType: AlertType.STOP_LOSS, condition: 'above', targetPrice: 100 }, 110)).toBe(false);
    });
});

describe('tracked buys', () => {
    const tracked = { isTrackingFlip: true, purchasePrice: 1000, quantity: 10 };

    it('values a tracked buy after GE tax', () => {
        // 2% of 1,100 is 22
        expect(trackedFlipStats(tracked, 1100)).toMatchObject({ current: 1100, totalProfit: 780 });
        expect(trackedFlipStats(tracked, null)).toBeNull();
        expect(trackedFlipStats({ ...tracked, isTrackingFlip: false }, 1100)).toBeNull();
    });

    it('moves a sold buy from alerts to the ledger', () => {
        addAlert({
            id: 4151, name: 'Abyssal whip', targetPrice: 1200, initialPrice: 1000, priceType: 'sell', condition: 'above',
            alertType: AlertType.PROFIT, category: AlertCategory.FLIPPING, ...tracked,
        });
        expect(markTrackedFlipSold(getAlerts()[0], 1100)).toBe(true);
        expect(getAlerts()).toEqual([]);
        expect(getFlipHistory()).toMatchObject([{ id: 4151, sellPrice: 1100, quantity: 10, profit: 780 }]);
    });
});

describe('importFlips', () => {
    it('skips flips already in the ledger and separates clashing timestamps', () => {
        expect(importFlips([flip({}), flip({ id: 2, timestamp: 1_700_000_000_000 })])).toBe(2);
        const stamps = getFlipHistory().map(f => f.timestamp);
        expect(new Set(stamps).size).toBe(2);

        // The same flips again add nothing
        expect(importFlips([flip({}), flip({ id: 2 })])).toBe(0);
        expect(getFlipHistory()).toHaveLength(2);
    });

    it('keeps the ledger newest first', () => {
        importFlips([flip({ timestamp: 1 }), flip({ id: 3, timestamp: 3 }), flip({ id: 2, timestamp: 2 })]);
        expect(getFlipHistory().map(f => f.timestamp)).toEqual([3, 2, 1]);
    });
});
