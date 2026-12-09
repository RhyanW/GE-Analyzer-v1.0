import { ParsedItem } from '../../types';

export type SortField = 'recommended' | 'profit' | 'hourly' | 'roi' | 'limit' | 'volume' | 'buy' | 'sell' | 'name' | 'buyRate' | 'sellRate' | 'yearPosition' | 'seasonal';

export interface SortCriterion {
  field: SortField;
  desc: boolean;
}

export const SORT_LABELS: Record<SortField, string> = {
  recommended: 'Recommended',
  hourly: 'Hourly profit',
  profit: 'Profit per item',
  roi: 'ROI %',
  limit: 'GE limit',
  volume: '24h volume',
  buyRate: 'Buy rate',
  sellRate: 'Sell rate',
  buy: 'Buy price',
  sell: 'Sell price',
  name: 'Name',
  yearPosition: '12-month price position',
  seasonal: 'Seasonal move (last year)',
};

export const DEFAULT_SORT: SortCriterion[] = [{ field: 'recommended', desc: true }];

export interface ResultFilters {
  minLimit: number;
  minProfit: number | '';
}

/** The value an item sorts by. Items without history sort last whichever way you sort. */
const sortValue = (item: ParsedItem, field: SortField, desc: boolean): number | string => {
  const missing = desc ? -Infinity : Infinity;
  switch (field) {
    case 'limit': return item.limit === -1 ? Infinity : item.limit; // -1 means unlimited
    case 'profit': return item.profit;
    case 'hourly': return item.hourlyProfit || 0;
    case 'roi': return item.roi || 0;
    case 'volume': return item.volume || 0;
    case 'buy': return item.buy;
    case 'sell': return item.sell;
    case 'buyRate': return item.buyRate || 0;
    case 'sellRate': return item.sellRate || 0;
    case 'name': return item.name;
    case 'yearPosition': return item.history?.position ?? missing;
    case 'seasonal': return item.history?.seasonalNext30d ?? missing;
    default: return 0;
  }
};

/**
 * Filter, then sort by each criterion in turn. "Recommended" keeps the scan's own order
 * (hourly profit), so it acts as the final tie-break.
 */
export const filterAndSort = (items: ParsedItem[], filters: ResultFilters, criteria: SortCriterion[]): ParsedItem[] => {
  const out = items.filter(item => {
    const passLimit = item.limit === -1 || (item.limit || 0) >= filters.minLimit;
    const passProfit = filters.minProfit === '' || item.profit >= filters.minProfit;
    return passLimit && passProfit;
  });
  return out.sort((a, b) => {
    for (const { field, desc } of criteria) {
      if (field === 'recommended') continue;
      const va = sortValue(a, field, desc);
      const vb = sortValue(b, field, desc);
      if (va === vb) continue;
      if (typeof va === 'string' || typeof vb === 'string') {
        return desc ? String(vb).localeCompare(String(va)) : String(va).localeCompare(String(vb));
      }
      return desc ? vb - va : va - vb;
    }
    return 0;
  });
};
