import { fetchJson, HttpError } from "./http";
import { calculateGeTax } from "../utils/tax";
import { FlipSettings, MarketResponseData, ParsedItem, StrategyType, WikiItemMapping, WikiLatestResponse, MembershipStatus, RiskLevel } from "../types";


const MAPPING_URL = 'https://prices.runescape.wiki/api/v1/osrs/mapping';
const LATEST_PRICES_URL = 'https://prices.runescape.wiki/api/v1/osrs/latest';
const VOLUME_24H_URL = 'https://prices.runescape.wiki/api/v1/osrs/24h';
const AVERAGE_1H_URL = 'https://prices.runescape.wiki/api/v1/osrs/1h';
const NATURE_RUNE_ID = 561;

/**
 * One shared cache for the Wiki price endpoints, so moving between tools reuses what was
 * just downloaded instead of fetching the same 4,000-item lists again. Concurrent callers
 * share one request. `maxAgeMs: 0` forces a fresh download (the refresh button).
 */
interface CacheEntry<T> { at: number; value?: T; pending?: Promise<T> }
const cache = new Map<string, CacheEntry<unknown>>();

const LATEST_TTL = 60_000; // the Wiki updates latest prices about once a minute
const AVERAGE_TTL = 4 * 60_000; // 1h/24h averages move slowly; under the 5-minute auto-refresh

const cached = <T,>(key: string, ttl: number, load: () => Promise<T>, maxAgeMs = ttl): Promise<T> => {
  const hit = cache.get(key) as CacheEntry<T> | undefined;
  if (hit?.pending) return hit.pending;
  if (hit?.value !== undefined && Date.now() - hit.at < maxAgeMs) return Promise.resolve(hit.value);
  const pending = load().then(
    value => { cache.set(key, { at: Date.now(), value }); if (key === 'latest') notifyPrices(); return value; },
    err => {
      // Keep serving the last good copy if there is one; the status indicator shows the failure
      if (hit?.value !== undefined) { cache.set(key, { at: hit.at, value: hit.value }); return hit.value; }
      cache.delete(key);
      throw err;
    },
  );
  cache.set(key, { at: hit?.at ?? 0, value: hit?.value, pending });
  return pending;
};

// ---- Freshness: when the latest prices were downloaded, for the header indicator ----

const priceListeners = new Set<() => void>();
const notifyPrices = () => priceListeners.forEach(l => l());

/** When the shared latest prices were last downloaded (ms), or null if never. */
export const getPricesUpdatedAt = (): number | null => {
  const e = cache.get('latest');
  return e?.value !== undefined ? e.at : null;
};
export const subscribePrices = (listener: () => void) => {
  priceListeners.add(listener);
  return () => { priceListeners.delete(listener); };
};

/** Download fresh prices now and let every listening page update. */
export const refreshPrices = () =>
  Promise.all([
    fetchLatestPrices({ maxAgeMs: 0 }),
    cachedAverages('1h', 0),
    cachedAverages('24h', 0),
  ]).then(() => undefined);

/**
 * Fetches static item data (IDs, names, limits, alch values)
 */
export const fetchItemMapping = (): Promise<WikiItemMapping[]> =>
  cached('mapping', Infinity, () => fetchJson<WikiItemMapping[]>(MAPPING_URL)).catch(err => {
    console.error("Mapping fetch error:", err);
    throw new Error(err instanceof HttpError ? err.message : "Could not load the OSRS item database.");
  });

/**
 * Fetches real-time buy/sell prices (cached for a minute and shared by every page)
 */
export const fetchLatestPrices = ({ maxAgeMs = LATEST_TTL } = {}): Promise<WikiLatestResponse> =>
  cached('latest', LATEST_TTL, () => fetchJson<WikiLatestResponse>(LATEST_PRICES_URL), maxAgeMs).catch(err => {
    console.error("Price fetch error:", err);
    throw new Error(err instanceof HttpError ? err.message : "Could not load real-time prices.");
  });

/**
 * Fetches 1h or 24h averages. Returns empty data on failure (not cached) so a scan can
 * still run on latest prices alone.
 */
const cachedAverages = (window: '1h' | '24h', maxAgeMs?: number): Promise<any> =>
  cached(`avg:${window}`, AVERAGE_TTL, () => fetchJson(window === '1h' ? AVERAGE_1H_URL : VOLUME_24H_URL), maxAgeMs)
    .catch(error => {
      console.error(`Average price fetch error (${window}):`, error);
      return { data: {} };
    });

/** Wiki average prices and volumes per item id, over the last hour or 24 hours. */
export interface AveragePrice { avgHighPrice: number | null; highPriceVolume: number; avgLowPrice: number | null; lowPriceVolume: number }
export const fetchAveragePrices = async (window: '1h' | '24h'): Promise<Record<number, AveragePrice>> =>
  (await cachedAverages(window)).data ?? {};

type AverageSides = { low: number; high: number };

/** An average from fewer trades than this is treated as a one-off */
const MIN_TRADES = 5;

/**
 * Average price for each side of the market: the last hour if enough trades happened,
 * otherwise the last 24h. Returns null unless both sides have a usable average.
 */
export const averageSides = (hour: any, day: any): AverageSides | null => {
  const side = (price: 'avgLowPrice' | 'avgHighPrice', volume: 'lowPriceVolume' | 'highPriceVolume') => {
    for (const d of [hour, day]) {
      if (d && d[price] > 0 && (d[volume] ?? 0) >= MIN_TRADES) return d[price] as number;
    }
    return null;
  };
  const low = side('avgLowPrice', 'lowPriceVolume');
  const high = side('avgHighPrice', 'highPriceVolume');
  return low !== null && high !== null ? { low, high } : null;
};

/**
 * Prices you can realistically trade at. The latest trade on each side can be a one-off,
 * so pay the higher of the latest and the average buy price, and expect the lower of the
 * latest and the average sell price.
 */
export const realisticPrices = (latestLow: number, latestHigh: number, avg: AverageSides | null) =>
  avg
    ? { buy: Math.max(latestLow, Math.round(avg.low)), sell: Math.min(latestHigh, Math.round(avg.high)), basis: 'average' as const }
    : { buy: latestLow, sell: latestHigh, basis: 'latest' as const };

/**
 * Core Algorithm
 */
/**
 * Item name search. Commas separate alternatives ("whip, godsword"); within one, every word must
 * appear in the name, in any order ("rune plate" matches "Rune platebody").
 */
export const matchesItemQuery = (name: string, query: string): boolean => {
  const lower = name.toLowerCase();
  return query
    .toLowerCase()
    .split(',')
    .map(t => t.trim().split(/\s+/).filter(Boolean))
    .filter(words => words.length > 0)
    .some(words => words.every(w => lower.includes(w)));
};

/** Best matches first: exact, then prefix, then a word starting with it, then anywhere. */
export const rankItemMatches = <T extends { name: string }>(items: T[], query: string, limit = 8): T[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const name = item.name.toLowerCase();
    let score: number;
    if (name === q) score = 0;
    else if (name.startsWith(q)) score = 1;
    else if (name.includes(' ' + q) || name.includes('(' + q)) score = 2;
    else if (name.includes(q)) score = 3;
    else if (matchesItemQuery(name, q)) score = 4;
    else continue;
    scored.push({ item, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.item.name.length - b.item.name.length || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map(s => s.item);
};

export const analyzeMarket = async (settings: FlipSettings): Promise<MarketResponseData> => {
  const [mapping, pricesData, volumeData, hourData] = await Promise.all([
    fetchItemMapping(),
    fetchLatestPrices(),
    cachedAverages('24h'),
    cachedAverages('1h')
  ]);
  const prices = pricesData.data;
  const volumes = volumeData.data;
  const hourly = hourData.data ?? {};

  // 1. Determine Nature Rune Price (for Alch)
  const natureRunePrice = prices[NATURE_RUNE_ID]?.low || 200; // Fallback if api fails

  const candidates: ParsedItem[] = [];

  // 2. Filter & Calculate
  for (const item of mapping) {
    // Filter: item name (check first for efficiency)
    const query = settings.itemName?.trim() ?? '';
    if (query) {
      if (settings.itemExact ? item.name.toLowerCase() !== query.toLowerCase() : !matchesItemQuery(item.name, query)) continue;
    }

    const priceData = prices[item.id];

    // Searching by name shows matches even when they aren't profitable right now
    const isSpecificItemSearch = query !== '';

    // Basic Validity Checks

    // If we have no price data...
    if (!priceData) {
      // If we are searching for a specific item, we still want to show it, possibly with guide prices or 0s.
      if (isSpecificItemSearch) {
        // Mock price data so we can proceed with 0s
        // We'll handle the display of "0" or "Unknown" in the UI later based on these values
      } else {
        continue; // No trade data, and not searching specific file -> skip
      }
    }

    // Prepare prices (use Guide Price as fallback if no real trade data and searching)
    const currentBuyPrice = priceData ? priceData.low : (isSpecificItemSearch ? item.value ?? 0 : 0);
    const currentSellPrice = priceData ? priceData.high : (isSpecificItemSearch ? item.value ?? 0 : 0);

    // Unknown limit usually means untradeable or obscure, strictly enforce unless searching
    if (!isSpecificItemSearch && !item.limit) continue;

    // Filter: Price Age (Data Freshness)
    // Ignore prices older than 12 hours unless searching
    const now = Math.floor(Date.now() / 1000);
    const MAX_AGE = 43200; // 12 hours

    // If not searching, strictly enforce data freshness
    if (!isSpecificItemSearch && priceData) {
      if (!priceData.highTime || !priceData.lowTime) continue;
      if ((now - priceData.highTime > MAX_AGE) || (now - priceData.lowTime > MAX_AGE)) continue;
    }

    // Strategy Logic
    let buyPrice = 0;
    let sellPrice = 0;
    let profit = 0;
    let roi = 0;

    // Filter: Membership
    if (settings.membership === MembershipStatus.F2P && item.members) continue;

    // Filter: Budget (Must be able to buy at least 1)
    // We use 'high' as buy price for instant buying, 'low' for patient buying.
    // Conservative estimate: Buy at 'low' (ask), Sell at 'high' (bid)

    if (isSpecificItemSearch && (!currentBuyPrice || !currentSellPrice)) {
      // Item exists but has no price (and guide price wasn't helpful or we want to show it anyway)
      // Allow it to proceed with 0s to show up as "Inactive"
    } else if (!currentBuyPrice || !currentSellPrice) {
      continue;
    }
    // Skip budget check if budget is 0 or if searching for a specific item
    if (!isSpecificItemSearch && settings.budget > 0 && currentBuyPrice > settings.budget) continue;

    const avg = priceData ? averageSides(hourly[item.id], volumes[item.id]) : null;
    // Without any recent averages a margin can't be checked, so only High risk shows it
    if (!isSpecificItemSearch && !avg && settings.risk !== RiskLevel.HIGH) continue;
    const realistic = realisticPrices(currentBuyPrice, currentSellPrice, avg);

    if (settings.strategy === StrategyType.HIGH_ALCH) {
      if (!item.highalch) continue;

      // Alchers insta-buy, so pay the higher of the latest and average insta-buy price
      buyPrice = avg ? Math.max(currentSellPrice, Math.round(avg.high)) : currentSellPrice;
      sellPrice = item.highalch;

      const cost = buyPrice + natureRunePrice;
      profit = sellPrice - cost;
      roi = cost > 0 ? (profit / cost) * 100 : 0;

    } else {
      // FLIPPING STRATEGY
      buyPrice = realistic.buy;
      sellPrice = realistic.sell;

      const tax = calculateGeTax(sellPrice);

      profit = (sellPrice - buyPrice) - tax;
      roi = buyPrice > 0 ? (profit / buyPrice) * 100 : 0;

      // Filter: Suspicious Spread (Scam/Manipulation Protection)
      // If sell price is > 3x buy price, it's likely a scam or dead item
      if (!isSpecificItemSearch && sellPrice > buyPrice * 3) continue;
    }

    // Filter: Minimum Profit (Allow unprofitable items if specifically searching)
    if (!isSpecificItemSearch && profit <= 0) continue;

    // Filter: Minimum ROI (relaxed for specific item searches)
    // Ignore items with < 0.5% ROI (unless High Alch, where volume matters more)
    if (!isSpecificItemSearch && settings.strategy === StrategyType.FLIPPING && roi < 0.5) continue;

    // Get Volume
    const volData = volumes[item.id];
    const volumeHigh = volData ? volData.highPriceVolume : 0;
    const volumeLow = volData ? volData.lowPriceVolume : 0;
    const volume24h = volumeHigh + volumeLow;

    // Filter: Risk Appetite Logic
    // Using composite factors: GE Limit, 24h Volume, and ROI Volatility
    if (!isSpecificItemSearch && settings.strategy === StrategyType.FLIPPING) {
      if (settings.risk === RiskLevel.LOW) {
        // Low Risk: High Liquidity, Stable Margins
        // 1. Must be liquid: Limit >= 500 AND Volume >= 2000
        const isLiquid = (item.limit ?? 0) >= 500 && volume24h >= 2000;
        // 2. Must not be too volatile: ROI <= 5% (Prevent accidentally buying into massive crashes/spikes)
        const isStable = roi <= 5;

        if (!isLiquid || !isStable) continue;
      }
      else if (settings.risk === RiskLevel.MEDIUM) {
        // Medium Risk: Moderate Liquidity
        // Limit >= 50 AND Volume >= 500
        const isModeratelyLiquid = (item.limit ?? 0) >= 50 && volume24h >= 500;

        if (!isModeratelyLiquid) continue;
      }
      // High Risk: Accepts anything (Illiquid, High Volatility)
    }

    // Filters chosen in the form. An exact item pick always shows, so its numbers can be checked.
    if (!settings.itemExact) {
      if (settings.minProfit && profit < settings.minProfit) continue;
      if (settings.minRoi && roi < settings.minRoi) continue;
      if (settings.maxPrice && buyPrice > settings.maxPrice) continue;
      if (settings.minVolume && volume24h < settings.minVolume) continue;
      if (settings.minLimit && (item.limit ?? 0) < settings.minLimit) continue;
    }

    // Calculate Hourly Profit
    const buyRate = volumeLow / 24;
    const sellRate = volumeHigh / 24;

    // We are limited by the slower of the two rates (buying or selling)
    // Competition Factor: We assume we can realistically capture ~30% of the market volume
    // This accounts for other flippers and players outbidding us
    const competitionFactor = 0.3;
    const effectiveRate = Math.min(buyRate, sellRate) * competitionFactor;

    // We are also limited by the GE limit (per 4 hours, so limit/4 per hour)
    const geLimitHourly = item.limit && item.limit > 0 ? item.limit / 4 : effectiveRate;

    // Budget Constraint: How many can we afford to buy?
    // If budget is 0 (no limit set), maxBuyable is Infinity
    const maxBuyableTotal = settings.budget > 0 && buyPrice > 0 ? Math.floor(settings.budget / buyPrice) : Infinity;

    // Effective Hourly Limit: Min of (Market Rate, GE Limit, Budget Capacity)
    // We assume you can turn over your budget once per hour as a baseline for "Hourly Profit"
    // This prevents showing 100M/hr profit on a 10M budget
    const actualHourlyRate = Math.min(effectiveRate, geLimitHourly, maxBuyableTotal);

    const hourlyProfit = Number.isFinite(actualHourlyRate) ? profit * actualHourlyRate : 0;

    // Potential Profit per 4h window (capped by budget)
    // Items with no known limit and no budget cap have no meaningful upper bound, so report 0
    const effectiveLimit = (!item.limit) ? Infinity : item.limit;
    const maxUnits = Math.min(effectiveLimit, maxBuyableTotal);
    const potentialProfit = Number.isFinite(maxUnits) ? profit * maxUnits : 0;

    // Add to candidates
    candidates.push({
      id: item.id,
      name: item.name,
      buy: buyPrice,
      sell: sellPrice,
      profit: Math.floor(profit),
      limit: item.limit ?? -1, // -1 indicates Unlimited/Unknown
      roi: roi,
      potentialProfit: potentialProfit,
      volume: volume24h,
      volumeHigh,
      volumeLow,
      hourlyProfit,
      buyRate,
      sellRate,
      guidePrice: item.value, // Wiki mapping provides this as 'value'
      marketLow: currentBuyPrice,
      marketHigh: currentSellPrice,
      priceBasis: realistic.basis,
      trend: calculateTrend(currentBuyPrice, currentSellPrice, volData),
      description: generateDescription(item, profit, roi, settings.strategy, volume24h)
    });
  }

  // 3. Sort Results
  // Sort by Hourly Profit for robustness, falling back to potential profit
  candidates.sort((a, b) => (b.hourlyProfit || 0) - (a.hourlyProfit || 0));

  // 4. Slice to result count
  const topResults = candidates.slice(0, settings.resultCount);

  // 5. Generate Text Summary
  const isSearch = !!settings.itemName && settings.itemName.trim() !== "";
  const summary = isSearch
    ? `Analyzed ${mapping.length.toLocaleString()} items. Found ${candidates.length} matching "${settings.itemName!.trim()}".`
    : `Analyzed ${mapping.length.toLocaleString()} items. Found ${candidates.length} profitable opportunities based on your budget of ${settings.budget.toLocaleString()} GP. Top recommendation: ${topResults[0]?.name || 'None'}.`;

  return {
    text: summary,
    parsedItems: topResults
  };
};

const generateDescription = (item: WikiItemMapping, profit: number, roi: number, strategy: StrategyType, volume: number): string => {
  const roundedProfit = Math.round(profit);
  const limitText = item.limit ? item.limit.toLocaleString() : 'unknown';
  if (strategy === StrategyType.HIGH_ALCH) {
    const perLimit = item.limit ? ` With a buy limit of ${limitText}, you can potentially make ${(roundedProfit * item.limit).toLocaleString()}gp every 4 hours.` : '';
    return `Alching ${item.name} yields ${roundedProfit.toLocaleString()}gp profit per cast.${perLimit} ROI: ${roi.toFixed(1)}%.`;
  } else {
    return `${item.name} has a margin of ${roundedProfit.toLocaleString()}gp (after tax). It is a ${item.members ? 'Members' : 'F2P'} item with a buy limit of ${limitText} and 24h volume of ${volume.toLocaleString()}. ROI: ${roi.toFixed(1)}%.`;
  }
};

const calculateTrend = (currentBuy: number, currentSell: number, volData: any): 'UP' | 'DOWN' | 'STABLE' => {
  if (!volData || !volData.avgHighPrice || !volData.avgLowPrice) return 'STABLE';

  const avgHigh = volData.avgHighPrice;
  const avgLow = volData.avgLowPrice;

  // Calculate percentage difference
  const highDiff = (currentSell - avgHigh) / avgHigh;
  const lowDiff = (currentBuy - avgLow) / avgLow;

  // Average the differences
  const avgDiff = (highDiff + lowDiff) / 2;

  // Thresholds (e.g., 3% change)
  const THRESHOLD = 0.03;

  if (avgDiff > THRESHOLD) return 'UP';
  if (avgDiff < -THRESHOLD) return 'DOWN';
  return 'STABLE';
};
