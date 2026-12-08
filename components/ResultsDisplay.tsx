import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MarketResponseData, StrategyType, PlayerStats, ParsedItem, PriceHistoryPoint, AlertType, AlertCategory, MembershipStatus, RiskLevel, WikiPriceData, PriceAlert } from '../types';
import { getNextLevelXp, getItemPriceHistory } from '../services/osrs';
import { fetchLatestPrices } from '../services/market';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, AreaChart, Area, Brush, ComposedChart, Line, ReferenceLine } from 'recharts';
import { TrendingUp, TrendingDown, Minus, AlertTriangle, Coins, Box, Filter, XCircle, Sparkles, RefreshCw, Clock, Loader2, ArrowRight, Info, LayoutGrid, List, AlertOctagon, X, Globe, LineChart, Calculator, ArrowUpDown, Plus, ArrowUp, ArrowDown, GripVertical, Maximize2, CircleDot, Bell, BellOff, ExternalLink, RefreshCcw, ShieldCheck, Zap, Search } from 'lucide-react';
import OrientationNotice from './OrientationNotice';
import { EmptyState } from './ui';
import YearOutlook from './YearOutlook';
import { describeHistory } from '../services/history';
import { addAlert, getAlerts } from '../services/alerts';
import { breakEvenSellPrice } from '../utils/tax';

interface ResultsDisplayProps {
  data: MarketResponseData;
  strategy: StrategyType;
  isRefreshing?: boolean;
  autoRefresh?: boolean;
  lastUpdated?: Date | null;
  playerStats?: PlayerStats | null;
  /** True while 12-month history is loading for the results */
  historyLoading?: boolean;
}

type ViewMode = 'grid' | 'list';
type SortField = 'recommended' | 'profit' | 'hourly' | 'roi' | 'limit' | 'volume' | 'buy' | 'sell' | 'name' | 'buyRate' | 'sellRate' | 'yearPosition' | 'seasonal';

interface SortCriterion {
  field: SortField;
  desc: boolean;
}

const SORT_LABELS: Record<SortField, string> = {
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

const TREND_STYLES = {
  UP: { icon: TrendingUp, cls: 'bg-osrs-green/10 text-osrs-green', label: 'Rising' },
  DOWN: { icon: TrendingDown, cls: 'bg-osrs-red/10 text-osrs-red', label: 'Falling' },
  STABLE: { icon: Minus, cls: 'bg-white/5 text-gray-400', label: 'Stable' },
} as const;

/** Price trend versus the 24h average. */
const TrendBadge = ({ trend, compact = false }: { trend?: 'UP' | 'DOWN' | 'STABLE'; compact?: boolean }) => {
  if (!trend) return null;
  const style = TREND_STYLES[trend];
  if (compact) {
    return (
      <span className={`inline-flex items-center gap-1 text-[11px] ${style.cls.split(' ').pop()}`}>
        <style.icon className="h-3 w-3" /> {style.label}
      </span>
    );
  }
  return (
    <span className={`badge ${style.cls}`} title="Current price versus the 24h average">
      <style.icon className="h-3 w-3" /> {style.label}
    </span>
  );
};

/**
 * Default alert target: 2% beyond the current price in the alert's direction,
 * so a new alert waits for a real move instead of firing on the next check.
 */
const defaultAlertTarget = (currentPrice: number, condition: 'above' | 'below') =>
  condition === 'above' ? Math.ceil(currentPrice * 1.02) : Math.floor(currentPrice * 0.98);

/**
 * Helper component to display OSRS Item Icons from the Wiki
 */
/**
 * Helper component to display OSRS Item Icons
 * Tries multiple sources:
 * 1. Runelite Static Cache (ID-based, most reliable)
 * 2. OSRS Wiki (Name-based, good fallback)
 */
const ItemIcon = ({ name, id, size = "sm" }: { name: string, id?: number, size?: "sm" | "lg" }) => {
  const [error, setError] = useState(false);
  const [useWiki, setUseWiki] = useState(false);

  const imageUrl = useMemo(() => {
    // 1. Try Runelite Static Cache first if we have an ID (very reliable)
    if (id && !useWiki) {
      return `https://static.runelite.net/cache/item/icon/${id}.png`;
    }

    // 2. Fallback to Wiki Name-based
    let cleanName = name.trim();
    if (cleanName.length > 0) {
      cleanName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
    }
    const filename = cleanName.replace(/\s+/g, '_');
    return `https://oldschool.runescape.wiki/images/${filename}.png`;
  }, [name, id, useWiki]);

  const sizeClass = size === "lg" ? "w-16 h-16" : "w-8 h-8";

  const handleError = () => {
    if (!useWiki && id) {
      // If Runelite failed, try Wiki
      setUseWiki(true);
    } else {
      // If both failed, show placeholder
      setError(true);
    }
  };

  if (error) {
    return (
      <div className={`${sizeClass} bg-black/30 rounded border border-osrs-border/50 flex items-center justify-center flex-shrink-0`}>
        <Box className={size === "lg" ? "w-8 h-8 text-gray-600" : "w-4 h-4 text-gray-600"} />
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={name}
      className={`${sizeClass} object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)] flex-shrink-0`}
      onError={handleError}
      loading="lazy"
    />
  );
};

const ResultsDisplay: React.FC<ResultsDisplayProps> = ({
  data,
  strategy,
  isRefreshing = false,
  autoRefresh = false,
  lastUpdated,
  playerStats,
  historyLoading = false
}) => {
  const isAlch = strategy === StrategyType.HIGH_ALCH;

  // Filter State
  const [minLimit, setMinLimit] = useState<number>(0);
  const [minProfit, setMinProfit] = useState<number | ''>('');
  const [maxProfit, setMaxProfit] = useState<string>(''); // Empty string = no max

  // Sort State
  const [sortCriteria, setSortCriteria] = useState<SortCriterion[]>([{ field: 'recommended', desc: true }]);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // Necessary to allow dropping
  };

  const handleDrop = (index: number) => {
    if (draggedIndex === null || draggedIndex === index) return;

    const newCriteria = [...sortCriteria];
    const [draggedItem] = newCriteria.splice(draggedIndex, 1);
    newCriteria.splice(index, 0, draggedItem);

    setSortCriteria(newCriteria);
    setDraggedIndex(null);
  };

  // View State
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Modal State
  const [selectedItem, setSelectedItem] = useState<ParsedItem | null>(null);

  // Chart State (Modal)
  const [chartData, setChartData] = useState<PriceHistoryPoint[]>([]);
  const [loadingChart, setLoadingChart] = useState(false);
  const [zoomState, setZoomState] = useState<{ startIndex: number; endIndex: number } | null>(null);
  const [timeframe, setTimeframe] = useState<'5m' | '1h' | '6h' | '24h'>('6h');
  const [timeRange, setTimeRange] = useState<'All' | 'Year' | 'Quarter' | 'Month' | 'Week' | 'Day' | '12h' | '6h' | '2h' | '1h' | '30m'>('2h');
  const [isExpanded, setIsExpanded] = useState(false);
  const [showMarkers, setShowMarkers] = useState(true);
  const [alertingItem, setAlertingItem] = useState<ParsedItem | null>(null);
  const [targetAlertPrice, setTargetAlertPrice] = useState<number>(0);
  const [alertCondition, setAlertCondition] = useState<'above' | 'below'>('above');
  const [alertPriceType, setAlertPriceType] = useState<'buy' | 'sell'>('sell');
  const [alertType, setAlertType] = useState<AlertType>(AlertType.PRICE);
  const [alertCategory, setAlertCategory] = useState<AlertCategory>(AlertCategory.FLIPPING);

  // Flip Tracking State
  const [isLogBuy, setIsLogBuy] = useState(false);
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [quantity, setQuantity] = useState(1);

  // For highlighting
  const [activeAlertIds, setActiveAlertIds] = useState<number[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<PriceAlert[]>([]);

  useEffect(() => {
    const refreshActiveAlerts = () => {
      const alerts = getAlerts();
      setActiveAlerts(alerts.filter(a => !a.isNotified));
      setActiveAlertIds(alerts.filter(a => !a.isNotified).map(a => a.id));
    };
    refreshActiveAlerts();
    window.addEventListener('priceAlertsUpdated', refreshActiveAlerts);
    return () => window.removeEventListener('priceAlertsUpdated', refreshActiveAlerts);
  }, []);


  // Fetch chart data when item or timeRange selection changes
  useEffect(() => {
    let cancelled = false;
    if (selectedItem) {
      // Lock body scroll
      document.body.style.overflow = 'hidden';

      setLoadingChart(true);


      // Map timeRange to appropriate API timestep
      let targetTimestep: '5m' | '1h' | '6h' | '24h' = '6h';
      if (['30m', '1h', '2h', '6h', '12h', 'Day'].includes(timeRange)) targetTimestep = '5m';
      else if (timeRange === 'Week') targetTimestep = '1h';
      else if (timeRange === 'Month' || timeRange === 'Quarter') targetTimestep = '6h';
      else if (timeRange === 'Year' || timeRange === 'All') targetTimestep = '24h';

      setTimeframe(targetTimestep);

      getItemPriceHistory(selectedItem.id, targetTimestep)
        .then(data => {
          if (cancelled) return; // A newer item/range was selected meanwhile
          // Calculate cutoff for filtering
          const now = Math.floor(Date.now() / 1000);
          let cutoff = 0;
          if (timeRange === '30m') cutoff = now - 30 * 60;
          else if (timeRange === '1h') cutoff = now - 60 * 60;
          else if (timeRange === '2h') cutoff = now - 2 * 3600;
          else if (timeRange === '6h') cutoff = now - 6 * 3600;
          else if (timeRange === '12h') cutoff = now - 12 * 3600;
          else if (timeRange === 'Day') cutoff = now - 24 * 3600;
          else if (timeRange === 'Week') cutoff = now - 7 * 24 * 3600;
          else if (timeRange === 'Month') cutoff = now - 30 * 24 * 3600;
          else if (timeRange === 'Quarter') cutoff = now - 90 * 24 * 3600;
          else if (timeRange === 'Year') cutoff = now - 365 * 24 * 3600;

          // Sanitize data: Keep prices as null if not present to allow line bridging (connectNulls)
          const sanitizedData = data
            .filter(d => cutoff === 0 || d.timestamp >= cutoff)
            .map(d => ({
              ...d,
              avgHighPrice: (d.avgHighPrice && d.avgHighPrice > 0) ? d.avgHighPrice : null,
              avgLowPrice: (d.avgLowPrice && d.avgLowPrice > 0) ? d.avgLowPrice : null,
              highPriceVolume: d.highPriceVolume ?? 0,
              lowPriceVolume: d.lowPriceVolume ?? 0,
              volume: (d.highPriceVolume ?? 0) + (d.lowPriceVolume ?? 0)
            }))
            // Filter out points where NO data exists at all
            .filter(d => d.avgHighPrice !== null || d.avgLowPrice !== null || d.volume > 0);

          setChartData(sanitizedData);
          setLoadingChart(false);
          setZoomState({ startIndex: 0, endIndex: sanitizedData.length - 1 });
        })
        .catch(err => console.error(err));
    } else {
      // Restore body scroll
      document.body.style.overflow = 'unset';
    }

    return () => {
      cancelled = true;
      document.body.style.overflow = 'unset';
    };
  }, [selectedItem, timeRange]);

  // Filter & Sort Logic


  const displayedItems = useMemo(() => {
    // 1. Filter
    let items = data.parsedItems.filter(item => {
      // Limit of -1 means Unlimited, so it always passes minLimit check (unless minLimit is somehow Infinity)
      const passLimit = (item.limit === -1) || ((item.limit || 0) >= minLimit);
      const passMinProfit = minProfit === '' ? true : item.profit >= minProfit;
      return passLimit && passMinProfit;
    });

    // 2. Sort
    items.sort((a, b) => {
      for (const criterion of sortCriteria) {
        if (criterion.field === 'recommended') continue;

        let valA: number | string = 0;
        let valB: number | string = 0;

        switch (criterion.field) {
          case 'limit':
            // Treat -1 as Infinity for sorting
            valA = a.limit === -1 ? Infinity : a.limit;
            valB = b.limit === -1 ? Infinity : b.limit;
            break;
          // ... rest of switch cases are fine ...
          case 'profit':
            valA = a.profit;
            valB = b.profit;
            break;
          case 'hourly':
            valA = a.hourlyProfit || 0;
            valB = b.hourlyProfit || 0;
            break;
          case 'roi':
            valA = a.roi || 0;
            valB = b.roi || 0;
            break;

          case 'volume':
            valA = a.volume || 0;
            valB = b.volume || 0;
            break;
          case 'buy':
            valA = a.buy;
            valB = b.buy;
            break;
          case 'sell':
            valA = a.sell;
            valB = b.sell;
            break;
          case 'buyRate':
            valA = a.buyRate || 0;
            valB = b.buyRate || 0;
            break;
          case 'sellRate':
            valA = a.sellRate || 0;
            valB = b.sellRate || 0;
            break;
          case 'name':
            valA = a.name;
            valB = b.name;
            break;
          // Items without history sort last whichever way you sort
          case 'yearPosition':
            valA = a.history?.position ?? (criterion.desc ? -Infinity : Infinity);
            valB = b.history?.position ?? (criterion.desc ? -Infinity : Infinity);
            break;
          case 'seasonal':
            valA = a.history?.seasonalNext30d ?? (criterion.desc ? -Infinity : Infinity);
            valB = b.history?.seasonalNext30d ?? (criterion.desc ? -Infinity : Infinity);
            break;
        }

        if (valA === valB) continue; // Move to next criterion if equal

        if (criterion.field === 'name') {
          return criterion.desc
            ? (valB as string).localeCompare(valA as string)
            : (valA as string).localeCompare(valB as string);
        }

        // Numeric Sort
        return criterion.desc
          ? (valB as number) - (valA as number)
          : (valA as number) - (valB as number);
      }
      return 0; // All criteria equal
    });

    return items;
  }, [data.parsedItems, minLimit, minProfit, sortCriteria]);

  /* Chart Statistics Calculation */
  const chartStats = useMemo(() => {
    if (chartData.length === 0) return null;

    // Only calculate stats for visible data range
    const visibleData = zoomState
      ? chartData.slice(zoomState.startIndex, zoomState.endIndex + 1)
      : chartData;
    if (visibleData.length === 0) return null;

    const highPrices = visibleData.map(d => d.avgHighPrice).filter((p): p is number => p !== null);
    const lowPrices = visibleData.map(d => d.avgLowPrice).filter((p): p is number => p !== null);

    const overallHigh = highPrices.length > 0 ? Math.max(...highPrices) : 0;
    const overallLow = lowPrices.length > 0 ? Math.min(...lowPrices) : 0;

    const buyingHigh = highPrices.length > 0 ? highPrices[highPrices.length - 1] : 0;
    const buyingLow = highPrices.length > 0 ? Math.min(...highPrices) : 0;

    const sellingHigh = lowPrices.length > 0 ? Math.max(...lowPrices) : 0;
    const sellingLow = lowPrices.length > 0 ? lowPrices[lowPrices.length - 1] : 0;

    return {
      overallHigh,
      overallLow,
      buyingHigh,
      buyingLow,
      sellingHigh,
      sellingLow
    };
  }, [chartData, zoomState]);

  const visiblePointCount = zoomState ? zoomState.endIndex - zoomState.startIndex + 1 : chartData.length;
  const shouldRenderDots = showMarkers && visiblePointCount < 100;

  // Calculate dynamic Y-axis domain
  const chartYDomain = useMemo(() => {
    if (!chartData || chartData.length === 0) return ['auto', 'auto'];

    const visibleData = zoomState
      ? chartData.slice(zoomState.startIndex, zoomState.endIndex + 1)
      : chartData;

    let min = Infinity;
    let max = -Infinity;

    visibleData.forEach(d => {
      if (d.avgHighPrice) { min = Math.min(min, d.avgHighPrice); max = Math.max(max, d.avgHighPrice); }
      if (d.avgLowPrice) { min = Math.min(min, d.avgLowPrice); max = Math.max(max, d.avgLowPrice); }
    });

    if (min === Infinity || max === -Infinity) return ['auto', 'auto'];

    const padding = (max - min) * 0.05; // 5% padding
    return [Math.floor(min - padding), Math.ceil(max + padding)];
  }, [chartData, zoomState]);

  // Helper for Max Profit check
  const maxProfitNum = maxProfit === '' ? Infinity : Number(maxProfit);

  // Helper format number
  const formatK = (num: number) => {
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 1e9) return sign + +(abs / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return sign + +(abs / 1e6).toFixed(1) + 'M';
    if (abs >= 1e3) return sign + +(abs / 1e3).toFixed(1) + 'K';
    return sign + Math.round(abs).toString();
  };

  // XP Calculation helper
  const getLevelingStats = (limit: number) => {
    if (!playerStats) return null;

    const xpPerCast = 65;
    const currentLevel = playerStats.magic.level;
    const currentXp = playerStats.magic.xp;
    const nextLevelXp = getNextLevelXp(currentLevel);

    // Level 99: no next level to estimate, so no per-item leveling card
    if (nextLevelXp === 0) return null;

    const xpNeeded = nextLevelXp - currentXp;
    const physicalLimitPerHour = 1200;
    const geLimitPerHour = limit > 0 ? limit / 4 : physicalLimitPerHour;
    const effectiveSpeedPerHour = Math.min(physicalLimitPerHour, geLimitPerHour);
    const hoursToLevel = xpNeeded / (effectiveSpeedPerHour * xpPerCast);

    return {
      xpNeeded,
      hoursToLevel: hoursToLevel.toFixed(1),
      isGeLimited: geLimitPerHour < physicalLimitPerHour && limit > 0,
      nextLevel: currentLevel + 1,
      effectiveSpeedPerHour
    };
  };

  const getTrendIcon = (trend?: 'UP' | 'DOWN' | 'STABLE') => {
    if (!trend) return null;
    if (trend === 'UP') return <TrendingUp className="w-4 h-4 text-green-500" />;
    if (trend === 'DOWN') return <TrendingDown className="w-4 h-4 text-red-500" />;
    return <Minus className="w-4 h-4 text-gray-400" />;
  };

  /* Scroll Zoom Handler */
  const handleWheel = (e: React.WheelEvent, dataLength: number) => {
    // Prevent default window scroll when hovering the chart
    // Note: This often requires a ref and adding a non-passive listener,
    // but for React synthetic events we can try updating zoom state.
    // If the chart captures the pointer events, this fires.

    if (!zoomState) return;

    const ZOOM_SPEED = Math.max(1, Math.floor(dataLength * 0.05)); // Zoom 5% of visible range
    const MIN_ZOOM_WINDOW = 10;

    const currentWindowSize = zoomState.endIndex - zoomState.startIndex;
    const direction = Math.sign(e.deltaY);

    let newStartIndex = zoomState.startIndex;
    let newEndIndex = zoomState.endIndex;

    if (direction < 0) {
      // Zoom In
      if (currentWindowSize > MIN_ZOOM_WINDOW) {
        const moveAmount = Math.ceil(ZOOM_SPEED / 2);
        newStartIndex = Math.min(zoomState.startIndex + moveAmount, zoomState.endIndex - MIN_ZOOM_WINDOW);
        newEndIndex = Math.max(zoomState.endIndex - moveAmount, newStartIndex + MIN_ZOOM_WINDOW);
      }
    } else {
      // Zoom Out
      const moveAmount = Math.ceil(ZOOM_SPEED / 2);
      newStartIndex = Math.max(0, zoomState.startIndex - moveAmount);
      newEndIndex = Math.min(dataLength - 1, zoomState.endIndex + moveAmount);
    }

    if (newStartIndex !== zoomState.startIndex || newEndIndex !== zoomState.endIndex) {
      setZoomState({ startIndex: newStartIndex, endIndex: newEndIndex });
    }
  };

  const handleQuickPreset = (preset: 'break-even' | 'roi-3' | 'stop-loss') => {
    if (!alertingItem) return;

    const currentFlip = activeAlerts.find(a => a.id === alertingItem.id && a.isTrackingFlip);
    const effectivePurchasePrice = currentFlip?.purchasePrice || alertingItem.marketLow;

    switch (preset) {
      case 'break-even':
        setTargetAlertPrice(breakEvenSellPrice(effectivePurchasePrice));
        setAlertCondition('above');
        setAlertPriceType('sell');
        break;
      case 'roi-3':
        setTargetAlertPrice(Math.round(effectivePurchasePrice * 1.03));
        setAlertCondition('above');
        setAlertPriceType('sell');
        break;
      case 'stop-loss':
        setTargetAlertPrice(Math.round(effectivePurchasePrice * 0.95)); // 5% stop loss
        setAlertCondition('below');
        setAlertPriceType('sell');
        break;
    }
  };

  const openAlertFor = (item: ParsedItem) => {
    setAlertingItem(item);
    setTargetAlertPrice(defaultAlertTarget(item.marketHigh, 'above'));
    setAlertCondition('above');
    setAlertPriceType('sell');
    setAlertType(AlertType.PRICE);
    setAlertCategory(AlertCategory.FLIPPING);
    setIsLogBuy(false);
    setPurchasePrice(item.marketLow);
    setQuantity(item.limit || 1);
  };

  const sortLabel = (field: SortField) => SORT_LABELS[field] ?? field;
  const hasFilters = minLimit > 0 || minProfit !== '' || maxProfit !== '';
  const accentText = isAlch ? 'text-osrs-magic' : 'text-osrs-gold';
  const profitClass = (n: number) => (n < 0 ? 'text-osrs-red' : 'text-osrs-green');
  const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString()}`;
  const limitText = (limit: number) => (limit === -1 ? '∞' : limit ? limit.toLocaleString() : '?');

  return (
    <div className="relative space-y-6 animate-fade-in">
      {/* Status bar: summary, freshness, player */}
      <div className="panel flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:p-5">
        <div className="min-w-0">
          <p className="text-sm text-gray-300">{data.text}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
            {isRefreshing ? (
              <span className={`flex items-center gap-1.5 font-semibold ${accentText}`}>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Refreshing prices…
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Updated <span className="font-mono text-gray-300">{lastUpdated ? lastUpdated.toLocaleTimeString() : 'just now'}</span>
              </span>
            )}
            {autoRefresh && (
              <span className="flex items-center gap-1.5">
                <RefreshCw className="h-3.5 w-3.5" /> Auto-refresh every 5 min
              </span>
            )}
            {historyLoading && (
              <span className="flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading 12-month history…
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {playerStats && isAlch && (
            <div
              className="flex items-center gap-2 rounded-full border border-osrs-magic/40 bg-osrs-magic/10 px-3 py-1.5 text-sm"
              title={`Current Magic XP: ${playerStats.magic.xp.toLocaleString()}`}
            >
              <Sparkles className="h-4 w-4 text-osrs-magic" />
              <span className="font-semibold text-osrs-text">Lvl {playerStats.magic.level}</span>
              <span className="text-gray-400">Magic</span>
            </div>
          )}

          <div className="segmented !p-0.5" role="group" aria-label="View">
            <button onClick={() => setViewMode('grid')} className={`!px-2.5 ${viewMode === 'grid' ? 'is-active' : ''}`} title="Card view" aria-pressed={viewMode === 'grid'}>
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button onClick={() => setViewMode('list')} className={`!px-2.5 ${viewMode === 'list' ? 'is-active' : ''}`} title="Table view" aria-pressed={viewMode === 'list'}>
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Sort Controls */}
      {data.parsedItems.length > 0 && (
        <div className={`panel p-4 md:p-5 transition-opacity ${isRefreshing ? 'pointer-events-none opacity-70' : ''}`}>
          <div className="mb-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Filter className={`h-4 w-4 ${accentText}`} />
              <h3 className="section-title !text-base">Filter &amp; sort</h3>
            </div>
            <div className="flex items-center gap-3 text-xs text-gray-500">
              <span>
                Showing <span className="font-mono text-gray-300">{displayedItems.length}</span> of{' '}
                <span className="font-mono text-gray-300">{data.parsedItems.length}</span>
              </span>
              {hasFilters && (
                <button onClick={() => { setMinLimit(0); setMinProfit(''); setMaxProfit(''); }} className="font-semibold text-osrs-gold hover:underline">
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-12">
            <div className="lg:col-span-2">
              <label className="label" htmlFor="f-limit">Min GE limit</label>
              <input id="f-limit" type="number" value={minLimit || ''} onChange={(e) => setMinLimit(Number(e.target.value))} className="input py-2 text-sm font-mono" placeholder="Any" />
            </div>
            <div className="lg:col-span-2">
              <label className="label" htmlFor="f-minprofit">Min profit</label>
              <input id="f-minprofit" type="number" value={minProfit} onChange={(e) => setMinProfit(e.target.value === '' ? '' : Number(e.target.value))} className="input py-2 text-sm font-mono" placeholder="Any" />
            </div>
            <div className="lg:col-span-2">
              <label className="label" htmlFor="f-maxprofit" title="Items with a higher margin are dimmed as likely outliers">Dim above</label>
              <input id="f-maxprofit" type="number" value={maxProfit} onChange={(e) => setMaxProfit(e.target.value)} className="input py-2 text-sm font-mono" placeholder="No limit" />
            </div>

            <div className="sm:col-span-3 lg:col-span-6">
              <span className="label">Sort by <span className="normal-case tracking-normal font-normal text-gray-600">drag to reorder</span></span>
              <div className="flex flex-wrap items-center gap-2">
                {sortCriteria.map((criterion, idx) => (
                  <div
                    key={criterion.field}
                    draggable
                    onDragStart={() => handleDragStart(idx)}
                    onDragOver={handleDragOver}
                    onDrop={() => handleDrop(idx)}
                    className={`flex cursor-move items-center gap-1 rounded-md border border-osrs-gold/40 bg-osrs-gold/10 py-1 pl-1.5 pr-1 text-xs font-semibold text-osrs-gold transition-opacity ${draggedIndex === idx ? 'opacity-40' : ''}`}
                  >
                    <GripVertical className="h-3 w-3 opacity-50" />
                    {sortLabel(criterion.field)}
                    {criterion.field !== 'recommended' && (
                      <button
                        onClick={() => setSortCriteria(sortCriteria.map((c, i) => i === idx ? { ...c, desc: !c.desc } : c))}
                        className="rounded p-0.5 hover:bg-osrs-gold/20"
                        title={criterion.desc ? 'Highest first' : 'Lowest first'}
                      >
                        {criterion.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />}
                      </button>
                    )}
                    {!(criterion.field === 'recommended' && sortCriteria.length === 1) && (
                      <button
                        onClick={() => {
                          const next = sortCriteria.filter((_, i) => i !== idx);
                          setSortCriteria(next.length ? next : [{ field: 'recommended', desc: true }]);
                        }}
                        className="rounded p-0.5 hover:bg-osrs-red/20 hover:text-osrs-red"
                        title="Remove"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}

                <div className="relative">
                  <select
                    onChange={(e) => {
                      const field = e.target.value as SortField;
                      if (field && !sortCriteria.some(c => c.field === field)) {
                        setSortCriteria([...sortCriteria.filter(c => c.field !== 'recommended'), { field, desc: field !== 'name' }]);
                      }
                      e.target.value = '';
                    }}
                    className="cursor-pointer appearance-none rounded-md border border-dashed border-osrs-border-strong bg-transparent py-1 pl-7 pr-3 text-xs font-semibold text-gray-400 hover:border-osrs-gold/50 hover:text-osrs-text focus:outline-none"
                    defaultValue=""
                    aria-label="Add sort field"
                  >
                    <option value="" disabled>Add sort</option>
                    {(Object.keys(SORT_LABELS) as SortField[])
                      .filter(f => f !== 'recommended' && !sortCriteria.some(c => c.field === f))
                      .map(f => <option key={f} value={f} className="bg-osrs-panel text-gray-200">{SORT_LABELS[f]}</option>)}
                  </select>
                  <Plus className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-500" />
                </div>
              </div>
            </div>
          </div>

          {/* How it works (collapsed by default) */}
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
      )}

      {/* No Items Fallback */}
      {displayedItems.length === 0 && data.parsedItems.length > 0 && (
        <EmptyState icon={XCircle} title="No items match your filters">
          <button onClick={() => { setMinLimit(0); setMinProfit(''); setMaxProfit(''); }} className="font-semibold text-osrs-gold hover:underline">
            Clear filters
          </button>
        </EmptyState>
      )}

      {data.parsedItems.length === 0 && (
        <EmptyState icon={Search} title="No opportunities found">
          Try a bigger budget, a higher risk appetite, or a different item name.
        </EmptyState>
      )}

      {/* Table view */}
      {displayedItems.length > 0 && viewMode === 'list' && (
        <div className={`panel overflow-hidden transition-opacity ${isRefreshing ? 'opacity-70' : ''}`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b border-osrs-border bg-osrs-bg/40 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-3 py-3 text-right">Buy</th>
                  <th className="px-3 py-3 text-right">{isAlch ? 'Alch value' : 'Sell'}</th>
                  <th className="px-3 py-3 text-right">{isAlch ? 'Per cast' : 'Margin'}</th>
                  <th className="px-3 py-3 text-right">ROI</th>
                  <th className="px-3 py-3 text-right">Limit</th>
                  <th className="px-3 py-3 text-right">24h vol</th>
                  <th className="px-3 py-3 text-right">Est. /hr</th>
                  <th className="px-3 py-3">12 months</th>
                  <th className="px-3 py-3"><span className="sr-only">Alert</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-osrs-border/60">
                {displayedItems.map(item => {
                  const isOverMax = item.profit > maxProfitNum;
                  const hasAlert = activeAlertIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedItem(item)}
                      className={`cursor-pointer transition-colors hover:bg-osrs-raised/50 ${isOverMax ? 'opacity-40 hover:opacity-100' : ''}`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <ItemIcon name={item.name} id={item.id} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-osrs-text">{item.name}</p>
                            <TrendBadge trend={item.trend} compact />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-gray-300">{item.buy.toLocaleString()}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-gray-300">{item.sell.toLocaleString()}</td>
                      <td className={`px-3 py-2.5 text-right font-mono font-semibold ${profitClass(item.profit)}`}>{signed(item.profit)}</td>
                      <td className={`px-3 py-2.5 text-right font-mono ${isAlch ? 'text-osrs-magic' : profitClass(item.roi ?? 0)}`}>{(item.roi ?? 0).toFixed(1)}%</td>
                      <td className="px-3 py-2.5 text-right font-mono text-osrs-orange">{limitText(item.limit)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-gray-400">{item.volume ? formatK(item.volume) : '?'}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-osrs-gold">{item.hourlyProfit ? formatK(item.hourlyProfit) : '–'}</td>
                      <td className="px-3 py-2.5 text-xs">
                        {item.history ? (() => {
                          const d = describeHistory(item.history);
                          const cls = { good: 'text-osrs-green', bad: 'text-osrs-red', neutral: 'text-gray-400' };
                          return (
                            <div className="leading-tight">
                              <p className={cls[d.position.tone]}>{d.position.label}</p>
                              {d.seasonal && <p className={`text-[11px] ${cls[d.seasonal.tone]}`} title={d.seasonal.label}>Last yr {d.pct(item.history.seasonalNext30d!)}</p>}
                            </div>
                          );
                        })() : <span className="text-gray-600">{historyLoading && item.history === undefined ? '…' : '–'}</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          onClick={(e) => { e.stopPropagation(); openAlertFor(item); }}
                          className={`rounded-md p-1.5 transition-colors ${hasAlert ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:bg-white/5 hover:text-osrs-gold'}`}
                          aria-label={`Set price alert for ${item.name}`}
                        >
                          <Bell className={`h-4 w-4 ${hasAlert ? 'fill-current' : ''}`} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Card view */}
      {displayedItems.length > 0 && viewMode === 'grid' && (
        <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 transition-opacity ${isRefreshing ? 'opacity-70' : ''}`}>
          {displayedItems.map((item) => {
            const isOverMax = item.profit > maxProfitNum;
            const impliedCost = item.sell - item.buy - item.profit;
            const potentialXp = item.limit * 65;
            const levelingInfo = (isAlch && playerStats) ? getLevelingStats(item.limit) : null;
            const hasAlert = activeAlertIds.includes(item.id);
            const isTracking = activeAlerts.some(a => a.id === item.id && a.isTrackingFlip);

            return (
              <article
                key={item.id}
                data-testid="item-card"
                onClick={() => setSelectedItem(item)}
                className={`card group relative flex cursor-pointer flex-col p-4 shadow-stone transition-all duration-150 hover:-translate-y-0.5
                  ${isAlch ? 'hover:border-osrs-magic/50' : 'hover:border-osrs-gold/50'}
                  ${isOverMax ? 'border-dashed opacity-50 hover:opacity-100' : ''}`}
              >
                {isOverMax && (
                  <span className="badge absolute -top-2.5 right-3 border border-osrs-border-strong bg-osrs-raised text-gray-300">
                    <AlertOctagon className="h-3 w-3" /> Outlier
                  </span>
                )}

                {/* Header */}
                <header className="flex items-start gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-osrs-border bg-osrs-bg/60">
                    <ItemIcon name={item.name} id={item.id} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold leading-snug text-osrs-text transition-colors group-hover:text-osrs-gold" title={item.name}>
                      {item.name}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <TrendBadge trend={item.trend} />
                      <span className={`badge ${isAlch ? 'bg-osrs-magic/10 text-osrs-magic' : (item.roi ?? 0) < 0 ? 'bg-osrs-red/10 text-osrs-red' : 'bg-osrs-green/10 text-osrs-green'}`}>
                        ROI {(item.roi ?? 0).toFixed(1)}%
                      </span>
                      {isTracking && (
                        <span className="badge bg-osrs-yellow/10 text-osrs-yellow" title="You are tracking a flip on this item">
                          <Coins className="h-3 w-3" /> Tracking
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); openAlertFor(item); }}
                    className={`-mr-1 -mt-1 rounded-md p-1.5 transition-colors ${hasAlert ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:bg-white/5 hover:text-osrs-gold'}`}
                    aria-label={`Set price alert for ${item.name}`}
                    title={hasAlert ? 'Alert active, add another' : 'Set price alert'}
                  >
                    <Bell className={`h-4 w-4 ${hasAlert ? 'fill-current' : ''}`} />
                  </button>
                </header>

                {/* Headline numbers */}
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">{isAlch ? 'Profit per cast' : 'Margin after tax'}</p>
                    <p className={`font-mono text-2xl font-semibold leading-tight ${profitClass(item.profit)}`}>
                      {signed(item.profit)}<span className="ml-1 text-xs font-normal text-gray-500">gp</span>
                    </p>
                  </div>
                  {item.hourlyProfit ? (
                    <div className="text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">Est. per hour</p>
                      <p className="font-mono text-lg font-semibold leading-tight text-osrs-gold">{formatK(item.hourlyProfit)}</p>
                    </div>
                  ) : null}
                </div>

                {/* Stats */}
                <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-osrs-border bg-osrs-border text-xs">
                  {[
                    { label: 'Buy', value: item.buy.toLocaleString(), cls: 'text-gray-200' },
                    { label: isAlch ? 'Alch value' : 'Sell', value: item.sell.toLocaleString(), cls: 'text-gray-200' },
                    { label: 'GE limit', value: limitText(item.limit), cls: 'text-osrs-orange' },
                    { label: '24h volume', value: item.volume ? formatK(item.volume) : '?', cls: 'text-osrs-blue' },
                  ].map(stat => (
                    <div key={stat.label} className="bg-osrs-card px-3 py-2">
                      <dt className="text-[10px] uppercase tracking-wider text-gray-500">{stat.label}</dt>
                      <dd className={`mt-0.5 font-mono font-medium ${stat.cls}`}>{stat.value}</dd>
                    </div>
                  ))}
                </dl>

                {/* Costs */}
                <p className="mt-3 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                  {impliedCost > 0 && (
                    <span>{isAlch ? 'Nature rune' : 'GE tax'} <span className="font-mono text-gray-400">−{impliedCost.toLocaleString()}</span></span>
                  )}
                  {item.limit > 0 && (
                    <span>Max per 4h <span className="font-mono text-gray-400">{formatK(item.profit * item.limit)}</span></span>
                  )}
                  {isAlch && item.limit > 0 && (
                    <span className="text-osrs-magic/80">+{potentialXp.toLocaleString()} XP / 4h</span>
                  )}
                </p>

                <YearOutlook history={item.history} loading={historyLoading} />

                {/* Leveling (alchemy with a player) */}
                {levelingInfo && (
                  <div
                    className="mt-3 rounded-lg border border-osrs-magic/30 bg-osrs-magic/10 px-3 py-2 text-xs"
                    title={`65 XP per cast at up to ~1,200 casts/hr. This item allows ${Math.floor(levelingInfo.effectiveSpeedPerHour).toLocaleString()} casts/hr.`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 font-semibold text-osrs-magic">
                        <ArrowRight className="h-3 w-3" /> Level {levelingInfo.nextLevel}
                      </span>
                      <span className="font-mono text-gray-300">{levelingInfo.hoursToLevel} h</span>
                    </div>
                    <p className="mt-0.5 text-gray-500">
                      {levelingInfo.xpNeeded.toLocaleString()} XP to go
                      {levelingInfo.isGeLimited && <span className="text-osrs-orange"> · limited by GE limit</span>}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {selectedItem && createPortal(
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-0 md:p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div
            className="bg-osrs-bg lg:border border-osrs-border-strong rounded-none lg:rounded-2xl shadow-2xl w-screen h-screen lg:w-[min(1100px,92vw)] lg:h-auto lg:max-h-[90vh] animate-in flex flex-col relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="trim-gold px-4 py-4 md:px-6 border-b border-osrs-border bg-osrs-panel flex items-center justify-between">
              <div className="flex items-center gap-4">
                <ItemIcon name={selectedItem.name} id={selectedItem.id} size="lg" />
                <div>
                  <h2 className="text-2xl font-fantasy font-semibold tracking-wide text-osrs-text">{selectedItem.name}</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`badge ${isAlch ? 'bg-osrs-magic/10 text-osrs-magic' : 'bg-osrs-gold/10 text-osrs-gold'}`}>
                      {isAlch ? 'High Alchemy Strategy' : 'Flipping Strategy'}
                    </span>
                    {selectedItem.trend && (
                      <span className="badge bg-white/5 text-gray-400">
                        {getTrendIcon(selectedItem.trend)} {selectedItem.trend} Trend
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedItem(null)} className="rounded-lg p-2 text-gray-400 hover:bg-white/5 hover:text-osrs-text transition-colors" aria-label="Close">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto custom-scrollbar">
              {/* Primary Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                <div className="card p-3 text-center">
                  <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-1">Buy Price</span>
                  <span className="text-lg font-mono text-osrs-text">{selectedItem.buy.toLocaleString()}</span>
                  {selectedItem.guidePrice && (
                    <div className="text-[10px] text-gray-500 mt-1 border-t border-gray-700 pt-1" title="Official GE Guide Price">
                      GE: {formatK(selectedItem.guidePrice)}
                    </div>
                  )}
                </div>
                <div className="card p-3 text-center">
                  <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-1">{isAlch ? 'High Alch' : 'Sell Price'}</span>
                  <span className="text-lg font-mono text-osrs-text">{selectedItem.sell.toLocaleString()}</span>
                </div>
                <div className="card p-3 text-center relative overflow-hidden">
                  <div className={`absolute top-0 left-0 w-1 h-full ${selectedItem.profit > 0 ? 'bg-osrs-green' : 'bg-osrs-red'}`}></div>
                  <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-1">Margin</span>
                  <span className={`text-lg font-mono font-bold ${selectedItem.profit > 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>
                    {selectedItem.profit.toLocaleString()}
                  </span>
                  {selectedItem.hourlyProfit && (
                    <span className="block text-[10px] text-osrs-gold mt-1">
                      ~{formatK(selectedItem.hourlyProfit)}/hr
                    </span>
                  )}
                </div>
                <div className="card p-3 text-center">
                  <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-1">Limit (4h)</span>
                  <span className="text-lg font-mono text-osrs-orange">
                    {selectedItem.limit === -1 ? 'Unlimited' : (selectedItem.limit > 0 ? selectedItem.limit.toLocaleString() : '?')}
                  </span>
                </div>
                <div className="card p-3 text-center col-span-2 sm:col-span-4">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs text-gray-400">24h Volume & Rates</span>
                    <span className="text-lg font-mono text-osrs-blue">
                      {selectedItem.volume ? selectedItem.volume.toLocaleString() : '?'}
                    </span>
                  </div>

                  {(selectedItem.volumeHigh !== undefined && selectedItem.volumeLow !== undefined) && (
                    <div className="grid grid-cols-2 gap-4 text-xs font-mono bg-black/20 p-2 rounded">
                      <div className="flex flex-col gap-1">
                        <span className="text-gray-500 uppercase text-[10px]">Buying Side</span>
                        <span className="text-osrs-green" title="High Price Volume">Vol: {formatK(selectedItem.volumeHigh)}</span>
                        {selectedItem.sellRate && <span className="text-gray-300">Est. Sell Rate: {Math.round(selectedItem.sellRate).toLocaleString()}/hr</span>}
                      </div>
                      <div className="flex flex-col gap-1 border-l border-gray-700 pl-4">
                        <span className="text-gray-500 uppercase text-[10px]">Selling Side</span>
                        <span className="text-osrs-red" title="Low Price Volume">Vol: {formatK(selectedItem.volumeLow)}</span>
                        {selectedItem.buyRate && <span className="text-gray-300">Est. Buy Rate: {Math.round(selectedItem.buyRate).toLocaleString()}/hr</span>}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Profit Breakdown */}
              <div className="mb-6 card p-4 font-mono text-sm">
                <div className="flex justify-between border-b border-gray-700 pb-2 mb-2">
                  <span className="text-gray-400 flex items-center gap-1"><Calculator className="w-3 h-3" /> Breakdown</span>
                  <span className="text-gray-400">Amount</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-300">{isAlch ? 'High Alch Value' : 'Sell Price'}</span>
                  <span className="text-osrs-text">{selectedItem.sell.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">- Buy Price</span>
                  <span className="text-osrs-red">-{selectedItem.buy.toLocaleString()}</span>
                </div>
                {(() => {
                  const modalRawMargin = selectedItem.sell - selectedItem.buy;
                  const modalImpliedCost = modalRawMargin - selectedItem.profit;
                  const modalHasImpliedCost = modalImpliedCost > 0;

                  if (modalHasImpliedCost) {
                    return (
                      <div className="flex justify-between">
                        <span className="text-gray-400">- {isAlch ? 'Nature Rune Cost' : 'GE Tax (2%)'}</span>
                        <span className="text-osrs-red">-{modalImpliedCost.toLocaleString()}</span>
                      </div>
                    );
                  }
                  return null;
                })()}
                <div className="flex justify-between border-t border-gray-700 pt-2 mt-2 font-bold">
                  <span className="text-osrs-gold">Net Profit</span>
                  <span className={selectedItem.profit < 0 ? 'text-osrs-red' : 'text-osrs-green'}>
                    {selectedItem.profit < 0 ? '-' : ''}{Math.abs(selectedItem.profit).toLocaleString()} gp
                  </span>
                </div>
              </div>

              <div className="mb-6">
                <YearOutlook history={data.parsedItems.find(i => i.id === selectedItem.id)?.history ?? selectedItem.history} loading={historyLoading} variant="full" />
              </div>

              {/* Price History Chart */}
              <div className="mb-6 card p-4">
                <div className="flex flex-col lg:flex-row justify-between lg:items-center mb-4 gap-4">
                  <h3 className="section-title flex items-center gap-2">
                    <LineChart className="w-5 h-5" /> Price & Volume History
                  </h3>

                  <div className="flex items-center gap-2 flex-wrap lg:flex-nowrap">
                    <div className="flex flex-wrap gap-0.5 bg-osrs-bg/70 rounded-lg p-1 border border-osrs-border">
                      {(['All', 'Year', 'Quarter', 'Month', 'Week', 'Day', '12h', '6h', '2h', '1h', '30m'] as const).map((range) => (
                        <button
                          key={range}
                          onClick={() => setTimeRange(range)}
                          className={`px-3 py-1 text-[10px] font-bold rounded transition-colors ${timeRange === range ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:text-osrs-text'}`}
                        >
                          {range}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 ml-auto lg:ml-0 bg-osrs-bg/70 p-1 rounded-lg border border-osrs-border">
                      <button
                        onClick={() => setShowMarkers(!showMarkers)}
                        className={`p-1.5 rounded transition-colors ${showMarkers ? 'text-osrs-gold bg-black/50' : 'text-gray-400 hover:text-osrs-text hover:bg-black/50'}`}
                        title={showMarkers ? "Hide Markers" : "Show Markers"}
                      >
                        <CircleDot className="w-5 h-5" />
                      </button>

                      <button
                        onClick={() => setIsExpanded(true)}
                        className="p-1.5 text-gray-400 hover:text-osrs-gold hover:bg-black/50 rounded transition-colors"
                        title="Expand Chart"
                      >
                        <Maximize2 className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>

                {loadingChart ? (
                  <div className="h-64 flex items-center justify-center text-gray-500 gap-2">
                    <Loader2 className="w-5 h-5 animate-spin" /> Fetching market history...
                  </div>
                ) : chartData.length > 0 ? (
                  <div className="flex flex-col gap-2 min-h-0 min-w-0" onWheel={(e) => handleWheel(e, chartData.length)}>
                    <div className="h-64 w-full min-w-0 min-h-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={chartData} syncId="priceVolumeSync" margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="colorHigh" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#e8b642" stopOpacity={0.1} />
                              <stop offset="95%" stopColor="#e8b642" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#3d3428" vertical={false} opacity={0.5} />
                          <XAxis
                            dataKey="timestamp"
                            type="number"
                            domain={['dataMin', 'dataMax']}
                            hide
                          />
                          <YAxis
                            yAxisId="price"
                            domain={chartYDomain}
                            stroke="#e8b642"
                            fontSize={10}
                            tickFormatter={(val) => `${formatK(val)}`}
                            orientation="right"
                            width={45}
                          />
                          <Tooltip
                            content={({ active, payload, label }) => {
                              if (active && payload && payload.length) {
                                // Access the raw data object from the first payload item
                                const data = payload[0].payload;
                                return (
                                  <div className="bg-osrs-panel/95 border border-osrs-border-strong rounded-lg p-2.5 text-xs text-osrs-text shadow-2xl backdrop-blur">
                                    <p className="font-bold mb-1 border-b border-gray-700 pb-1">{new Date(Number(label) * 1000).toLocaleString()}</p>

                                    <div className="flex items-center gap-2 mb-1">
                                      <div className="w-2 h-2 rounded-full bg-[#e8b642]"></div>
                                      <span className="text-gray-300">Offer Price (High):</span>
                                      <span className="font-mono">{data.avgHighPrice?.toLocaleString()} GP</span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <div className="w-2 h-2 rounded-full bg-[#60aaeb]"></div>
                                      <span className="text-gray-300">Request Price (Low):</span>
                                      <span className="font-mono">{data.avgLowPrice?.toLocaleString()} GP</span>
                                    </div>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Line
                            yAxisId="price"
                            type="monotone"
                            dataKey="avgHighPrice"
                            stroke="#e8b642"
                            strokeWidth={3}
                            dot={shouldRenderDots ? { r: 4, fill: '#e8b642', strokeWidth: 0 } : false}
                            connectNulls={true}
                            activeDot={{ r: 6, fill: '#e8b642', stroke: '#fff', strokeWidth: 2 }}
                            isAnimationActive={false}
                          />
                          <Line
                            yAxisId="price"
                            type="monotone"
                            dataKey="avgLowPrice"
                            stroke="#60aaeb"
                            strokeWidth={3}
                            dot={shouldRenderDots ? { r: 4, fill: '#60aaeb', strokeWidth: 0 } : false}
                            connectNulls={true}
                            activeDot={{ r: 6, fill: '#60aaeb', stroke: '#fff', strokeWidth: 2 }}
                            isAnimationActive={false}
                          />


                          {selectedItem.guidePrice && (
                            <ReferenceLine
                              yAxisId="price"
                              y={selectedItem.guidePrice}
                              stroke="#8a7e69"
                              strokeDasharray="3 3"
                            />
                          )}
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="h-40 w-full min-w-0 min-h-0">
                      <ResponsiveContainer width="100%" height="100%" debounce={100}>
                        <ComposedChart data={chartData} syncId="priceVolumeSync" margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#3d3428" vertical={false} opacity={0.5} />
                          <XAxis
                            dataKey="timestamp"
                            type="number"
                            domain={['dataMin', 'dataMax']}
                            tickFormatter={(unixTime) => {
                              const date = new Date(unixTime * 1000);
                              if (timeRange === '2h' || timeRange === '6h' || timeRange === '12h' || timeRange === 'Day') return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                              return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                            }}
                            stroke="#8a7e69"
                            fontSize={10}
                          />
                          <YAxis
                            yAxisId="volume"
                            domain={[0, 'auto']}
                            orientation="right"
                            stroke="#8a7e69"
                            fontSize={10}
                            tickFormatter={(val) => formatK(val)}
                            width={45}
                          />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#1c1813', border: '1px solid #594b37', borderRadius: 8, color: '#eee5d2', fontSize: '12px' }}
                            labelFormatter={(unixTime) => new Date(unixTime * 1000).toLocaleString()}
                            formatter={(value: number, name: string) => {
                              if (name === 'highPriceVolume') return [value.toLocaleString(), 'Buy Volume'];
                              if (name === 'lowPriceVolume') return [value.toLocaleString(), 'Sell Volume'];
                              return [value, name];
                            }}
                          />
                          <Bar yAxisId="volume" dataKey="highPriceVolume" name="Buy Volume" stackId="a" fill="#e8b642" opacity={0.8} isAnimationActive={false} />
                          <Bar yAxisId="volume" dataKey="lowPriceVolume" name="Sell Volume" stackId="a" fill="#60aaeb" opacity={0.8} isAnimationActive={false} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Stats Summary Table */}
                    {chartStats ? (
                      <div className="bg-osrs-bg/50 border border-osrs-border rounded-lg overflow-hidden">
                        <div className="grid grid-cols-3 text-center border-b border-osrs-border/30">
                          <div className="p-3 border-r border-osrs-border/30">
                            <span className="text-[10px] text-gray-500 uppercase block mb-1">Overall High</span>
                            <span className="text-sm font-mono text-osrs-text">{chartStats.overallHigh.toLocaleString()}</span>
                          </div>
                          <div className="p-3 border-r border-osrs-border/30">
                            <span className="text-[10px] text-gray-500 uppercase block mb-1">Buying High</span>
                            <span className="text-sm font-mono text-osrs-text">{chartStats.buyingHigh.toLocaleString()}</span>
                          </div>
                          <div className="p-3">
                            <span className="text-[10px] text-gray-500 uppercase block mb-1">Selling High</span>
                            <span className="text-sm font-mono text-osrs-text">{chartStats.sellingHigh.toLocaleString()}</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 text-center">
                          <div className="p-3 border-r border-osrs-border/30">
                            <span className="text-[10px] text-gray-500 uppercase block mb-1">Overall Low</span>
                            <span className="text-sm font-mono text-osrs-text font-bold text-osrs-orange">{chartStats.overallLow.toLocaleString()}</span>
                          </div>
                          <div className="p-3 border-r border-osrs-border/30">
                            <span className="text-[10px] text-gray-500 uppercase block mb-1">Buying Low</span>
                            <span className="text-sm font-mono text-osrs-text font-bold text-osrs-orange">{chartStats.buyingLow.toLocaleString()}</span>
                          </div>
                          <div className="p-3">
                            <span className="text-[10px] text-gray-500 uppercase block mb-1">Selling Low</span>
                            <span className="text-sm font-mono text-osrs-text font-bold text-osrs-orange">{chartStats.sellingLow.toLocaleString()}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center text-gray-500 p-4">No statistical data available for the current range.</div>
                    )}
                  </div>
                ) : (
                  <div className="h-48 flex items-center justify-center text-gray-500 italic">
                    No historical price data found for this item.
                  </div>
                )}
              </div>

              {/* Description */}
              <div className="mb-6">
                <h3 className="section-title mb-2 flex items-center gap-2">
                  <Info className="w-5 h-5" /> Analysis
                </h3>
                <div className="card p-4 text-gray-300 leading-relaxed text-sm">
                  {selectedItem.description ? (
                    <p>{selectedItem.description}</p>
                  ) : (
                    <p className="italic text-gray-500">No detailed analysis provided for this item.</p>
                  )}
                </div>
              </div>

              {/* External Links */}
              <h3 className="section-title mb-3">External Tools</h3>
              <div className="flex flex-wrap gap-3">
                <a
                  href={`https://oldschool.runescape.wiki/w/${selectedItem.name.replace(/\s+/g, '_')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                >
                  <Globe className="w-4 h-4" /> OSRS Wiki
                </a>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-3 border-t border-osrs-border bg-osrs-panel text-xs text-gray-500 text-center">
              Prices are estimates based on {timeframe === '5m' ? '5-minute' : '6-hour'} Wiki data intervals. Always verify before trading.
            </div>
          </div>
        </div>
        , document.body)}

      {/* Expanded Chart Modal */}
      {isExpanded && selectedItem && createPortal(
        <div data-requires-landscape className="fixed inset-0 flex items-center justify-center p-2 md:p-4 bg-black/90 backdrop-blur-md animate-fade-in" style={{ zIndex: 2100 }}>
          <div className="bg-osrs-bg border border-osrs-border-strong rounded-2xl shadow-2xl w-full h-full max-w-[98vw] max-h-[95vh] flex flex-col overflow-hidden">
            {/* Header - Two Tiered on Mobile */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between p-3 md:p-4 border-b border-osrs-border bg-osrs-panel shrink-0 gap-3">
              {/* Row 1/Left: Item Identity */}
              <div className="flex items-center justify-between lg:justify-start gap-2 md:gap-3 min-w-0">
                <div className="flex items-center gap-2 md:gap-3 min-w-0">
                  <ItemIcon name={selectedItem.name} id={selectedItem.id} size="sm" />
                  <h3 className="font-fantasy font-semibold text-osrs-text text-sm md:text-xl tracking-wide truncate">
                    {selectedItem.name}
                    <span className="text-gray-400 text-xs md:text-lg font-sans hidden md:inline ml-2 opacity-50">
                      | Price & Volume Analysis
                    </span>
                  </h3>
                </div>
                {/* Mobile-only Close button in top row */}
                <button
                  onClick={() => setIsExpanded(false)}
                  className="lg:hidden p-1.5 hover:bg-white/10 rounded-full transition-colors text-gray-400"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Row 2/Right: Controls */}
              <div className="flex items-center justify-between lg:justify-end gap-2 md:gap-4 shrink-0">
                <div className="flex flex-wrap gap-0.5 bg-osrs-bg/70 rounded-lg p-1 border border-osrs-border">
                  {(['All', 'Year', 'Quarter', 'Month', 'Week', 'Day', '12h', '6h', '2h', '1h', '30m'] as const).map((range) => (
                    <button
                      key={range}
                      onClick={() => setTimeRange(range)}
                      className={`px-2 md:px-3 py-1 text-[10px] md:text-xs font-bold rounded transition-colors whitespace-nowrap ${timeRange === range ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:text-osrs-text'}`}
                    >
                      {range}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 md:gap-2 border-l border-white/10 pl-2 md:pl-4">
                  <button
                    onClick={() => setShowMarkers(!showMarkers)}
                    className={`p-1.5 md:p-2 rounded-full transition-colors ${showMarkers ? 'text-osrs-gold bg-white/10' : 'text-gray-400 hover:text-osrs-text hover:bg-white/10'}`}
                    title="Toggle Data Points"
                  >
                    <CircleDot className="w-4 h-4 md:w-6 md:h-6" />
                  </button>

                  <button
                    onClick={() => setIsExpanded(false)}
                    className="hidden lg:flex p-1.5 md:p-2 hover:bg-white/10 rounded-full transition-colors text-gray-400 hover:text-osrs-text"
                  >
                    <X className="w-5 h-5 md:w-8 md:h-8" />
                  </button>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 p-3 md:p-6 flex flex-col gap-4 overflow-hidden bg-osrs-bg" onWheel={(e) => handleWheel(e, chartData.length)}>
              {loadingChart ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-4 text-osrs-gold bg-osrs-panel rounded-xl border border-osrs-border">
                  <Loader2 className="w-12 h-12 animate-spin opacity-50" />
                  <p className="font-fantasy text-xl animate-pulse">Consulting the Grand Exchange Archives...</p>
                </div>
              ) : chartData.length > 0 ? (
                <>
                  {/* Top: Price Chart */}
                  <div className="flex-[3] w-full min-h-[250px] min-w-0 min-h-0 bg-osrs-panel rounded-xl border border-osrs-border p-2 relative">
                    <div className="absolute top-2 left-2 z-10 bg-black/60 px-2 py-0.5 rounded text-osrs-gold text-[10px] font-bold border border-osrs-gold/30">Price History</div>
                    <div className="w-full h-full min-w-0 min-h-0">
                      <ResponsiveContainer width="100%" height="100%" debounce={100}>
                        <ComposedChart data={chartData} syncId="expandedSync">
                          <defs>
                            <linearGradient id="colorHighExp" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#e8b642" stopOpacity={0.2} />
                              <stop offset="95%" stopColor="#e8b642" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#3d3428" vertical={false} opacity={0.3} />
                          <XAxis dataKey="timestamp" type="number" domain={['dataMin', 'dataMax']} hide />
                          <YAxis
                            yAxisId="price"
                            domain={chartYDomain}
                            stroke="#e8b642"
                            fontSize={10}
                            tickFormatter={(val) => `${formatK(val)}`}
                            orientation="right"
                            tick={{ fill: '#9ca3af' }}
                            width={45}
                          />
                          <Tooltip
                            content={({ active, payload, label }) => {
                              if (active && payload && payload.length) {
                                const d = payload[0].payload;
                                return (
                                  <div className="bg-osrs-panel/95 border border-osrs-border-strong rounded-lg p-2.5 text-[10px] md:text-sm text-osrs-text shadow-2xl backdrop-blur min-w-[150px]">
                                    <p className="font-bold mb-1 border-b border-gray-700 pb-1 text-osrs-gold">{new Date(Number(label) * 1000).toLocaleString()}</p>
                                    <div className="flex justify-between gap-4">
                                      <span className="text-gray-300">Offer:</span>
                                      <span className="font-mono text-[#e8b642]">{d.avgHighPrice?.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                      <span className="text-gray-300">Request:</span>
                                      <span className="font-mono text-[#60aaeb]">{d.avgLowPrice?.toLocaleString()}</span>
                                    </div>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Line
                            yAxisId="price"
                            type="monotone"
                            dataKey="avgHighPrice"
                            stroke="#e8b642"
                            strokeWidth={2}
                            dot={showMarkers ? { r: 3, fill: '#e8b642' } : false}
                            connectNulls={true}
                            isAnimationActive={false}
                          />
                          <Line
                            yAxisId="price"
                            type="monotone"
                            dataKey="avgLowPrice"
                            stroke="#60aaeb"
                            strokeWidth={2}
                            dot={showMarkers ? { r: 3, fill: '#60aaeb' } : false}
                            connectNulls={true}
                            isAnimationActive={false}
                          />
                          {selectedItem.guidePrice && (
                            <ReferenceLine yAxisId="price" y={selectedItem.guidePrice} stroke="#8a7e69" strokeDasharray="3 3" />
                          )}
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Bottom: Volume Chart */}
                  <div className="flex-1 w-full min-h-[150px] min-w-0 min-h-0 bg-osrs-panel rounded-xl border border-osrs-border p-2 relative">
                    <div className="absolute top-2 left-2 z-10 bg-black/60 px-2 py-0.5 rounded text-osrs-blue text-[10px] font-bold border border-osrs-blue/30">Volume History</div>
                    <div className="w-full h-full min-w-0 min-h-0">
                      <ResponsiveContainer width="100%" height="100%" debounce={100}>
                        <ComposedChart data={chartData} syncId="expandedSync" margin={{ bottom: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#3d3428" vertical={false} opacity={0.3} />
                          <XAxis
                            dataKey="timestamp"
                            type="number"
                            domain={['dataMin', 'dataMax']}
                            tickFormatter={(unixTime) => {
                              const date = new Date(unixTime * 1000);
                              if (timeRange === '2h' || timeRange === '6h' || timeRange === 'Day') return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                              return date.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
                            }}
                            stroke="#8a7e69"
                            fontSize={9}
                          />
                          <YAxis yAxisId="volume" domain={[0, 'auto']} orientation="right" stroke="#8a7e69" fontSize={9} tickFormatter={formatK} width={45} />
                          <Bar yAxisId="volume" dataKey="highPriceVolume" name="Buy" stackId="a" fill="#e8b642" opacity={0.8} isAnimationActive={false} />
                          <Bar yAxisId="volume" dataKey="lowPriceVolume" name="Sell" stackId="a" fill="#60aaeb" opacity={0.8} isAnimationActive={false} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-500 italic bg-osrs-panel rounded-xl border border-osrs-border">
                  No historical data available for this timeframe.
                </div>
              )}
            </div>
          </div>
        </div>
        , document.body)}

      {/* Price Alert Modal */}
      {alertingItem && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in">
          <div className="panel trim-gold w-full max-w-md max-h-[92vh] overflow-y-auto shadow-2xl animate-in">
            <div className="bg-osrs-card px-5 py-4 flex justify-between items-center border-b border-osrs-border">
              <h3 className="section-title flex items-center gap-2">
                <Bell size={20} /> Set Price Alert
              </h3>
              <button onClick={() => setAlertingItem(null)} className="rounded-lg p-1.5 text-gray-400 hover:bg-white/5 hover:text-osrs-text" aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-3">
                <ItemIcon name={alertingItem.name} id={alertingItem.id} />
                <div className="flex-1">
                  <h2 className="text-lg font-semibold text-osrs-text leading-tight">{alertingItem.name}</h2>
                  <div className="flex items-center gap-2 mt-0.5">
                    <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">ID: {alertingItem.id}</p>
                    {alertingItem.volume < 1000 && (
                      <div className="flex items-center gap-1 text-osrs-orange animate-pulse">
                        <AlertTriangle size={10} />
                        <span className="text-[9px] font-bold uppercase">Low Volume Warning</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="label !mb-0">Alert when price is</label>
                <div className="flex gap-1 bg-osrs-bg/70 p-1 rounded-lg border border-osrs-border">
                  <button
                    onClick={() => setAlertCondition('above')}
                    className={`flex-1 py-1.5 rounded text-xs font-bold transition-all ${alertCondition === 'above' ? 'bg-osrs-raised text-osrs-gold shadow-[inset_0_0_0_1px_rgb(var(--c-gold)/0.35)]' : 'text-gray-500 hover:text-gray-200'}`}
                  >
                    Above or Equal
                  </button>
                  <button
                    onClick={() => setAlertCondition('below')}
                    className={`flex-1 py-1.5 rounded text-xs font-bold transition-all ${alertCondition === 'below' ? 'bg-osrs-raised text-osrs-gold shadow-[inset_0_0_0_1px_rgb(var(--c-gold)/0.35)]' : 'text-gray-500 hover:text-gray-200'}`}
                  >
                    Below or Equal
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="label !mb-0">On Price Type</label>
                <div className="flex gap-1 bg-osrs-bg/70 p-1 rounded-lg border border-osrs-border">
                  <button
                    onClick={() => {
                      setAlertPriceType('buy');
                      setTargetAlertPrice(defaultAlertTarget(alertingItem.marketLow, alertCondition));
                    }}
                    className={`flex-1 py-1.5 rounded text-xs font-bold transition-all ${alertPriceType === 'buy' ? 'bg-osrs-raised text-osrs-gold shadow-[inset_0_0_0_1px_rgb(var(--c-gold)/0.35)]' : 'text-gray-500 hover:text-gray-200'}`}
                  >
                    Buy (Offer)
                  </button>
                  <button
                    onClick={() => {
                      setAlertPriceType('sell');
                      setTargetAlertPrice(defaultAlertTarget(alertingItem.marketHigh, alertCondition));
                    }}
                    className={`flex-1 py-1.5 rounded text-xs font-bold transition-all ${alertPriceType === 'sell' ? 'bg-osrs-raised text-osrs-gold shadow-[inset_0_0_0_1px_rgb(var(--c-gold)/0.35)]' : 'text-gray-500 hover:text-gray-200'}`}
                  >
                    Sell (Request)
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="label !mb-0">Quick-Set Presets</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => handleQuickPreset('break-even')}
                    className="chip justify-center !text-[11px] font-semibold"
                  >
                    BREAK-EVEN
                  </button>
                  <button
                    onClick={() => handleQuickPreset('roi-3')}
                    className="chip justify-center !text-[11px] font-semibold"
                  >
                    3% ROI
                  </button>
                  <button
                    onClick={() => handleQuickPreset('stop-loss')}
                    className="chip justify-center !text-[11px] font-semibold hover:!border-osrs-red/60 hover:!text-osrs-red"
                  >
                    STOP LOSS
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="label !mb-0">Alert Type / Category</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={alertType}
                    onChange={(e) => setAlertType(e.target.value as AlertType)}
                    className="input !px-2.5 !py-1.5 text-xs"
                  >
                    {Object.values(AlertType).map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                  <select
                    value={alertCategory}
                    onChange={(e) => setAlertCategory(e.target.value as AlertCategory)}
                    className="input !px-2.5 !py-1.5 text-xs"
                  >
                    {Object.values(AlertCategory).map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-osrs-border/30">
                <div
                  onClick={() => setIsLogBuy(!isLogBuy)}
                  className="flex justify-between items-center cursor-pointer group"
                >
                  <div className="flex items-center gap-2">
                    <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isLogBuy ? 'bg-osrs-gold border-osrs-gold' : 'border-osrs-border-strong group-hover:border-osrs-gold/50'}`}>
                      {isLogBuy && <ShieldCheck size={12} className="text-black" />}
                    </div>
                    <span className="text-xs font-bold text-gray-300">Log this as a Buy (Active Flip)</span>
                  </div>
                </div>

                {isLogBuy && (
                  <div className="grid grid-cols-2 gap-3 animate-in slide-in-from-top-2 duration-200">
                    <div className="space-y-1">
                      <label className="label !mb-0 !text-[10px]">Purchase Price</label>
                      <input
                        type="number"
                        value={purchasePrice}
                        onChange={(e) => setPurchasePrice(Number(e.target.value))}
                        className="input !px-2.5 !py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="label !mb-0 !text-[10px]">Quantity</label>
                      <input
                        type="number"
                        value={quantity}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                        className="input !px-2.5 !py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="label !mb-0">Target Price (GP)</label>
                <div className="relative">
                  <input
                    type="number"
                    value={targetAlertPrice}
                    onChange={(e) => setTargetAlertPrice(Number(e.target.value))}
                    className="input font-mono"
                    placeholder="Enter price..."
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-osrs-orange font-bold pointer-events-none">
                    GP
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setTargetAlertPrice(prev => prev + 1000)}
                    className="chip !text-[11px] font-mono"
                  >+1k</button>
                  <button
                    onClick={() => setTargetAlertPrice(prev => prev + 10000)}
                    className="chip !text-[11px] font-mono"
                  >+10k</button>
                  <button
                    onClick={() => setTargetAlertPrice(prev => prev + 100000)}
                    className="chip !text-[11px] font-mono"
                  >+100k</button>
                  <button
                    onClick={() => setTargetAlertPrice(prev => Math.max(0, prev - 1000))}
                    className="chip !text-[11px] font-mono ml-auto"
                  >-1k</button>
                </div>
              </div>
            </div>

            <div className="px-5 py-4 bg-osrs-card border-t border-osrs-border flex gap-3">
              <button
                onClick={() => setAlertingItem(null)}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  addAlert({
                    id: alertingItem.id,
                    name: alertingItem.name,
                    targetPrice: targetAlertPrice,
                    initialPrice: alertPriceType === 'buy' ? alertingItem.marketLow : alertingItem.marketHigh,
                    priceType: alertPriceType,
                    condition: alertCondition,
                    alertType: alertType,
                    category: alertCategory,
                    isTrackingFlip: isLogBuy,
                    purchasePrice: isLogBuy ? purchasePrice : undefined,
                    quantity: isLogBuy ? quantity : undefined
                  });
                  setAlertingItem(null);
                }}
                className="btn-primary flex-1"
              >
                Set Alert
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResultsDisplay;
