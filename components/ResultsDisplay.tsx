import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, XCircle } from 'lucide-react';
import { MarketResponseData, ParsedItem, PlayerStats, PriceAlert, StrategyType } from '../types';
import { getAlerts } from '../services/alerts';
import { EmptyState } from './ui';
import ResultsToolbar, { ViewMode } from './results/ResultsToolbar';
import FilterSortPanel from './results/FilterSortPanel';
import ResultsTable from './results/ResultsTable';
import ResultCard from './results/ResultCard';
import ItemDetailModal from './results/ItemDetailModal';
import AlertModal from './results/AlertModal';
import LogTradeModal from './results/LogTradeModal';
import { DEFAULT_SORT, filterAndSort, SortCriterion } from './results/sorting';
import { KEYS, readString, writeString } from '../services/storage';

interface ResultsDisplayProps {
  data: MarketResponseData;
  strategy: StrategyType;
  isRefreshing?: boolean;
  autoRefresh?: boolean;
  lastUpdated?: Date | null;
  playerStats?: PlayerStats | null;
  /** True while 12-month history is loading for the results */
  historyLoading?: boolean;
  /** The scan's budget, to suggest a quantity when logging a trade */
  budget?: number;
}

const VIEW_KEY = KEYS.resultsView;

/** Scan results: summary, quick filters and sorting, then cards or a table, plus the item, alert and trade dialogs. */
const ResultsDisplay: React.FC<ResultsDisplayProps> = ({
  data,
  strategy,
  isRefreshing = false,
  autoRefresh = false,
  lastUpdated,
  playerStats,
  historyLoading = false,
  budget,
}) => {
  const isAlch = strategy === StrategyType.HIGH_ALCH;

  const [minLimit, setMinLimit] = useState(0);
  const [minProfit, setMinProfit] = useState<number | ''>('');
  const [maxProfit, setMaxProfit] = useState('');
  const [sort, setSort] = useState<SortCriterion[]>(DEFAULT_SORT);
  const [viewMode, setViewModeState] = useState<ViewMode>(() => (readString(VIEW_KEY) === 'list' ? 'list' : 'grid'));
  const setViewMode = (m: ViewMode) => { setViewModeState(m); writeString(VIEW_KEY, m); };

  // Dialogs hold an item id, so they show the latest prices and history after a refresh
  const [detailId, setDetailId] = useState<number | null>(null);
  const [alertItem, setAlertItem] = useState<ParsedItem | null>(null);
  const [tradeItem, setTradeItem] = useState<ParsedItem | null>(null);

  const [activeAlerts, setActiveAlerts] = useState<PriceAlert[]>([]);
  useEffect(() => {
    const refresh = () => setActiveAlerts(getAlerts().filter(a => !a.isNotified));
    refresh();
    window.addEventListener('priceAlertsUpdated', refresh);
    return () => window.removeEventListener('priceAlertsUpdated', refresh);
  }, []);
  const alertIds = useMemo(() => new Set(activeAlerts.map(a => a.id)), [activeAlerts]);
  const trackingIds = useMemo(() => new Set(activeAlerts.filter(a => a.isTrackingFlip).map(a => a.id)), [activeAlerts]);

  const items = useMemo(() => filterAndSort(data.parsedItems, { minLimit, minProfit }, sort), [data.parsedItems, minLimit, minProfit, sort]);
  const detailItem = useMemo(() => (detailId === null ? null : data.parsedItems.find(i => i.id === detailId) ?? null), [detailId, data.parsedItems]);
  const maxProfitNum = maxProfit === '' ? Infinity : Number(maxProfit);
  const resetFilters = () => { setMinLimit(0); setMinProfit(''); setMaxProfit(''); };

  const openItem = useCallback((item: ParsedItem) => setDetailId(item.id), []);
  const openAlert = useCallback((item: ParsedItem) => setAlertItem(item), []);
  // Logging trades feeds the flipping ledger, which tracks GE tax on sales; alching doesn't fit it
  const openTrade = useCallback((item: ParsedItem) => setTradeItem(item), []);
  const onLogTrade = isAlch ? undefined : openTrade;

  return (
    <div className="relative space-y-6 animate-fade-in">
      <ResultsToolbar
        summary={data.text}
        isAlch={isAlch}
        isRefreshing={isRefreshing}
        autoRefresh={autoRefresh}
        lastUpdated={lastUpdated}
        historyLoading={historyLoading}
        playerStats={playerStats}
        viewMode={viewMode}
        onViewMode={setViewMode}
      />

      {data.parsedItems.length > 0 && (
        <FilterSortPanel
          isAlch={isAlch}
          isRefreshing={isRefreshing}
          shown={items.length}
          total={data.parsedItems.length}
          minLimit={minLimit}
          minProfit={minProfit}
          maxProfit={maxProfit}
          onMinLimit={setMinLimit}
          onMinProfit={setMinProfit}
          onMaxProfit={setMaxProfit}
          onReset={resetFilters}
          sort={sort}
          onSort={setSort}
        />
      )}

      {items.length === 0 && data.parsedItems.length > 0 && (
        <EmptyState icon={XCircle} title="No items match your filters">
          <button type="button" onClick={resetFilters} className="font-semibold text-osrs-gold hover:underline">Clear filters</button>
        </EmptyState>
      )}

      {data.parsedItems.length === 0 && (
        <EmptyState icon={Search} title="No opportunities found">
          Try a bigger budget, a higher risk appetite, or a different item name.
        </EmptyState>
      )}

      {items.length > 0 && viewMode === 'list' && (
        <ResultsTable
          items={items}
          isAlch={isAlch}
          isRefreshing={isRefreshing}
          historyLoading={historyLoading}
          maxProfit={maxProfitNum}
          alertIds={alertIds}
          onOpen={openItem}
          onAlert={openAlert}
          onLogTrade={onLogTrade}
        />
      )}

      {items.length > 0 && viewMode === 'grid' && (
        <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 transition-opacity ${isRefreshing ? 'opacity-70' : ''}`}>
          {items.map(item => (
            <ResultCard
              key={item.id}
              item={item}
              isAlch={isAlch}
              historyLoading={historyLoading}
              isOutlier={item.profit > maxProfitNum}
              hasAlert={alertIds.has(item.id)}
              isTracking={trackingIds.has(item.id)}
              playerStats={playerStats}
              onOpen={openItem}
              onAlert={openAlert}
              onLogTrade={onLogTrade}
            />
          ))}
        </div>
      )}

      {detailItem && (
        <ItemDetailModal
          item={detailItem}
          isAlch={isAlch}
          history={detailItem.history}
          historyLoading={historyLoading}
          onClose={() => setDetailId(null)}
          onAlert={openAlert}
          onLogTrade={onLogTrade}
        />
      )}
      {alertItem && <AlertModal item={alertItem} activeAlerts={activeAlerts} onClose={() => setAlertItem(null)} />}
      {tradeItem && <LogTradeModal item={tradeItem} budget={budget} onClose={() => setTradeItem(null)} />}
    </div>
  );
};

export default ResultsDisplay;
