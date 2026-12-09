import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Filter, GripVertical, Info, Plus, X } from 'lucide-react';
import { DEFAULT_SORT, SortCriterion, SortField, SORT_LABELS } from './sorting';

interface Props {
  isAlch: boolean;
  isRefreshing: boolean;
  shown: number;
  total: number;
  minLimit: number;
  minProfit: number | '';
  maxProfit: string;
  onMinLimit: (v: number) => void;
  onMinProfit: (v: number | '') => void;
  onMaxProfit: (v: string) => void;
  onReset: () => void;
  sort: SortCriterion[];
  onSort: (s: SortCriterion[]) => void;
}

/** Quick filters and multi-level sorting for the results on screen. */
const FilterSortPanel: React.FC<Props> = ({
  isAlch, isRefreshing, shown, total, minLimit, minProfit, maxProfit, onMinLimit, onMinProfit, onMaxProfit, onReset, sort, onSort,
}) => {
  const [dragged, setDragged] = useState<number | null>(null);
  const hasFilters = minLimit > 0 || minProfit !== '' || maxProfit !== '';

  const move = (from: number, to: number) => {
    if (to < 0 || to >= sort.length || from === to) return;
    const next = [...sort];
    const [c] = next.splice(from, 1);
    next.splice(to, 0, c);
    onSort(next);
  };

  return (
    <div className={`panel p-4 md:p-5 transition-opacity ${isRefreshing ? 'pointer-events-none opacity-70' : ''}`}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Filter className={`h-4 w-4 ${isAlch ? 'text-osrs-magic' : 'text-osrs-gold'}`} />
          <h3 className="section-title !text-base">Filter &amp; sort</h3>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <span aria-live="polite">Showing <span className="font-mono text-gray-300">{shown}</span> of <span className="font-mono text-gray-300">{total}</span></span>
          {hasFilters && <button type="button" onClick={onReset} className="font-semibold text-osrs-gold hover:underline">Reset</button>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-12">
        <div className="lg:col-span-2">
          <label className="label" htmlFor="f-limit">Min GE limit</label>
          <input id="f-limit" type="number" inputMode="numeric" value={minLimit || ''} onChange={e => onMinLimit(Number(e.target.value))} className="input py-2 text-sm font-mono" placeholder="Any" />
        </div>
        <div className="lg:col-span-2">
          <label className="label" htmlFor="f-minprofit">Min profit</label>
          <input id="f-minprofit" type="number" inputMode="numeric" value={minProfit} onChange={e => onMinProfit(e.target.value === '' ? '' : Number(e.target.value))} className="input py-2 text-sm font-mono" placeholder="Any" />
        </div>
        <div className="lg:col-span-2">
          <label className="label" htmlFor="f-maxprofit" title="Items with a higher margin are dimmed as likely outliers">Dim above</label>
          <input id="f-maxprofit" type="number" inputMode="numeric" value={maxProfit} onChange={e => onMaxProfit(e.target.value)} className="input py-2 text-sm font-mono" placeholder="No limit" />
        </div>

        <div className="sm:col-span-3 lg:col-span-6">
          <span className="label">Sort by <span className="normal-case tracking-normal font-normal text-gray-600">first to last; drag or use the arrows to reorder</span></span>
          <ol className="flex flex-wrap items-center gap-2" aria-label="Sort order">
            {sort.map((c, idx) => (
              <li
                key={c.field}
                draggable
                onDragStart={() => setDragged(idx)}
                onDragOver={e => e.preventDefault()}
                onDrop={() => { if (dragged !== null) move(dragged, idx); setDragged(null); }}
                className={`flex cursor-move items-center gap-1 rounded-md border border-osrs-gold/40 bg-osrs-gold/10 py-1 pl-1.5 pr-1 text-xs font-semibold text-osrs-gold transition-opacity ${dragged === idx ? 'opacity-40' : ''}`}
              >
                <GripVertical className="h-3 w-3 opacity-50" aria-hidden />
                {sort.length > 1 && idx > 0 && (
                  <button type="button" onClick={() => move(idx, idx - 1)} className="sr-only focus:not-sr-only rounded p-0.5 hover:bg-osrs-gold/20" aria-label={`Move ${SORT_LABELS[c.field]} earlier`}>
                    <ChevronLeft className="h-3 w-3" />
                  </button>
                )}
                {SORT_LABELS[c.field]}
                {c.field !== 'recommended' && (
                  <button
                    type="button"
                    onClick={() => onSort(sort.map((s, i) => (i === idx ? { ...s, desc: !s.desc } : s)))}
                    className="rounded p-0.5 hover:bg-osrs-gold/20"
                    aria-label={`${SORT_LABELS[c.field]}: ${c.desc ? 'highest first' : 'lowest first'}. Reverse`}
                    title={c.desc ? 'Highest first' : 'Lowest first'}
                  >
                    {c.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />}
                  </button>
                )}
                {sort.length > 1 && idx < sort.length - 1 && (
                  <button type="button" onClick={() => move(idx, idx + 1)} className="sr-only focus:not-sr-only rounded p-0.5 hover:bg-osrs-gold/20" aria-label={`Move ${SORT_LABELS[c.field]} later`}>
                    <ChevronRight className="h-3 w-3" />
                  </button>
                )}
                {!(c.field === 'recommended' && sort.length === 1) && (
                  <button
                    type="button"
                    onClick={() => { const next = sort.filter((_, i) => i !== idx); onSort(next.length ? next : DEFAULT_SORT); }}
                    className="rounded p-0.5 hover:bg-osrs-red/20 hover:text-osrs-red"
                    aria-label={`Remove ${SORT_LABELS[c.field]} sort`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </li>
            ))}

            <li className="relative">
              <select
                onChange={e => {
                  const field = e.target.value as SortField;
                  if (field && !sort.some(c => c.field === field)) onSort([...sort.filter(c => c.field !== 'recommended'), { field, desc: field !== 'name' }]);
                  e.target.value = '';
                }}
                className="cursor-pointer appearance-none rounded-md border border-dashed border-osrs-border-strong bg-transparent py-1 pl-7 pr-3 text-xs font-semibold text-gray-400 hover:border-osrs-gold/50 hover:text-osrs-text focus:outline-none focus-visible:ring-2 focus-visible:ring-osrs-gold/50"
                defaultValue=""
                aria-label="Add a sort"
              >
                <option value="" disabled>Add sort</option>
                {(Object.keys(SORT_LABELS) as SortField[])
                  .filter(f => f !== 'recommended' && !sort.some(c => c.field === f))
                  .map(f => <option key={f} value={f} className="bg-osrs-panel text-gray-200">{SORT_LABELS[f]}</option>)}
              </select>
              <Plus className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-500" />
            </li>
          </ol>
        </div>
      </div>

      <details className="group mt-4 border-t border-osrs-border pt-3 text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-gray-400 hover:text-osrs-text">
          <Info className="h-3.5 w-3.5" /> How the numbers are calculated
          <ArrowDown className="h-3 w-3 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3 grid grid-cols-1 gap-4 text-xs leading-relaxed text-gray-400 md:grid-cols-2">
          <div>
            <p className="mb-1 font-semibold text-gray-200">Risk appetite</p>
            <ul className="space-y-1">
              <li><span className="font-semibold text-osrs-green">Low:</span> GE limit ≥ 500 and 24h volume ≥ 2,000, with ROI ≤ 5%.</li>
              <li><span className="font-semibold text-osrs-yellow">Medium:</span> GE limit ≥ 50 and 24h volume ≥ 500.</li>
              <li><span className="font-semibold text-osrs-red">High:</span> no restrictions, includes illiquid and volatile items.</li>
            </ul>
          </div>
          <div>
            <p className="mb-1 font-semibold text-gray-200">Recommended order (hourly profit)</p>
            <p>
              <span className="text-osrs-gold">Profit per item × items per hour</span>, where items per hour is the lowest of your
              budget, the GE limit (per 4 hours) and 30% of the item's real trade volume.
            </p>
          </div>
        </div>
      </details>
    </div>
  );
};

export default FilterSortPanel;
