import { calculateGeTax } from '../utils/tax';
import { MembershipStatus, PriceHistorySummary, WikiItemMapping, WikiLatestResponse } from '../types';
import { AveragePrice, averageSides, fetchAveragePrices, fetchItemMapping, fetchLatestPrices, realisticPrices } from './market';
import { loadHistories } from './history';

export interface InvestmentSettings {
    budget: number;
    membership: MembershipStatus;
    /** Minimum gp traded per day, so you can get in and out */
    minDailyTurnover: number;
    /** How many of the most-traded items to check history for */
    poolSize: number;
}

export interface InvestmentCandidate {
    id: number;
    name: string;
    members: boolean;
    limit: number;
    /** What buying costs now (conservative) */
    price: number;
    marketLow: number;
    marketHigh: number;
    dailyVolume: number;
    /** gp traded per day */
    dailyTurnover: number;
}

export interface InvestmentIdea extends InvestmentCandidate {
    history: PriceHistorySummary;
    /** Price it would need to recover to: the lower of the 12-month and 90-day averages */
    target: number;
    /** Gross move needed to get back to the target, as a fraction */
    upsideToAverage: number;
    /** Return if sold at the target, after tax */
    netReturnAtAverage: number;
    /** How many units the budget buys, capped at a day of buy limits */
    units: number;
    profitAtAverage: number;
    /** Combined signal: half mean reversion, half last year's seasonal move, less tax */
    signal: number;
    /** Down 30%+ over the year: more likely a lasting decline than a dip */
    declining: boolean;
    warnings: string[];
}

const DAY_OF_LIMITS = 6; // buy limits reset every 4 hours

/** Liquid, affordable items ranked by gp traded per day. */
export const selectCandidates = (
    mapping: WikiItemMapping[],
    latest: WikiLatestResponse['data'],
    day: Record<number, AveragePrice>,
    hour: Record<number, AveragePrice>,
    settings: InvestmentSettings
): InvestmentCandidate[] => {
    const out: InvestmentCandidate[] = [];
    for (const item of mapping) {
        if (!item.limit) continue;
        if (settings.membership === MembershipStatus.F2P && item.members) continue;
        const p = latest[item.id];
        const d = day[item.id];
        if (!p?.low || !p?.high || !d) continue;
        const avg = averageSides(hour[item.id], d);
        if (!avg) continue;
        const { buy } = realisticPrices(p.low, p.high, avg);
        if (settings.budget > 0 && buy > settings.budget) continue;
        const dailyVolume = (d.highPriceVolume || 0) + (d.lowPriceVolume || 0);
        const dailyTurnover = dailyVolume * ((avg.low + avg.high) / 2);
        if (dailyTurnover < settings.minDailyTurnover) continue;
        out.push({
            id: item.id, name: item.name, members: item.members, limit: item.limit,
            price: buy, marketLow: p.low, marketHigh: p.high, dailyVolume, dailyTurnover,
        });
    }
    return out.sort((a, b) => b.dailyTurnover - a.dailyTurnover).slice(0, settings.poolSize);
};

/** Turn a candidate and its 12-month history into an idea, or null if it isn't below its average. */
export const scoreInvestment = (c: InvestmentCandidate, history: PriceHistorySummary | null, budget: number): InvestmentIdea | null => {
    if (!history) return null;
    // Using the lower average means a year-long decline isn't mistaken for a dip
    const target = Math.min(history.avg12m, history.avg90d);
    if (c.price >= target) return null;

    const upsideToAverage = target / c.price - 1;
    const netReturnAtAverage = (target - calculateGeTax(target) - c.price) / c.price;
    const seasonal = history.seasonalNext30d ?? 0;
    const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
    const signal = 0.5 * clamp(upsideToAverage, 0.5) + 0.5 * clamp(seasonal, 0.5) - 0.02;

    const affordable = budget > 0 ? Math.floor(budget / c.price) : Infinity;
    const units = Math.min(affordable, c.limit * DAY_OF_LIMITS);
    const profitAtAverage = Number.isFinite(units) ? Math.floor(units * (target - calculateGeTax(target) - c.price)) : 0;

    const warnings: string[] = [];
    if (history.change30d !== null && history.change30d <= -0.2) {
        warnings.push(`Falling fast: ${(history.change30d * 100).toFixed(0)}% in 30 days`);
    }
    if (history.yearTrend !== null && history.yearTrend <= -0.3) {
        warnings.push(`Down ${Math.abs(history.yearTrend * 100).toFixed(0)}% over the year: may be a lasting decline`);
    }
    if (history.days < 300) warnings.push('Less than a year of price history');
    if (history.seasonalNext30d === null) warnings.push('No data for this time last year');
    if (netReturnAtAverage <= 0) warnings.push('Tax eats the gap to the average');

    return {
        ...c, history, target, upsideToAverage, netReturnAtAverage,
        units: Number.isFinite(units) ? units : 0, profitAtAverage, signal, warnings,
        declining: history.yearTrend !== null && history.yearTrend <= -0.3,
    };
};

export interface InvestmentScan {
    ideas: InvestmentIdea[];
    checked: number;
}

/** Full scan: pick liquid items, load a year of prices for each, keep those below their average. */
export const scanInvestments = async (
    settings: InvestmentSettings,
    onProgress?: (done: number, total: number) => void
): Promise<InvestmentScan> => {
    const [mapping, latest, day, hour] = await Promise.all([
        fetchItemMapping(), fetchLatestPrices(), fetchAveragePrices('24h'), fetchAveragePrices('1h'),
    ]);
    const candidates = selectCandidates(mapping, latest.data, day, hour, settings);
    const histories = await loadHistories(candidates, 6, onProgress);
    const ideas = candidates
        .map(c => scoreInvestment(c, histories.get(c.id) ?? null, settings.budget))
        .filter((i): i is InvestmentIdea => i !== null && i.netReturnAtAverage > 0)
        .sort((a, b) => b.signal - a.signal);
    return { ideas, checked: candidates.length };
};
