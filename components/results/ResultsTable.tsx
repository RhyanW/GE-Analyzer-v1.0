import React from 'react';
import { Bell, NotebookPen } from 'lucide-react';
import WatchButton from '../WatchButton';
import ItemIcon from './ItemIcon';
import TrendBadge from './TrendBadge';
import { formatK, HISTORY_TONE, limitText, profitClass, signed } from './format';
import { describeHistory } from '../../services/history';
import { ParsedItem } from '../../types';

interface Props {
  items: ParsedItem[];
  isAlch: boolean;
  isRefreshing: boolean;
  historyLoading: boolean;
  maxProfit: number;
  alertIds: Set<number>;
  onOpen: (item: ParsedItem) => void;
  onAlert: (item: ParsedItem) => void;
  onLogTrade?: (item: ParsedItem) => void;
}

const YearCell: React.FC<{ item: ParsedItem; historyLoading: boolean }> = ({ item, historyLoading }) => {
  if (!item.history) return <span className="text-gray-600">{historyLoading && item.history === undefined ? '…' : '–'}</span>;
  const d = describeHistory(item.history);
  return (
    <div className="leading-tight">
      <p className={HISTORY_TONE[d.position.tone]}>{d.position.label}</p>
      {d.seasonal && <p className={`text-[11px] ${HISTORY_TONE[d.seasonal.tone]}`} title={d.seasonal.label}>Last yr {d.pct(item.history.seasonalNext30d!)}</p>}
    </div>
  );
};

const iconBtn = (on = false) =>
  `rounded-md p-1.5 transition-colors ${on ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:bg-white/5 hover:text-osrs-gold'}`;

/**
 * Table view. On wide screens a full table; on phones a compact list with the numbers
 * that matter, since a 10-column table would need sideways scrolling.
 */
const ResultsTable: React.FC<Props> = ({ items, isAlch, isRefreshing, historyLoading, maxProfit, alertIds, onOpen, onAlert, onLogTrade }) => (
  <div className={`panel overflow-hidden transition-opacity ${isRefreshing ? 'opacity-70' : ''}`}>
    {/* Phones */}
    <ul className="divide-y divide-osrs-border/60 md:hidden" aria-label="Results">
      {items.map(item => (
        <li key={item.id} className={`flex items-center gap-3 px-3 py-2.5 ${item.profit > maxProfit ? 'opacity-40' : ''}`}>
          <button type="button" onClick={() => onOpen(item)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <ItemIcon name={item.name} id={item.id} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-osrs-text">{item.name}</span>
              <span className="block truncate font-mono text-[11px] text-gray-500">
                {formatK(item.buy)} → {formatK(item.sell)} · lim {limitText(item.limit)}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className={`block font-mono text-sm font-semibold ${profitClass(item.profit)}`}>{signed(item.profit)}</span>
              <span className="block font-mono text-[11px] text-osrs-gold">{item.hourlyProfit ? `${formatK(item.hourlyProfit)}/h` : `${(item.roi ?? 0).toFixed(1)}%`}</span>
            </span>
          </button>
          <WatchButton item={item} />
          <button type="button" onClick={() => onAlert(item)} className={iconBtn(alertIds.has(item.id))} aria-label={`Set price alert for ${item.name}`}>
            <Bell className={`h-4 w-4 ${alertIds.has(item.id) ? 'fill-current' : ''}`} />
          </button>
        </li>
      ))}
    </ul>

    {/* Wider screens */}
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[980px] text-sm">
        <thead>
          <tr className="border-b border-osrs-border bg-osrs-bg/40 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            <th scope="col" className="px-4 py-3">Item</th>
            <th scope="col" className="px-3 py-3 text-right">Buy</th>
            <th scope="col" className="px-3 py-3 text-right">{isAlch ? 'Alch value' : 'Sell'}</th>
            <th scope="col" className="px-3 py-3 text-right">{isAlch ? 'Per cast' : 'Margin'}</th>
            <th scope="col" className="px-3 py-3 text-right">ROI</th>
            <th scope="col" className="px-3 py-3 text-right">Limit</th>
            <th scope="col" className="px-3 py-3 text-right">24h vol</th>
            <th scope="col" className="px-3 py-3 text-right">Est. /hr</th>
            <th scope="col" className="px-3 py-3">12 months</th>
            <th scope="col" className="px-3 py-3"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-osrs-border/60">
          {items.map(item => {
            const hasAlert = alertIds.has(item.id);
            return (
              <tr key={item.id} onClick={() => onOpen(item)}
                className={`cursor-pointer transition-colors hover:bg-osrs-raised/50 ${item.profit > maxProfit ? 'opacity-40 hover:opacity-100' : ''}`}>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <ItemIcon name={item.name} id={item.id} />
                    <div className="min-w-0">
                      {/* A real button so the row opens from the keyboard too */}
                      <button type="button" onClick={e => { e.stopPropagation(); onOpen(item); }} className="block truncate text-left font-medium text-osrs-text hover:text-osrs-gold focus-visible:text-osrs-gold">
                        {item.name}
                      </button>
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
                <td className="px-3 py-2.5 text-xs"><YearCell item={item} historyLoading={historyLoading} /></td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  <WatchButton item={item} />
                  {onLogTrade && (
                    <button type="button" onClick={e => { e.stopPropagation(); onLogTrade(item); }} className={iconBtn()} aria-label={`Log a trade of ${item.name}`} title="Log trade">
                      <NotebookPen className="h-4 w-4" />
                    </button>
                  )}
                  <button type="button" onClick={e => { e.stopPropagation(); onAlert(item); }} className={iconBtn(hasAlert)} aria-label={`Set price alert for ${item.name}`} title="Price alert">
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
);

export default ResultsTable;
