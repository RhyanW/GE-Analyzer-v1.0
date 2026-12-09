import { MembershipStatus, RiskLevel } from '../types';
import { parseGP } from './format';

/** Optional scan filters, kept as typed so "10k" stays "10k" while editing. */
export interface FilterInputs { minProfit: string; minRoi: string; maxPrice: string; minVolume: string; minLimit: string }
export const NO_FILTERS: FilterInputs = { minProfit: '', minRoi: '', maxPrice: '', minVolume: '', minLimit: '' };

/** Short codes for a scan's settings in the page URL, so a scan can be bookmarked or shared. */
const MEMBERSHIP_CODES: Record<string, MembershipStatus> = { f2p: MembershipStatus.F2P, p2p: MembershipStatus.P2P };
const RISK_CODES: Record<string, RiskLevel> = { low: RiskLevel.LOW, medium: RiskLevel.MEDIUM, high: RiskLevel.HIGH };
const FILTER_PARAMS: Record<keyof FilterInputs, string> = { minProfit: 'margin', minRoi: 'roi', maxPrice: 'maxprice', minVolume: 'vol', minLimit: 'limit' };
const codeOf = <T,>(codes: Record<string, T>, value: T) => Object.keys(codes).find(k => codes[k] === value)!;

export interface ScanInputs {
  budget: string; membership: MembershipStatus; risk: RiskLevel; resultCount: number;
  filters: FilterInputs; itemName: string; itemExact: boolean;
}

export const scanToParams = (s: ScanInputs): URLSearchParams => {
  const p = new URLSearchParams();
  p.set('budget', s.budget.trim());
  p.set('members', codeOf(MEMBERSHIP_CODES, s.membership));
  p.set('risk', codeOf(RISK_CODES, s.risk));
  p.set('n', String(s.resultCount));
  if (s.itemName.trim()) p.set('items', s.itemName.trim());
  if (s.itemExact) p.set('exact', '1');
  (Object.keys(FILTER_PARAMS) as Array<keyof FilterInputs>).forEach(k => { if (s.filters[k].trim()) p.set(FILTER_PARAMS[k], s.filters[k].trim()); });
  return p;
};

/** Settings from a shared link, or null if the URL has no scan in it. */
export const paramsToScan = (p: URLSearchParams): ScanInputs | null => {
  const budget = p.get('budget');
  if (!budget || parseGP(budget) <= 0) return null;
  const n = Number(p.get('n'));
  const filters = { ...NO_FILTERS };
  (Object.keys(FILTER_PARAMS) as Array<keyof FilterInputs>).forEach(k => { filters[k] = p.get(FILTER_PARAMS[k]) ?? ''; });
  return {
    budget,
    membership: MEMBERSHIP_CODES[p.get('members') ?? ''] ?? MembershipStatus.P2P,
    risk: RISK_CODES[p.get('risk') ?? ''] ?? RiskLevel.MEDIUM,
    resultCount: Number.isFinite(n) && n >= 10 && n <= 500 ? Math.round(n / 10) * 10 : 100,
    filters,
    itemName: p.get('items') ?? '',
    itemExact: p.get('exact') === '1',
  };
};

