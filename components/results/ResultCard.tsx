import React from 'react';
import { AlertOctagon, ArrowRight, Bell, Coins, NotebookPen } from 'lucide-react';
import ItemIcon from './ItemIcon';
import TrendBadge from './TrendBadge';
import YearOutlook from '../YearOutlook';
import WatchButton from '../WatchButton';
import { formatK, limitText, profitClass, signed } from './format';
import { getNextLevelXp } from '../../services/osrs';
import { ParsedItem, PlayerStats } from '../../types';

const XP_PER_CAST = 65;
const CASTS_PER_HOUR = 1200;

/** Time to the next Magic level alching this item, limited by its GE buy limit. */
const levelingStats = (playerStats: PlayerStats, limit: number) => {
  const level = playerStats.magic.level;
  const nextLevelXp = getNextLevelXp(level);
  if (nextLevelXp === 0) return null; // 99
  const xpNeeded = nextLevelXp - playerStats.magic.xp;
  const geLimitPerHour = limit > 0 ? limit / 4 : CASTS_PER_HOUR;
  const perHour = Math.min(CASTS_PER_HOUR, geLimitPerHour);
  return {
    xpNeeded,
    hoursToLevel: (xpNeeded / (perHour * XP_PER_CAST)).toFixed(1),
    isGeLimited: geLimitPerHour < CASTS_PER_HOUR && limit > 0,
    nextLevel: level + 1,
    perHour,
  };
};

interface Props {
  item: ParsedItem;
  isAlch: boolean;
  historyLoading: boolean;
  isOutlier: boolean;
  hasAlert: boolean;
  isTracking: boolean;
  playerStats?: PlayerStats | null;
  onOpen: (item: ParsedItem) => void;
  onAlert: (item: ParsedItem) => void;
  onLogTrade?: (item: ParsedItem) => void;
}

const ResultCard: React.FC<Props> = ({ item, isAlch, historyLoading, isOutlier, hasAlert, isTracking, playerStats, onOpen, onAlert, onLogTrade }) => {
  const impliedCost = item.sell - item.buy - item.profit;
  const leveling = isAlch && playerStats ? levelingStats(playerStats, item.limit) : null;

  return (
    <article
      data-testid="item-card"
      onClick={() => onOpen(item)}
      className={`card group relative flex cursor-pointer flex-col p-4 shadow-stone transition-all duration-150 hover:-translate-y-0.5
        ${isAlch ? 'hover:border-osrs-magic/50' : 'hover:border-osrs-gold/50'}
        ${isOutlier ? 'border-dashed opacity-50 hover:opacity-100' : ''}`}
    >
      {isOutlier && (
        <span className="badge absolute -top-2.5 right-3 border border-osrs-border-strong bg-osrs-raised text-gray-300">
          <AlertOctagon className="h-3 w-3" /> Outlier
        </span>
      )}

      <header className="flex items-start gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-osrs-border bg-osrs-bg/60">
          <ItemIcon name={item.name} id={item.id} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold leading-snug text-osrs-text transition-colors group-hover:text-osrs-gold" title={item.name}>
            {/* The name is the card's keyboard target */}
            <button type="button" onClick={e => { e.stopPropagation(); onOpen(item); }} className="max-w-full truncate text-left focus-visible:text-osrs-gold">
              {item.name}
            </button>
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <TrendBadge trend={item.trend} />
            <span className={`badge ${isAlch ? 'bg-osrs-magic/10 text-osrs-magic' : (item.roi ?? 0) < 0 ? 'bg-osrs-red/10 text-osrs-red' : 'bg-osrs-green/10 text-osrs-green'}`}>
              ROI {(item.roi ?? 0).toFixed(1)}%
            </span>
            {isTracking && (
              <span className="badge bg-osrs-yellow/10 text-osrs-yellow" title="You are tracking a flip on this item"><Coins className="h-3 w-3" /> Tracking</span>
            )}
          </div>
        </div>
        <div className="-mr-1 -mt-1 flex shrink-0">
          <WatchButton item={item} />
          {onLogTrade && (
            <button type="button" onClick={e => { e.stopPropagation(); onLogTrade(item); }}
              className="rounded-md p-1.5 text-gray-500 transition-colors hover:bg-white/5 hover:text-osrs-gold"
              aria-label={`Log a trade of ${item.name}`} title="Log trade">
              <NotebookPen className="h-4 w-4" />
            </button>
          )}
          <button type="button" onClick={e => { e.stopPropagation(); onAlert(item); }}
            className={`rounded-md p-1.5 transition-colors ${hasAlert ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:bg-white/5 hover:text-osrs-gold'}`}
            aria-label={`Set price alert for ${item.name}`} title={hasAlert ? 'Alert active, add another' : 'Set price alert'}>
            <Bell className={`h-4 w-4 ${hasAlert ? 'fill-current' : ''}`} />
          </button>
        </div>
      </header>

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

      <p className="mt-3 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
        {impliedCost > 0 && <span>{isAlch ? 'Nature rune' : 'GE tax'} <span className="font-mono text-gray-400">−{impliedCost.toLocaleString()}</span></span>}
        {item.limit > 0 && <span>Max per 4h <span className="font-mono text-gray-400">{formatK(item.profit * item.limit)}</span></span>}
        {isAlch && item.limit > 0 && <span className="text-osrs-magic/80">+{(item.limit * XP_PER_CAST).toLocaleString()} XP / 4h</span>}
      </p>

      <YearOutlook history={item.history} loading={historyLoading} />

      {leveling && (
        <div className="mt-3 rounded-lg border border-osrs-magic/30 bg-osrs-magic/10 px-3 py-2 text-xs"
          title={`65 XP per cast at up to ~1,200 casts/hr. This item allows ${Math.floor(leveling.perHour).toLocaleString()} casts/hr.`}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-semibold text-osrs-magic"><ArrowRight className="h-3 w-3" /> Level {leveling.nextLevel}</span>
            <span className="font-mono text-gray-300">{leveling.hoursToLevel} h</span>
          </div>
          <p className="mt-0.5 text-gray-500">
            {leveling.xpNeeded.toLocaleString()} XP to go
            {leveling.isGeLimited && <span className="text-osrs-orange"> · limited by GE limit</span>}
          </p>
        </div>
      )}
    </article>
  );
};

export default React.memo(ResultCard);
