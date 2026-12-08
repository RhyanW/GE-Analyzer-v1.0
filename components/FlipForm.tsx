import React, { useState, useEffect, useRef } from 'react';
import { MembershipStatus, RiskLevel, FlipSettings, StrategyType } from '../types';
import { Search, Loader2, User, X, SlidersHorizontal } from 'lucide-react';
import { fetchItemMapping } from '../services/market';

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

const BUDGET_PRESETS = [1_000_000, 10_000_000, 100_000_000, 500_000_000, 1_000_000_000];

const formatShort = (num: number) => {
  if (num >= 1e9) return +(num / 1e9).toFixed(2) + 'B';
  if (num >= 1e6) return +(num / 1e6).toFixed(1) + 'M';
  if (num >= 1e3) return +(num / 1e3).toFixed(1) + 'K';
  return num.toString();
};

const FlipForm: React.FC<FlipFormProps> = ({
  onSearch,
  isLoading,
  hideStrategySelector = false,
  initialStrategy = StrategyType.FLIPPING
}) => {
  const [budget, setBudget] = useState<number>(0);
  const [membership, setMembership] = useState<MembershipStatus>(MembershipStatus.P2P);
  const [risk, setRisk] = useState<RiskLevel>(RiskLevel.MEDIUM);
  const [strategy, setStrategy] = useState<StrategyType>(initialStrategy);
  const [itemName, setItemName] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [resultCount, setResultCount] = useState<number>(100);
  const [budgetError, setBudgetError] = useState<boolean>(false);

  const isAlch = strategy === StrategyType.HIGH_ALCH;

  // Update strategy if prop changes
  useEffect(() => {
    setStrategy(initialStrategy);
  }, [initialStrategy]);

  // Autocomplete state
  const [itemSuggestions, setItemSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const [allItems, setAllItems] = useState<string[]>([]);
  const autocompleteRef = useRef<HTMLDivElement>(null);

  // Fetch item list on mount
  useEffect(() => {
    fetchItemMapping()
      .then(data => setAllItems(data.map(item => item.name).sort()))
      .catch(error => console.error('Failed to fetch item list:', error));
  }, []);

  // Close suggestions on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (autocompleteRef.current && !autocompleteRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleItemNameChange = (value: string) => {
    setItemName(value);
    setHighlighted(-1);
    if (value.length > 0) {
      const filtered = allItems
        .filter(item => item.toLowerCase().includes(value.toLowerCase()))
        .slice(0, 8);
      setItemSuggestions(filtered);
      setShowSuggestions(filtered.length > 0);
    } else {
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (suggestion: string) => {
    setItemName(suggestion);
    setShowSuggestions(false);
  };

  const handleItemKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted(h => Math.min(h + 1, itemSuggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && highlighted >= 0) {
      e.preventDefault();
      selectSuggestion(itemSuggestions[highlighted]);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (budget <= 0) {
      setBudgetError(true);
      return;
    }
    setBudgetError(false);
    onSearch({ budget, membership, risk, strategy, itemName, username, resultCount });
  };

  const accentText = isAlch ? 'text-osrs-magic' : 'text-osrs-gold';
  const activeRisk = RISK_OPTIONS.find(r => r.value === risk)!;

  return (
    <form onSubmit={handleSubmit} className="panel trim-gold mb-8 p-5 md:p-6 animate-fade-in-up">
      <div className="mb-5 flex items-center gap-2">
        <SlidersHorizontal className={`h-4 w-4 ${accentText}`} />
        <h2 className="section-title">Configure scan</h2>
      </div>

      {/* Strategy Selection */}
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
            Budget <span className="normal-case tracking-normal font-mono text-osrs-gold">{budget > 0 ? formatShort(budget) : ''}</span>
          </label>
          <div className="relative">
            <input
              id="budget"
              type="number"
              min="0"
              step="1"
              value={budget || ''}
              onChange={(e) => {
                setBudget(Number(e.target.value));
                if (Number(e.target.value) > 0) setBudgetError(false);
              }}
              className={`input pr-12 font-mono ${budgetError ? '!border-osrs-red focus:!ring-osrs-red/20' : ''}`}
              placeholder="e.g. 10000000"
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">GP</span>
          </div>
          {budgetError && (
            <p className="mt-1.5 text-xs font-medium text-osrs-red">Enter a budget above 0 to scan the market.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {BUDGET_PRESETS.map((amt) => (
              <button type="button" key={amt} onClick={() => { setBudget(prev => prev + amt); setBudgetError(false); }} className="chip font-mono">
                +{formatShort(amt)}
              </button>
            ))}
            {budget > 0 && (
              <button type="button" onClick={() => setBudget(0)} className="chip text-gray-500">
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Item search */}
        <div className={isAlch ? 'lg:col-span-4' : 'lg:col-span-7'}>
          <label className="label" htmlFor="item-search">
            Specific item <span className="normal-case tracking-normal font-normal text-gray-600">optional</span>
          </label>
          <div className="relative" ref={autocompleteRef}>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input
              id="item-search"
              type="text"
              value={itemName}
              onChange={(e) => handleItemNameChange(e.target.value)}
              onKeyDown={handleItemKeyDown}
              onFocus={() => itemName.length > 0 && itemSuggestions.length > 0 && setShowSuggestions(true)}
              className="input pl-10 pr-10"
              placeholder="e.g. Abyssal whip"
              autoComplete="off"
              role="combobox"
              aria-expanded={showSuggestions}
            />
            {itemName && (
              <button
                type="button"
                aria-label="Clear item"
                onClick={() => { setItemName(''); setShowSuggestions(false); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-500 hover:text-osrs-text"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {showSuggestions && itemSuggestions.length > 0 && (
              <ul className="absolute z-50 mt-1.5 max-h-64 w-full overflow-y-auto rounded-lg border border-osrs-border-strong bg-osrs-card py-1 shadow-2xl" role="listbox">
                {itemSuggestions.map((suggestion, idx) => (
                  <li
                    key={suggestion}
                    role="option"
                    aria-selected={idx === highlighted}
                    onMouseDown={(e) => { e.preventDefault(); selectSuggestion(suggestion); }}
                    onMouseEnter={() => setHighlighted(idx)}
                    className={`cursor-pointer px-4 py-2 text-sm transition-colors ${idx === highlighted ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-200'}`}
                  >
                    {suggestion}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="mt-1.5 text-xs text-gray-600">Leave empty to scan every tradeable item.</p>
        </div>

        {/* Username (alchemy only, for XP estimates) */}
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
            min="3"
            max="500"
            step="1"
            value={resultCount}
            onChange={(e) => setResultCount(Number(e.target.value))}
            className="w-full cursor-pointer"
          />
          <div className="mt-1 flex justify-between text-[10px] text-gray-600">
            <span>3</span>
            <span>500</span>
          </div>
        </div>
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
