import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Star, X } from 'lucide-react';
import { ItemImg } from './ui';
import { useWatchlist } from '../hooks/useWatchlist';
import { useLatestPrices, usePricesUpdatedAt } from '../hooks/useDataStatus';
import { AveragePrice, fetchAveragePrices, fetchItemMapping, rankItemMatches } from '../services/market';
import { removeFromWatchlist, toggleWatch, watchStats } from '../services/watchlist';
import { calculateGeTax } from '../utils/tax';
import { formatCompact } from '../utils/format';
import { MembershipStatus, RiskLevel, WikiItemMapping } from '../types';
import { NO_FILTERS, scanToParams } from '../utils/scanLink';

/** A Flipper scan of just this item, at a max cash stack so the budget never hides it. */
const flipperLink = (name: string) => `/flipper?${scanToParams({
    budget: '2147m', membership: MembershipStatus.P2P, risk: RiskLevel.HIGH, resultCount: 10,
    filters: NO_FILTERS, itemName: name, itemExact: true,
})}`;

const AddItem: React.FC<{ watchedIds: Set<number> }> = ({ watchedIds }) => {
    const [items, setItems] = useState<WikiItemMapping[]>([]);
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    useEffect(() => { fetchItemMapping().then(setItems).catch(() => setItems([])); }, []);
    const matches = useMemo(() => rankItemMatches(items, query, 6).filter(i => !watchedIds.has(i.id)), [items, query, watchedIds]);

    const add = (item: WikiItemMapping) => { toggleWatch(item); setQuery(''); setOpen(false); };

    return (
        <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input
                className="input py-2 pl-9 text-sm" placeholder="Add an item…" aria-label="Add an item to your watchlist" autoComplete="off"
                value={query}
                onChange={e => { setQuery(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                onKeyDown={e => { if (e.key === 'Enter' && matches[0]) { e.preventDefault(); add(matches[0]); } }}
            />
            {open && matches.length > 0 && (
                <ul className="panel absolute right-0 z-20 mt-1 w-full overflow-hidden py-1 shadow-xl">
                    {matches.map(i => (
                        <li key={i.id}>
                            <button type="button" onMouseDown={() => add(i)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-osrs-raised">
                                <ItemImg id={i.id} size={20} /> <span className="truncate">{i.name}</span> <Plus className="ml-auto h-3.5 w-3.5 text-gray-500" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

/** Live prices for the items the player has starred. */
const WatchlistPanel: React.FC = () => {
    const watchlist = useWatchlist();
    const prices = useLatestPrices();
    const updatedAt = usePricesUpdatedAt();
    const [averages, setAverages] = useState<Record<number, AveragePrice>>({});
    useEffect(() => {
        if (!watchlist.length) return;
        let cancelled = false;
        fetchAveragePrices('24h').then(a => { if (!cancelled) setAverages(a); }).catch(() => {});
        return () => { cancelled = true; };
    }, [watchlist.length > 0, updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
    const watchedIds = useMemo(() => new Set(watchlist.map(w => w.id)), [watchlist]);

    return (
        <section aria-labelledby="watchlist-title" className="mb-10">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-osrs-border pb-2">
                <h2 id="watchlist-title" className="section-title flex items-center gap-2 !text-xl">
                    <Star className="h-5 w-5" /> Watchlist
                </h2>
                <AddItem watchedIds={watchedIds} />
            </div>

            {watchlist.length === 0 ? (
                <p className="rounded-lg border border-dashed border-osrs-border px-4 py-5 text-sm text-gray-500">
                    Add items here, or star them in the <Link to="/flipper" className="text-osrs-gold hover:underline">Flipper</Link>, to follow their live prices and margins.
                </p>
            ) : (
                <div className="panel overflow-x-auto">
                    <table className="w-full min-w-[560px] text-sm">
                        <thead className="text-left text-[11px] uppercase tracking-wider text-gray-500">
                            <tr className="border-b border-osrs-border">
                                <th className="px-4 py-2">Item</th>
                                <th className="px-3 py-2 text-right">Buy</th>
                                <th className="px-3 py-2 text-right">Sell</th>
                                <th className="px-3 py-2 text-right">Margin after tax</th>
                                <th className="px-3 py-2 text-right">vs 24h avg</th>
                                <th className="px-3 py-2 text-right">24h volume</th>
                                <th className="w-10" />
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-osrs-border/60">
                            {watchlist.map(w => {
                                const s = watchStats(prices?.[w.id], averages[w.id], calculateGeTax);
                                const change = s.change24h;
                                return (
                                    <tr key={w.id}>
                                        <td className="px-4 py-2">
                                            <Link to={flipperLink(w.name)} className="flex items-center gap-2 hover:text-osrs-gold" title="Open in the Flipper">
                                                <ItemImg id={w.id} size={24} /> <span className="truncate">{w.name}</span>
                                            </Link>
                                        </td>
                                        <td className="px-3 py-2 text-right font-mono text-gray-300">{s.buy !== null ? s.buy.toLocaleString() : '–'}</td>
                                        <td className="px-3 py-2 text-right font-mono text-gray-300">{s.sell !== null ? s.sell.toLocaleString() : '–'}</td>
                                        <td className={`px-3 py-2 text-right font-mono font-semibold ${s.margin === null ? 'text-gray-500' : s.margin >= 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>
                                            {s.margin === null ? '–' : `${s.margin >= 0 ? '+' : ''}${s.margin.toLocaleString()}`}
                                            {s.roi !== null && <span className="ml-1 text-[11px] font-normal text-gray-500">{s.roi.toFixed(1)}%</span>}
                                        </td>
                                        <td className={`px-3 py-2 text-right font-mono ${change === null ? 'text-gray-500' : change >= 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>
                                            {change === null ? '–' : `${change >= 0 ? '+' : ''}${(change * 100).toFixed(1)}%`}
                                        </td>
                                        <td className="px-3 py-2 text-right font-mono text-gray-400">{s.volume24h ? formatCompact(s.volume24h) : '–'}</td>
                                        <td className="pr-2 text-right">
                                            <button type="button" onClick={() => removeFromWatchlist(w.id)} className="rounded p-1.5 text-gray-600 hover:text-osrs-red" aria-label={`Remove ${w.name} from watchlist`}>
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
};

export default WatchlistPanel;
