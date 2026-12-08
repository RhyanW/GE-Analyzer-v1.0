import { MembershipStatus, WikiItemMapping, WikiLatestResponse } from '../types';
import { AveragePrice, fetchAveragePrices, fetchItemMapping, fetchLatestPrices } from './market';

export interface MoverSettings {
    membership: MembershipStatus;
    /** Ignore items cheaper than this (tiny prices swing by whole percents on 1 gp) */
    minPrice: number;
    /** Trades needed in the last hour for the move to count */
    minHourlyTrades: number;
}

export interface Mover {
    id: number;
    name: string;
    members: boolean;
    limit: number;
    /** Average mid price over the last 24 hours */
    dayPrice: number;
    /** Average mid price over the last hour */
    hourPrice: number;
    /** Latest trade mid price */
    latestPrice: number | null;
    /** Last hour versus the 24-hour average, as a fraction */
    change: number;
    hourTrades: number;
    /** Last hour's trades relative to a normal hour (24h volume / 24) */
    volumeRatio: number;
    dailyTurnover: number;
}

/** Mid price from an average, using whichever sides traded. */
export const midOf = (a: Pick<AveragePrice, 'avgHighPrice' | 'avgLowPrice'> | undefined): number | null => {
    if (!a) return null;
    const sides = [a.avgHighPrice, a.avgLowPrice].filter((v): v is number => typeof v === 'number' && v > 0);
    return sides.length ? sides.reduce((x, y) => x + y, 0) / sides.length : null;
};

const MIN_SIDE_TRADES = 5;

/** Change in one side of the market (instant buys or instant sells), or null without enough trades. */
const sideChange = (h: AveragePrice, d: AveragePrice, price: 'avgHighPrice' | 'avgLowPrice', volume: 'highPriceVolume' | 'lowPriceVolume') => {
    const now = h[price];
    const before = d[price];
    if (!now || !before || (h[volume] || 0) < MIN_SIDE_TRADES) return null;
    return now / before - 1;
};

/**
 * Items whose last hour traded well away from their 24-hour average. Each side of the market is
 * compared with itself, both must move the same way, and the smaller of the two moves is reported,
 * so a handful of odd trades on one side can't fake a crash or spike.
 */
export const computeMovers = (
    mapping: WikiItemMapping[],
    latest: WikiLatestResponse['data'],
    day: Record<number, AveragePrice>,
    hour: Record<number, AveragePrice>,
    settings: MoverSettings
): Mover[] => {
    const out: Mover[] = [];
    for (const item of mapping) {
        if (settings.membership === MembershipStatus.F2P && item.members) continue;
        const d = day[item.id];
        const h = hour[item.id];
        if (!d || !h) continue;
        const dayPrice = midOf(d);
        const hourPrice = midOf(h);
        if (!dayPrice || !hourPrice || dayPrice < settings.minPrice) continue;

        const hourTrades = (h.highPriceVolume || 0) + (h.lowPriceVolume || 0);
        const dayTrades = (d.highPriceVolume || 0) + (d.lowPriceVolume || 0);
        if (hourTrades < settings.minHourlyTrades || dayTrades < 24) continue;

        const high = sideChange(h, d, 'avgHighPrice', 'highPriceVolume');
        const low = sideChange(h, d, 'avgLowPrice', 'lowPriceVolume');
        if (high === null || low === null || Math.sign(high) !== Math.sign(low)) continue;
        const change = Math.abs(high) < Math.abs(low) ? high : low;

        const p = latest[item.id];
        const latestSides = [p?.high, p?.low].filter((v): v is number => typeof v === 'number' && v > 0);
        out.push({
            id: item.id, name: item.name, members: item.members, limit: item.limit ?? 0,
            dayPrice, hourPrice,
            latestPrice: latestSides.length ? latestSides.reduce((x, y) => x + y, 0) / latestSides.length : null,
            change,
            hourTrades,
            volumeRatio: hourTrades / (dayTrades / 24),
            dailyTurnover: dayTrades * dayPrice,
        });
    }
    return out;
};

export const fetchMovers = async (settings: MoverSettings) => {
    const [mapping, latest, day, hour] = await Promise.all([
        fetchItemMapping(), fetchLatestPrices(), fetchAveragePrices('24h'), fetchAveragePrices('1h'),
    ]);
    const movers = computeMovers(mapping, latest.data, day, hour, settings);
    return {
        crashes: movers.filter(m => m.change < 0).sort((a, b) => a.change - b.change),
        spikes: movers.filter(m => m.change > 0).sort((a, b) => b.change - a.change),
        scanned: movers.length,
    };
};
