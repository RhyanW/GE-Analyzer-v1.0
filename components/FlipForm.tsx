import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MembershipStatus, RiskLevel, FlipSettings, StrategyType, WikiItemMapping } from '../types';
import { Search, Loader2, User, X, SlidersHorizontal, ChevronDown, RotateCcw, Star, Link2, Check } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { fetchItemMapping, rankItemMatches } from '../services/market';
import { useLatestPrices } from '../hooks/useDataStatus';
import { ItemImg } from './ui';
import { usePlayer } from '../context/PlayerContext';
import { FilterInputs, NO_FILTERS, paramsToScan, ScanInputs, scanToParams } from '../utils/scanLink';
import { formatCompact, parseGP } from '../utils/format';

interface FlipFormProps {
  onSearch: (settings: FlipSettings) => void;
  isLoading: boolean;
  hideStrategySelector?: boolean;
  initialStrategy?: StrategyType;
}

const RISK_OPTIONS: Array<{ value: RiskLevel; label: string; hint: string; alchHint: string }> = [
  { value: RiskLevel.LOW, label: 'Low', hint: 'High volume, steady margins', alchHint: 'Only high-volume items' },
  { value: RiskLevel.MEDIUM, label: 'Medium', hint: 'Balanced volume and margin', alchHint: 'Balanced' },
  { value: RiskLevel.HIGH, label: 'High', hint: 'Anything goes, incl. illiquid items', alchHint: 'Include low-volume items' },
];

const BUDGET_PRESETS = [1_000_000, 10_000_000, 50_000_000, 100_000_000, 500_000_000, 1_000_000_000];


const FILTER_FIELDS: Array<{ key: keyof FilterInputs; label: string; placeholder: string; hint: string; alch?: boolean }> = [
  { key: 'minProfit', label: 'Min margin', placeholder: 'e.g. 500', hint: 'gp per item after tax', alch: true },
  { key: 'minRoi', label: 'Min ROI %', placeholder: 'e.g. 2', hint: 'margin as % of buy price' },
  { key: 'maxPrice', label: 'Max price', placeholder: 'e.g. 5m', hint: 'per item', alch: true },
  { key: 'minVolume', label: 'Min daily volume', placeholder: 'e.g. 10k', hint: 'trades in 24 hours', alch: true },
  { key: 'minLimit', label: 'Min buy limit', placeholder: 'e.g. 100', hint: 'per 4 hours', alch: true },
];

interface SavedForm {
  budget: string;
  membership: MembershipStatus;
  risk: RiskLevel;
  resultCount: number;
  filters: FilterInputs;
}

const storageKey = (strategy: StrategyType) => `osrs_scan_form_${strategy}`;
const loadSaved = (strategy: StrategyType): Partial<SavedForm> => {
  try { return JSON.parse(localStorage.getItem(storageKey(strategy)) || '{}'); } catch { return {}; }
};

const toNumber = (value: string) => (value.trim() ? parseGP(value) : undefined);
const toPercent = (value: string) => {
  const n = parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const FlipForm: React.FC<FlipFormProps> = ({
  onSearch,
  isLoading,
  hideStrategySelector = false,
  initialStrategy = StrategyType.FLIPPING
}) => {
  const [strategy, setStrategy] = useState<StrategyType>(initialStrategy);
  const [searchParams, setSearchParams] = useSearchParams();
  // A shared link wins over the settings remembered from last time
  const [fromLink] = useState(() => paramsToScan(searchParams));
  const saved = useMemo<Partial<SavedForm>>(() => fromLink ?? loadSaved(strategy), [strategy, fromLink]);
  const [copied, setCopied] = useState(false);
  const [budgetInput, setBudgetInput] = useState<string>(saved.budget ?? '');
  const [membership, setMembership] = useState<MembershipStatus>(saved.membership ?? MembershipStatus.P2P);
  const [risk, setRisk] = useState<RiskLevel>(saved.risk ?? RiskLevel.MEDIUM);
  const [resultCount, setResultCount] = useState<number>(saved.resultCount ?? 100);
  const [filters, setFilters] = useState<FilterInputs>({ ...NO_FILTERS, ...saved.filters });
  const { player, setPlayer } = usePlayer();
  const [username, setUsername] = useState<string>(player);
  useEffect(() => { setUsername(player); }, [player]);
  const [showFilters, setShowFilters] = useState(() => Object.values(saved.filters ?? {}).some(Boolean));
  const [itemName, setItemName] = useState<string>(fromLink?.itemName ?? '');
  const [itemExact, setItemExact] = useState(fromLink?.itemExact ?? false);
  const [budgetError, setBudgetError] = useState<boolean>(false);

  const isAlch = strategy === StrategyType.HIGH_ALCH;
  const budget = parseGP(budgetInput);

  useEffect(() => {
    setStrategy(initialStrategy);
  }, [initialStrategy]);

  // Autocomplete
  const [items, setItems] = useState<WikiItemMapping[]>([]);
  const prices = useLatestPrices() ?? {};
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const autocompleteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchItemMapping()
      .then(setItems)
      .catch(error => console.error('Failed to fetch item list:', error));
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (autocompleteRef.current && !autocompleteRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const suggestions = useMemo(() => {
    // Comma-separated searches suggest for the part being typed
    const current = itemName.split(',').pop() ?? '';
    return current.trim().length > 0 ? rankItemMatches(items, current, 8) : [];
  }, [items, itemName]);
  const matchCount = useMemo(() => {
    const q = itemName.trim();
    if (!q || itemExact) return null;
    return rankItemMatches(items, q, 10_000).length;
  }, [items, itemName, itemExact]);

  const handleItemNameChange = (value: string) => {
    setItemName(value);
    setItemExact(false);
    setHighlighted(-1);
    setShowSuggestions(value.trim().length > 0);
  };

  const selectSuggestion = (item: WikiItemMapping) => {
    const parts = itemName.split(',');
    if (parts.length > 1) {
      // Replace the part being typed and keep it a multi-item search
      parts[parts.length - 1] = ' ' + item.name;
      setItemName(parts.join(',').replace(/^\s+/, ''));
      setItemExact(false);
    } else {
      setItemName(item.name);
      setItemExact(true);
    }
    setShowSuggestions(false);
  };

  const handleItemKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted(h => Math.min(h + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && highlighted >= 0) {
      e.preventDefault();
      selectSuggestion(suggestions[highlighted]);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setShowSuggestions(false);
    }
  };

  const activeFilters = FILTER_FIELDS.filter(f => (!isAlch || f.alch) && filters[f.key].trim()).length;

  const runScan = (inputs: ScanInputs, user: string) => {
    const amount = parseGP(inputs.budget);
    onSearch({
      budget: amount, membership: inputs.membership, risk: inputs.risk, strategy,
      itemName: inputs.itemName.trim(), itemExact: inputs.itemExact, username: user, resultCount: inputs.resultCount,
      minProfit: toNumber(inputs.filters.minProfit),
      minRoi: isAlch ? undefined : toPercent(inputs.filters.minRoi),
      maxPrice: toNumber(inputs.filters.maxPrice),
      minVolume: toNumber(inputs.filters.minVolume),
      minLimit: toNumber(inputs.filters.minLimit),
    });
  };

  // Opening a shared link runs its scan straight away
  const ranFromLink = useRef(false);
  useEffect(() => {
    if (fromLink && !ranFromLink.current) {
      ranFromLink.current = true;
      runScan(fromLink, username);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (budget <= 0) {
      setBudgetError(true);
      return;
    }
    setBudgetError(false);
    setShowSuggestions(false);
    const inputs: ScanInputs = { budget: budgetInput, membership, risk, resultCount, filters, itemName, itemExact };
    localStorage.setItem(storageKey(strategy), JSON.stringify({ budget: budgetInput, membership, risk, resultCount, filters } satisfies SavedForm));
    if (isAlch && username.trim()) setPlayer(username);
    setSearchParams(scanToParams(inputs), { replace: true });
    setCopied(false);
    runScan(inputs, username);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link:', window.location.href);
    }
  };

  const accentText = isAlch ? 'text-osrs-magic' : 'text-osrs-gold';
  const activeRisk = RISK_OPTIONS.find(r => r.value === risk)!;
  const priceOf = (id: number) => {
    const p = prices[id];
    const sides = [p?.high, p?.low].filter((v): v is number => typeof v === 'number' && v > 0);
    return sides.length ? sides.reduce((a, b) => a + b, 0) / sides.length : null;
  };

  return (
    <form onSubmit={handleSubmit} className="panel trim-gold mb-8 p-5 md:p-6 animate-fade-in-up">
      <div className="mb-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className={`h-4 w-4 ${accentText}`} />
          <h2 className="section-title">Configure scan</h2>
        </div>
        {searchParams.has('budget') && (
          <button type="button" onClick={copyLink} className="btn-ghost px-2.5 py-1.5 text-xs" title="Copy a link that opens this scan">
            {copied ? <Check className="h-3.5 w-3.5 text-osrs-green" /> : <Link2 className="h-3.5 w-3.5" />}
            {copied ? 'Link copied' : 'Copy link'}
          </button>
        )}
      </div>

      {!hideStrategySelector && (
        <div className="mb-5">
          <span className="label">Strategy</span>
          <div className="segmented">
            <button type="button" className={strategy === StrategyType.FLIPPING ? 'is-active' : ''} onClick={() => setStrategy(StrategyType.FLIPPING)}>
              Merch / Flip
            </button>
            <button type="button" className={isAlch ? 'is-active' : ''} onClick={() => setStrategy(StrategyType.HIGH_ALCH)}>
              High Alchemy
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-12">
        {/* Budget */}
        <div className="lg:col-span-5">
          <label className="label" htmlFor="budget">
            Budget {budget > 0 && <span className="normal-case tracking-normal font-mono text-osrs-gold">{budget.toLocaleString()} gp</span>}
          </label>
          <div className="relative">
            <input
              id="budget"
              type="text"
              inputMode="decimal"
              value={budgetInput}
              onChange={(e) => {
                setBudgetInput(e.target.value);
                if (parseGP(e.target.value) > 0) setBudgetError(false);
              }}
              className={`input pr-12 font-mono ${budgetError ? '!border-osrs-red focus:!ring-osrs-red/20' : ''}`}
              placeholder="e.g. 10m, 250k or 1.5b"
              aria-invalid={budgetError}
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">GP</span>
          </div>
          {budgetError && (
            <p className="mt-1.5 text-xs font-medium text-osrs-red">Enter a budget, like 10m or 500k.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {BUDGET_PRESETS.map((amt) => (
              <button
                type="button"
                key={amt}
                onClick={() => { setBudgetInput(formatCompact(amt).toLowerCase()); setBudgetError(false); }}
                className={`chip font-mono ${budget === amt ? 'is-active' : ''}`}
              >
                {formatCompact(amt)}
              </button>
            ))}
          </div>
        </div>

        {/* Item search */}
        <div className={isAlch ? 'lg:col-span-4' : 'lg:col-span-7'}>
          <label className="label" htmlFor="item-search">
            Items <span className="normal-case tracking-normal font-normal text-gray-600">optional</span>
          </label>
          <div className="relative" ref={autocompleteRef}>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input
              id="item-search"
              type="text"
              value={itemName}
              onChange={(e) => handleItemNameChange(e.target.value)}
              onKeyDown={handleItemKeyDown}
              onFocus={() => itemName.trim() && !itemExact && setShowSuggestions(true)}
              className="input pl-10 pr-10"
              placeholder="e.g. Abyssal whip, godsword, rune plate"
              autoComplete="off"
              role="combobox"
              aria-expanded={showSuggestions && suggestions.length > 0}
              aria-controls="item-suggestions"
              aria-autocomplete="list"
              aria-activedescendant={showSuggestions && highlighted >= 0 ? `item-option-${suggestions[highlighted]?.id}` : undefined}
            />
            {itemName && (
              <button
                type="button"
                aria-label="Clear items"
                onClick={() => { setItemName(''); setItemExact(false); setShowSuggestions(false); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-500 hover:text-osrs-text"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {showSuggestions && suggestions.length > 0 && (
              <ul id="item-suggestions" aria-label="Matching items" className="absolute z-50 mt-1.5 max-h-80 w-full overflow-y-auto rounded-lg border border-osrs-border-strong bg-osrs-card py-1 shadow-2xl" role="listbox">
                {suggestions.map((item, idx) => {
                  const price = priceOf(item.id);
                  return (
                    <li
                      key={item.id}
                      id={`item-option-${item.id}`}
                      role="option"
                      aria-selected={idx === highlighted}
                      onMouseDown={(e) => { e.preventDefault(); selectSuggestion(item); }}
                      onMouseEnter={() => setHighlighted(idx)}
                      className={`flex cursor-pointer items-center gap-3 px-3 py-1.5 text-sm transition-colors ${idx === highlighted ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-200'}`}
                    >
                      <ItemImg id={item.id} size={24} />
                      <span className="min-w-0 flex-1 truncate">{item.name}</span>
                      {item.members && <Star className="h-3 w-3 shrink-0 fill-osrs-gold/40 text-osrs-gold/70" aria-label="Members" />}
                      <span className="shrink-0 font-mono text-xs text-gray-500">{price ? `${formatCompact(price)} gp` : '–'}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <p className="mt-1.5 text-xs text-gray-600">
            {itemExact
              ? <>Exact item. <button type="button" className="text-osrs-gold hover:underline" onClick={() => setItemExact(false)}>Include variants</button></>
              : matchCount !== null
                ? <>Scans <span className="font-mono text-gray-400">{matchCount.toLocaleString()}</span> matching item{matchCount === 1 ? '' : 's'}. Separate searches with commas.</>
                : 'Leave empty to scan every tradeable item, or pick one, or type part of a name.'}
          </p>
        </div>

        {isAlch && (
          <div className="lg:col-span-3">
            <label className="label" htmlFor="rsn">
              RSN <span className="normal-case tracking-normal font-normal text-gray-600">for XP estimates</span>
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <input
                id="rsn"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input pl-10"
                placeholder="Username"
              />
            </div>
          </div>
        )}

        {/* Membership */}
        <div className="lg:col-span-3">
          <span className="label">Membership</span>
          <div className="segmented">
            <button type="button" className={membership === MembershipStatus.F2P ? 'is-active' : ''} onClick={() => setMembership(MembershipStatus.F2P)}>
              F2P
            </button>
            <button type="button" className={membership === MembershipStatus.P2P ? 'is-active' : ''} onClick={() => setMembership(MembershipStatus.P2P)}>
              Members
            </button>
          </div>
        </div>

        {/* Risk */}
        <div className="lg:col-span-5">
          <span className="label">{isAlch ? 'Volume preference' : 'Risk appetite'}</span>
          <div className="segmented">
            {RISK_OPTIONS.map(option => (
              <button
                type="button"
                key={option.value}
                className={risk === option.value ? 'is-active' : ''}
                onClick={() => setRisk(option.value)}
                title={isAlch ? option.alchHint : option.hint}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-gray-600">{isAlch ? activeRisk.alchHint : activeRisk.hint}</p>
        </div>

        {/* Results count */}
        <div className="lg:col-span-4">
          <div className="mb-2 flex items-center justify-between">
            <label className="label !mb-0" htmlFor="result-count">Results</label>
            <span className="font-mono text-sm text-osrs-text">{resultCount}</span>
          </div>
          <input
            id="result-count"
            type="range"
            min="10"
            max="500"
            step="10"
            value={resultCount}
            onChange={(e) => setResultCount(Number(e.target.value))}
            className="w-full cursor-pointer"
          />
          <div className="mt-1 flex justify-between text-[10px] text-gray-600">
            <span>10</span>
            <span>500</span>
          </div>
        </div>
      </div>

      {/* Extra filters, applied before the top results are picked */}
      <div className="mt-5 border-t border-osrs-border pt-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowFilters(v => !v)}
            className="flex items-center gap-2 text-sm font-semibold text-gray-300 hover:text-osrs-text"
            aria-expanded={showFilters}
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
            More filters
            {activeFilters > 0 && <span className={`badge ${isAlch ? 'bg-osrs-magic/15 text-osrs-magic' : 'bg-osrs-gold/15 text-osrs-gold'}`}>{activeFilters} on</span>}
          </button>
          {activeFilters > 0 && (
            <button type="button" onClick={() => setFilters(NO_FILTERS)} className="flex items-center gap-1 text-xs text-gray-500 hover:text-osrs-text">
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          )}
        </div>
        {showFilters && (
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {FILTER_FIELDS.filter(f => !isAlch || f.alch).map(f => (
              <div key={f.key}>
                <label className="label" htmlFor={`filter-${f.key}`}>{f.label}</label>
                <input
                  id={`filter-${f.key}`}
                  type="text"
                  inputMode="decimal"
                  className="input font-mono"
                  placeholder={f.placeholder}
                  value={filters[f.key]}
                  onChange={e => setFilters(prev => ({ ...prev, [f.key]: e.target.value }))}
                />
                <p className="mt-1 text-[11px] text-gray-600">{f.hint}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className={`mt-6 w-full py-3.5 text-base ${isAlch
          ? 'btn text-white bg-gradient-to-b from-[#9a6ff0] to-[#6f45c9] shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_4px_14px_-4px_rgb(var(--c-magic)/0.6)] hover:brightness-110'
          : 'btn-primary'}`}
      >
        {isLoading ? (
          <><Loader2 className="h-5 w-5 animate-spin" /> Scanning the Grand Exchange…</>
        ) : (
          <><Search className="h-5 w-5" /> {isAlch ? 'Find alchables' : 'Analyze market'}</>
        )}
      </button>
    </form>
  );
};

export default FlipForm;
