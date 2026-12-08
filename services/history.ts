import { fetchJson } from './http';
import { ParsedItem, PriceHistorySummary } from '../types';

const TIMESERIES_URL = 'https://prices.runescape.wiki/api/v1/osrs/timeseries?timestep=24h&id=';
const DAY = 86400;
const CACHE_TTL_MS = 60 * 60 * 1000; // daily data, an hour is plenty
const MIN_DAYS = 60;

export interface DailyPoint {
    timestamp: number;
    avgHighPrice: number | null;
    avgLowPrice: number | null;
}

const midPrice = (p: DailyPoint): number | null => {
    const sides = [p.avgHighPrice, p.avgLowPrice].filter((v): v is number => typeof v === 'number' && v > 0);
    return sides.length ? sides.reduce((a, b) => a + b, 0) / sides.length : null;
};

/** Mid price on the day nearest `target`, if one lies within `tolerance` seconds. */
const priceNear = (days: Array<{ t: number; price: number }>, target: number, tolerance = 5 * DAY): number | null => {
    let best: { t: number; price: number } | null = null;
    for (const d of days) {
        if (!best || Math.abs(d.t - target) < Math.abs(best.t - target)) best = d;
    }
    return best && Math.abs(best.t - target) <= tolerance ? best.price : null;
};

const change = (from: number | null, to: number): number | null => (from && from > 0 ? to / from - 1 : null);

/**
 * Summarise up to a year of daily Wiki prices.
 * `currentPrice` (e.g. the live mid price) overrides the last daily close when given.
 * Returns null when there is too little history to say anything useful.
 */
export const summarizeHistory = (
    points: DailyPoint[] | unknown,
    nowSec = Math.floor(Date.now() / 1000),
    currentPrice?: number
): PriceHistorySummary | null => {
    if (!Array.isArray(points)) return null;
    const days = (points as DailyPoint[])
        .map(p => ({ t: p.timestamp, price: midPrice(p) }))
        .filter((d): d is { t: number; price: number } => d.price !== null && d.t > nowSec - 366 * DAY)
        .sort((a, b) => a.t - b.t);
    if (days.length < MIN_DAYS) return null;

    const prices = days.map(d => d.price);
    const current = currentPrice && currentPrice > 0 ? currentPrice : prices[prices.length - 1];
    const below = prices.filter(p => p < current).length;

    // Seasonality: what happened over the coming 30 days, one year ago
    const yearAgo = priceNear(days, nowSec - 365 * DAY);
    const yearAgoPlus30 = priceNear(days, nowSec - 335 * DAY);
    const seasonalNext30d = yearAgo && yearAgoPlus30 ? yearAgoPlus30 / yearAgo - 1 : null;

    const monthSums = Array.from({ length: 12 }, () => ({ sum: 0, n: 0 }));
    for (const d of days) {
        const m = new Date(d.t * 1000).getUTCMonth();
        monthSums[m].sum += d.price;
        monthSums[m].n++;
    }

    const recent = days.filter(d => d.t >= nowSec - 90 * DAY).map(d => d.price);
    const avg90d = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : prices.reduce((a, b) => a + b, 0) / prices.length;

    const weekly: number[] = [];
    for (let i = 0; i < days.length; i += 7) {
        const chunk = prices.slice(i, i + 7);
        weekly.push(chunk.reduce((a, b) => a + b, 0) / chunk.length);
    }

    return {
        current,
        low12m: Math.min(...prices),
        high12m: Math.max(...prices),
        avg12m: prices.reduce((a, b) => a + b, 0) / prices.length,
        avg90d,
        position: below / prices.length,
        change30d: change(priceNear(days, nowSec - 30 * DAY), current),
        change90d: change(priceNear(days, nowSec - 90 * DAY), current),
        seasonalNext30d,
        monthly: monthSums.map(m => (m.n ? m.sum / m.n : null)),
        weekly,
        yearTrend: weekly.length >= 8
            ? weekly.slice(-4).reduce((a, b) => a + b, 0) / weekly.slice(0, 4).reduce((a, b) => a + b, 0) - 1
            : null,
        days: days.length,
    };
};

const cache = new Map<number, { at: number; points: DailyPoint[] }>();

export const fetchDailyHistory = async (id: number): Promise<DailyPoint[]> => {
    const hit = cache.get(id);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.points;
    const res = await fetchJson<{ data: DailyPoint[] }>(TIMESERIES_URL + id);
    const points = Array.isArray(res?.data) ? res.data : [];
    cache.set(id, { at: Date.now(), points });
    return points;
};

/** Short, plain-English reads of a history summary, for badges and tooltips. */
export const describeHistory = (h: PriceHistorySummary) => {
    const pct = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(0)}%`;
    return {
        position:
            h.position <= 0.2 ? { label: 'Near 12-mo low', tone: 'good' as const }
                : h.position >= 0.8 ? { label: 'Near 12-mo high', tone: 'bad' as const }
                    : { label: 'Mid 12-mo range', tone: 'neutral' as const },
        seasonal:
            h.seasonalNext30d === null ? null
                : h.seasonalNext30d >= 0.05 ? { label: `Rose ${pct(h.seasonalNext30d)} this time last year`, tone: 'good' as const }
                    : h.seasonalNext30d <= -0.05 ? { label: `Fell ${pct(h.seasonalNext30d)} this time last year`, tone: 'bad' as const }
                        : { label: `Flat this time last year (${pct(h.seasonalNext30d)})`, tone: 'neutral' as const },
        pct,
    };
};

/**
 * Load 12-month history for each item (a few at a time, to be gentle on the Wiki API).
 * Items whose history can't be loaded get `history: null`.
 */
export const loadHistories = async (
    items: Array<Pick<ParsedItem, 'id' | 'marketLow' | 'marketHigh'>>,
    concurrency = 6,
    onProgress?: (done: number, total: number) => void
): Promise<Map<number, PriceHistorySummary | null>> => {
    const out = new Map<number, PriceHistorySummary | null>();
    const queue = [...items];
    const worker = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
            try {
                const live = item.marketLow && item.marketHigh ? (item.marketLow + item.marketHigh) / 2 : undefined;
                out.set(item.id, summarizeHistory(await fetchDailyHistory(item.id), undefined, live));
            } catch {
                out.set(item.id, null);
            }
            onProgress?.(out.size, items.length);
        }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
    return out;
};
