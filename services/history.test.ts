import { describe, expect, it } from 'vitest';
import { DailyPoint, describeHistory, summarizeHistory } from './history';

const DAY = 86400;
const NOW = Date.UTC(2026, 11, 8) / 1000;

/** One point per day for the last 365 days, priced by `priceAt(daysAgo)`. */
const series = (priceAt: (daysAgo: number) => number): DailyPoint[] =>
    Array.from({ length: 365 }, (_, i) => {
        const daysAgo = 365 - i;
        const p = priceAt(daysAgo);
        return { timestamp: NOW - daysAgo * DAY, avgHighPrice: p + 10, avgLowPrice: p - 10 };
    });

describe('summarizeHistory', () => {
    it('returns null for missing or short history', () => {
        expect(summarizeHistory(undefined, NOW)).toBeNull();
        expect(summarizeHistory({ not: 'an array' }, NOW)).toBeNull();
        expect(summarizeHistory(series(() => 100).slice(-30), NOW)).toBeNull();
    });

    it('places a price at the bottom of a rising year near the 12-month low', () => {
        const h = summarizeHistory(series(d => 1000 + (365 - d) * 10), NOW, 1000)!;
        expect(h.low12m).toBe(1000);
        expect(h.position).toBeLessThan(0.05);
        expect(describeHistory(h).position.tone).toBe('good');
    });

    it('computes 30 and 90 day changes against the live price', () => {
        const h = summarizeHistory(series(() => 1000), NOW, 1100)!;
        expect(h.change30d).toBeCloseTo(0.1);
        expect(h.change90d).toBeCloseTo(0.1);
        expect(h.position).toBe(1);
    });

    it("reads last year's move over the coming 30 days", () => {
        // Price doubled between 365 and 335 days ago, flat otherwise
        const h = summarizeHistory(series(d => (d > 335 ? 1000 : 2000)), NOW)!;
        expect(h.seasonalNext30d).toBeCloseTo(1, 1);
        expect(describeHistory(h).seasonal?.tone).toBe('good');
    });

    it('averages prices per calendar month and ignores days without trades', () => {
        const pts = series(() => 500);
        pts[100] = { timestamp: pts[100].timestamp, avgHighPrice: null, avgLowPrice: null };
        const h = summarizeHistory(pts, NOW)!;
        expect(h.days).toBe(364);
        expect(h.monthly.every(m => m === 500)).toBe(true);
        expect(h.weekly.length).toBe(52);
    });
});
