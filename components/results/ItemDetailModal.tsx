import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Calculator, CircleDot, Globe, Info, LineChart, Loader2, Maximize2, NotebookPen, X } from 'lucide-react';
import Modal from '../Modal';
import YearOutlook from '../YearOutlook';
import ItemIcon from './ItemIcon';
import TrendBadge from './TrendBadge';
import { ChartPoint, PriceChart, RangePicker, TimeRange, VolumeChart } from './PriceCharts';
import { formatK } from './format';
import { getItemPriceHistory } from '../../services/osrs';
import { ParsedItem, PriceHistorySummary } from '../../types';
import WatchButton from '../WatchButton';

type Timestep = '5m' | '1h' | '6h' | '24h';

const TIMESTEP: Record<TimeRange, Timestep> = {
  '30m': '5m', '1h': '5m', '2h': '5m', '6h': '5m', '12h': '5m', Day: '5m',
  Week: '1h', Month: '6h', Quarter: '6h', Year: '24h', All: '24h',
};
const RANGE_SECONDS: Partial<Record<TimeRange, number>> = {
  '30m': 1800, '1h': 3600, '2h': 7200, '6h': 6 * 3600, '12h': 12 * 3600, Day: 86400,
  Week: 7 * 86400, Month: 30 * 86400, Quarter: 90 * 86400, Year: 365 * 86400,
};
const TIMESTEP_LABEL: Record<Timestep, string> = { '5m': '5-minute', '1h': 'hourly', '6h': '6-hour', '24h': 'daily' };

interface Props {
  item: ParsedItem;
  isAlch: boolean;
  /** The item's latest 12-month history (it may arrive after the modal opens) */
  history?: PriceHistorySummary | null;
  historyLoading: boolean;
  onClose: () => void;
  onAlert: (item: ParsedItem) => void;
  onLogTrade?: (item: ParsedItem) => void;
}

/** Full details for one result: prices, breakdown, 12-month view and price/volume charts. */
const ItemDetailModal: React.FC<Props> = ({ item, isAlch, history, historyLoading, onClose, onAlert, onLogTrade }) => {
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [loadingChart, setLoadingChart] = useState(true);
  const [zoom, setZoom] = useState<{ startIndex: number; endIndex: number } | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRange>('2h');
  const [expanded, setExpanded] = useState(false);
  const [showMarkers, setShowMarkers] = useState(true);
  const timestep = TIMESTEP[timeRange];

  useEffect(() => {
    let cancelled = false;
    setLoadingChart(true);
    getItemPriceHistory(item.id, timestep).then(points => {
      if (cancelled) return;
      const span = RANGE_SECONDS[timeRange];
      const cutoff = span ? Math.floor(Date.now() / 1000) - span : 0;
      const clean = points
        .filter(d => d.timestamp >= cutoff)
        .map(d => ({
          timestamp: d.timestamp,
          avgHighPrice: d.avgHighPrice && d.avgHighPrice > 0 ? d.avgHighPrice : null,
          avgLowPrice: d.avgLowPrice && d.avgLowPrice > 0 ? d.avgLowPrice : null,
          highPriceVolume: d.highPriceVolume ?? 0,
          lowPriceVolume: d.lowPriceVolume ?? 0,
          volume: (d.highPriceVolume ?? 0) + (d.lowPriceVolume ?? 0),
        }))
        .filter(d => d.avgHighPrice !== null || d.avgLowPrice !== null || d.volume > 0);
      setChartData(clean);
      setZoom({ startIndex: 0, endIndex: clean.length - 1 });
      setLoadingChart(false);
    });
    return () => { cancelled = true; };
  }, [item.id, timeRange, timestep]);

  const visible = useMemo(() => (zoom ? chartData.slice(zoom.startIndex, zoom.endIndex + 1) : chartData), [chartData, zoom]);

  const stats = useMemo(() => {
    if (!visible.length) return null;
    const highs = visible.map(d => d.avgHighPrice).filter((p): p is number => p !== null);
    const lows = visible.map(d => d.avgLowPrice).filter((p): p is number => p !== null);
    return {
      overallHigh: highs.length ? Math.max(...highs) : 0,
      overallLow: lows.length ? Math.min(...lows) : 0,
      buyingHigh: highs.length ? highs[highs.length - 1] : 0,
      buyingLow: highs.length ? Math.min(...highs) : 0,
      sellingHigh: lows.length ? Math.max(...lows) : 0,
      sellingLow: lows.length ? lows[lows.length - 1] : 0,
    };
  }, [visible]);

  const yDomain = useMemo(() => {
    let min = Infinity, max = -Infinity;
    for (const d of visible) {
      for (const p of [d.avgHighPrice, d.avgLowPrice]) if (p) { min = Math.min(min, p); max = Math.max(max, p); }
    }
    if (!Number.isFinite(min)) return ['auto', 'auto'];
    const pad = (max - min) * 0.05;
    return [Math.floor(min - pad), Math.ceil(max + pad)];
  }, [visible]);

  /** Mouse wheel over a chart zooms the visible window in or out. */
  const handleWheel = (e: React.WheelEvent) => {
    if (!zoom) return;
    const step = Math.ceil(Math.max(1, Math.floor(chartData.length * 0.05)) / 2);
    const MIN_WINDOW = 10;
    let { startIndex, endIndex } = zoom;
    if (e.deltaY < 0) {
      if (endIndex - startIndex <= MIN_WINDOW) return;
      startIndex = Math.min(startIndex + step, endIndex - MIN_WINDOW);
      endIndex = Math.max(endIndex - step, startIndex + MIN_WINDOW);
    } else {
      startIndex = Math.max(0, startIndex - step);
      endIndex = Math.min(chartData.length - 1, endIndex + step);
    }
    if (startIndex !== zoom.startIndex || endIndex !== zoom.endIndex) setZoom({ startIndex, endIndex });
  };

  const showDots = showMarkers && visible.length < 100;
  const impliedCost = item.sell - item.buy - item.profit;

  const chartBody = (large: boolean) => loadingChart ? (
    <div className={`${large ? 'h-64' : 'flex-1'} flex items-center justify-center gap-2 text-gray-500`}>
      <Loader2 className="w-5 h-5 animate-spin" /> Loading price history…
    </div>
  ) : chartData.length === 0 ? (
    <div className={`${large ? 'h-48' : 'flex-1'} flex items-center justify-center text-gray-500 italic`}>No price history for this range.</div>
  ) : large ? (
    <div className="flex flex-col gap-2 min-h-0 min-w-0" onWheel={handleWheel}>
      <div className="h-64 w-full min-w-0"><PriceChart data={chartData} syncId="detail" yDomain={yDomain} showDots={showDots} guidePrice={item.guidePrice} large /></div>
      <div className="h-40 w-full min-w-0"><VolumeChart data={chartData} syncId="detail" range={timeRange} /></div>
    </div>
  ) : (
    <div className="flex flex-1 flex-col gap-4 overflow-hidden" onWheel={handleWheel}>
      <div className="relative flex-[3] min-h-[250px] min-w-0 rounded-xl border border-osrs-border bg-osrs-panel p-2">
        <PriceChart data={chartData} syncId="expanded" yDomain={yDomain} showDots={showMarkers} guidePrice={item.guidePrice} />
      </div>
      <div className="relative flex-1 min-h-[150px] min-w-0 rounded-xl border border-osrs-border bg-osrs-panel p-2">
        <VolumeChart data={chartData} syncId="expanded" range={timeRange} compactTicks />
      </div>
    </div>
  );

  return (
    <>
      <Modal
        onClose={onClose}
        label={`${item.name} details`}
        backdropClassName="z-[2000] p-0 md:p-4"
        className="bg-osrs-bg lg:border border-osrs-border-strong rounded-none lg:rounded-2xl shadow-2xl w-screen h-[100dvh] lg:w-[min(1100px,92vw)] lg:h-auto lg:max-h-[90vh] animate-in flex flex-col relative overflow-hidden"
      >
        {/* Header */}
        <div className="trim-gold px-4 py-4 md:px-6 border-b border-osrs-border bg-osrs-panel flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3 md:gap-4">
            <ItemIcon name={item.name} id={item.id} size="lg" />
            <div className="min-w-0">
              <h2 className="truncate text-xl md:text-2xl font-fantasy font-semibold tracking-wide text-osrs-text">{item.name}</h2>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className={`badge ${isAlch ? 'bg-osrs-magic/10 text-osrs-magic' : 'bg-osrs-gold/10 text-osrs-gold'}`}>{isAlch ? 'High Alchemy' : 'Flipping'}</span>
                <TrendBadge trend={item.trend} />
              </div>
            </div>
          </div>
          <button onClick={onClose} className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-white/5 hover:text-osrs-text transition-colors" aria-label="Close">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 md:p-6 overflow-y-auto custom-scrollbar">
          <div className="mb-6 flex flex-wrap gap-2">
            {onLogTrade && (
              <button type="button" onClick={() => onLogTrade(item)} className="btn-primary py-2 text-sm">
                <NotebookPen className="h-4 w-4" /> Log trade
              </button>
            )}
            <WatchButton item={item} withLabel className="btn-secondary py-2 text-sm" />
            <button type="button" onClick={() => onAlert(item)} className="btn-secondary py-2 text-sm">
              <Bell className="h-4 w-4" /> Price alert
            </button>
            <a href={`https://oldschool.runescape.wiki/w/${item.name.replace(/\s+/g, '_')}`} target="_blank" rel="noopener noreferrer" className="btn-ghost py-2 text-sm">
              <Globe className="h-4 w-4" /> OSRS Wiki
            </a>
          </div>

          {/* Primary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-4 mb-6">
            <div className="card p-3 text-center">
              <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-1">Buy price</span>
              <span className="text-lg font-mono text-osrs-text">{item.buy.toLocaleString()}</span>
              {item.guidePrice ? <div className="text-[10px] text-gray-500 mt-1 border-t border-gray-700 pt-1" title="Official GE guide price">GE: {formatK(item.guidePrice)}</div> : null}
            </div>
            <div className="card p-3 text-center">
              <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-1">{isAlch ? 'High alch' : 'Sell price'}</span>
              <span className="text-lg font-mono text-osrs-text">{item.sell.toLocaleString()}</span>
            </div>
            <div className="card p-3 text-center relative overflow-hidden">
              <div className={`absolute top-0 left-0 w-1 h-full ${item.profit > 0 ? 'bg-osrs-green' : 'bg-osrs-red'}`} />
              <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-1">Margin</span>
              <span className={`text-lg font-mono font-bold ${item.profit > 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>{item.profit.toLocaleString()}</span>
              {item.hourlyProfit ? <span className="block text-[10px] text-osrs-gold mt-1">~{formatK(item.hourlyProfit)}/hr</span> : null}
            </div>
            <div className="card p-3 text-center">
              <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-1">Limit (4h)</span>
              <span className="text-lg font-mono text-osrs-orange">{item.limit === -1 ? 'Unlimited' : item.limit > 0 ? item.limit.toLocaleString() : '?'}</span>
            </div>
            <div className="card p-3 col-span-2 sm:col-span-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs text-gray-400">24h volume &amp; rates</span>
                <span className="text-lg font-mono text-osrs-blue">{item.volume ? item.volume.toLocaleString() : '?'}</span>
              </div>
              {item.volumeHigh !== undefined && item.volumeLow !== undefined && (
                <div className="grid grid-cols-2 gap-4 text-xs font-mono bg-black/20 p-2 rounded">
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-500 uppercase text-[10px]">Buying side</span>
                    <span className="text-osrs-green">Vol: {formatK(item.volumeHigh)}</span>
                    {item.sellRate ? <span className="text-gray-300">Est. sell rate: {Math.round(item.sellRate).toLocaleString()}/hr</span> : null}
                  </div>
                  <div className="flex flex-col gap-1 border-l border-gray-700 pl-4">
                    <span className="text-gray-500 uppercase text-[10px]">Selling side</span>
                    <span className="text-osrs-red">Vol: {formatK(item.volumeLow)}</span>
                    {item.buyRate ? <span className="text-gray-300">Est. buy rate: {Math.round(item.buyRate).toLocaleString()}/hr</span> : null}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Profit breakdown */}
          <div className="mb-6 card p-4 font-mono text-sm">
            <div className="flex justify-between border-b border-gray-700 pb-2 mb-2 text-gray-400">
              <span className="flex items-center gap-1"><Calculator className="w-3 h-3" /> Breakdown</span>
              <span>Amount</span>
            </div>
            <div className="flex justify-between"><span className="text-gray-300">{isAlch ? 'High alch value' : 'Sell price'}</span><span className="text-osrs-text">{item.sell.toLocaleString()}</span></div>
            <div className="flex justify-between"><span className="text-gray-400">− Buy price</span><span className="text-osrs-red">-{item.buy.toLocaleString()}</span></div>
            {impliedCost > 0 && (
              <div className="flex justify-between"><span className="text-gray-400">− {isAlch ? 'Nature rune' : 'GE tax (2%)'}</span><span className="text-osrs-red">-{impliedCost.toLocaleString()}</span></div>
            )}
            <div className="flex justify-between border-t border-gray-700 pt-2 mt-2 font-bold">
              <span className="text-osrs-gold">Net profit</span>
              <span className={item.profit < 0 ? 'text-osrs-red' : 'text-osrs-green'}>{item.profit < 0 ? '-' : ''}{Math.abs(item.profit).toLocaleString()} gp</span>
            </div>
          </div>

          <div className="mb-6">
            <YearOutlook history={history ?? item.history} loading={historyLoading} variant="full" />
          </div>

          {/* Price history */}
          <div className="mb-6 card p-4">
            <div className="flex flex-col lg:flex-row justify-between lg:items-center mb-4 gap-4">
              <h3 className="section-title flex items-center gap-2"><LineChart className="w-5 h-5" /> Price &amp; volume history</h3>
              <div className="flex items-center gap-2 flex-wrap lg:flex-nowrap">
                <RangePicker value={timeRange} onChange={setTimeRange} />
                <div className="flex items-center gap-1 ml-auto lg:ml-0 bg-osrs-bg/70 p-1 rounded-lg border border-osrs-border">
                  <button type="button" onClick={() => setShowMarkers(!showMarkers)} aria-pressed={showMarkers}
                    className={`p-1.5 rounded transition-colors ${showMarkers ? 'text-osrs-gold bg-black/50' : 'text-gray-400 hover:text-osrs-text hover:bg-black/50'}`}
                    aria-label={showMarkers ? 'Hide data points' : 'Show data points'}>
                    <CircleDot className="w-5 h-5" />
                  </button>
                  <button type="button" onClick={() => setExpanded(true)} className="p-1.5 text-gray-400 hover:text-osrs-gold hover:bg-black/50 rounded transition-colors" aria-label="Expand chart">
                    <Maximize2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {chartBody(true)}

            {!loadingChart && chartData.length > 0 && (stats ? (
              <div className="mt-2 bg-osrs-bg/50 border border-osrs-border rounded-lg overflow-hidden">
                {[
                  [['Overall high', stats.overallHigh], ['Buying high', stats.buyingHigh], ['Selling high', stats.sellingHigh]],
                  [['Overall low', stats.overallLow], ['Buying low', stats.buyingLow], ['Selling low', stats.sellingLow]],
                ].map((row, r) => (
                  <div key={r} className={`grid grid-cols-3 text-center ${r === 0 ? 'border-b border-osrs-border/30' : ''}`}>
                    {row.map(([label, value], i) => (
                      <div key={label as string} className={`p-3 ${i < 2 ? 'border-r border-osrs-border/30' : ''}`}>
                        <span className="text-[10px] text-gray-500 uppercase block mb-1">{label}</span>
                        <span className={`text-sm font-mono ${r === 1 ? 'font-bold text-osrs-orange' : 'text-osrs-text'}`}>{(value as number).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ) : <div className="text-center text-gray-500 p-4">No statistics for this range.</div>)}
          </div>

          {item.description && (
            <div>
              <h3 className="section-title mb-2 flex items-center gap-2"><Info className="w-5 h-5" /> Analysis</h3>
              <div className="card p-4 text-gray-300 leading-relaxed text-sm"><p>{item.description}</p></div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-osrs-border bg-osrs-panel text-xs text-gray-500 text-center">
          Chart uses {TIMESTEP_LABEL[timestep]} Wiki data. Always check prices in game before trading.
        </div>
      </Modal>

      {expanded && (
        <Modal
          onClose={() => setExpanded(false)}
          label={`${item.name} price chart`}
          backdropClassName="z-[2100] p-2 md:p-4 bg-black/90"
          className="bg-osrs-bg border border-osrs-border-strong rounded-2xl shadow-2xl w-[98vw] h-[95dvh] flex flex-col overflow-hidden"
        >
          <div data-requires-landscape className="flex h-full flex-col">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between p-3 md:p-4 border-b border-osrs-border bg-osrs-panel shrink-0 gap-3">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 md:gap-3">
                  <ItemIcon name={item.name} id={item.id} />
                  <h3 className="truncate font-fantasy font-semibold tracking-wide text-osrs-text text-sm md:text-xl">{item.name}</h3>
                </div>
              </div>
              <div className="flex items-center justify-between lg:justify-end gap-2 md:gap-4 shrink-0">
                <RangePicker value={timeRange} onChange={setTimeRange} large />
                <div className="flex items-center gap-1 md:gap-2 border-l border-white/10 pl-2 md:pl-4">
                  <button type="button" onClick={() => setShowMarkers(!showMarkers)} aria-pressed={showMarkers} aria-label="Toggle data points"
                    className={`p-1.5 md:p-2 rounded-full transition-colors ${showMarkers ? 'text-osrs-gold bg-white/10' : 'text-gray-400 hover:text-osrs-text hover:bg-white/10'}`}>
                    <CircleDot className="w-4 h-4 md:w-6 md:h-6" />
                  </button>
                  <button type="button" onClick={() => setExpanded(false)} aria-label="Close chart" className="p-1.5 md:p-2 hover:bg-white/10 rounded-full transition-colors text-gray-400 hover:text-osrs-text">
                    <X className="w-5 h-5 md:w-7 md:h-7" />
                  </button>
                </div>
              </div>
            </div>
            <div className="flex flex-1 flex-col gap-4 overflow-hidden bg-osrs-bg p-3 md:p-6">{chartBody(false)}</div>
          </div>
        </Modal>
      )}
    </>
  );
};

export default ItemDetailModal;
