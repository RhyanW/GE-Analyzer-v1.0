import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Bell, Check, Loader2, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { EmptyState, ItemImg, Notice, Segmented } from '../components/ui';
import { toolForPath } from '../config/tools';
import { fetchMovers, Mover } from '../services/movers';
import { addAlert, getAlerts } from '../services/alerts';
import { AlertCategory, AlertType, MembershipStatus } from '../types';
import { formatCompact, formatPct } from '../utils/format';

const REFRESH_MS = 5 * 60 * 1000;

const MoverRow: React.FC<{ m: Mover; kind: 'crash' | 'spike'; watched: boolean; onWatch: (m: Mover) => void }> = ({ m, kind, watched, onWatch }) => (
    <li className="flex items-center gap-3 px-4 py-3">
        <ItemImg id={m.id} size={30} />
        <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-osrs-text" title={m.name}>{m.name}</p>
            <p className="font-mono text-[11px] text-gray-500">
                {formatCompact(m.dayPrice)} → <span className="text-gray-300">{formatCompact(m.hourPrice)}</span>
                <span className="text-gray-600"> · {m.hourTrades.toLocaleString()} trades last hour</span>
            </p>
        </div>
        <div className="text-right">
            <p className={`font-mono text-sm font-semibold ${kind === 'crash' ? 'text-osrs-red' : 'text-osrs-green'}`}>{formatPct(m.change)}</p>
            <p
                className={`text-[11px] ${m.volumeRatio >= 2 ? 'font-semibold text-osrs-orange' : 'text-gray-500'}`}
                title="Trades in the last hour compared with a normal hour"
            >
                {m.volumeRatio.toFixed(1)}× volume
            </p>
        </div>
        <button
            onClick={() => onWatch(m)}
            disabled={watched}
            className={`rounded-md p-1.5 transition-colors ${watched ? 'text-osrs-gold' : 'text-gray-500 hover:bg-white/5 hover:text-osrs-gold'}`}
            title={kind === 'crash' ? 'Alert me when it recovers to its 24h average' : 'Alert me when it falls back to its 24h average'}
            aria-label={`Watch ${m.name}`}
        >
            {watched ? <Check className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
        </button>
    </li>
);

const MarketMoversPage: React.FC = () => {
    const [membership, setMembership] = useState<MembershipStatus>(MembershipStatus.P2P);
    const [minPrice, setMinPrice] = useState<'100' | '1000' | '100000'>('1000');
    const [minTrades, setMinTrades] = useState<'20' | '100' | '500'>('100');
    const [surgeOnly, setSurgeOnly] = useState(false);
    const [data, setData] = useState<Awaited<ReturnType<typeof fetchMovers>> | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [updated, setUpdated] = useState<Date | null>(null);
    const [watched, setWatched] = useState<Set<number>>(() => new Set(getAlerts().map(a => a.id)));

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setData(await fetchMovers({ membership, minPrice: Number(minPrice), minHourlyTrades: Number(minTrades) }));
            setUpdated(new Date());
        } catch (err: any) {
            setError(err?.message || 'Could not load prices.');
        } finally {
            setLoading(false);
        }
    }, [membership, minPrice, minTrades]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        const id = setInterval(load, REFRESH_MS);
        return () => clearInterval(id);
    }, [load]);

    const watch = (m: Mover, kind: 'crash' | 'spike') => {
        const now = Math.round(m.latestPrice ?? m.hourPrice);
        addAlert({
            id: m.id,
            name: m.name,
            targetPrice: Math.round(m.dayPrice),
            initialPrice: now,
            priceType: kind === 'crash' ? 'sell' : 'buy',
            condition: kind === 'crash' ? 'above' : 'below',
            alertType: AlertType.PRICE,
            category: kind === 'crash' ? AlertCategory.INVESTMENT : AlertCategory.PANIC_SELL,
        });
        setWatched(prev => new Set(prev).add(m.id));
    };

    const filter = (list: Mover[]) => (surgeOnly ? list.filter(m => m.volumeRatio >= 2) : list).slice(0, 25);

    return (
        <div>
            <PageHeader
                tool={toolForPath('/movers')!}
                actions={
                    <button onClick={load} className="btn-secondary" disabled={loading}>
                        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Refresh
                    </button>
                }
            />

            <div className="panel mb-6 flex flex-wrap items-end gap-4 p-4">
                <div>
                    <p className="label">Members</p>
                    <Segmented value={membership} onChange={setMembership} options={[{ value: MembershipStatus.F2P, label: 'F2P' }, { value: MembershipStatus.P2P, label: 'Members' }]} />
                </div>
                <div>
                    <p className="label">Min price</p>
                    <Segmented value={minPrice} onChange={setMinPrice} options={[{ value: '100', label: '100' }, { value: '1000', label: '1K' }, { value: '100000', label: '100K' }]} />
                </div>
                <div>
                    <p className="label">Trades last hour</p>
                    <Segmented value={minTrades} onChange={setMinTrades} options={[{ value: '20', label: '20+' }, { value: '100', label: '100+' }, { value: '500', label: '500+' }]} />
                </div>
                <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-gray-300">
                    <input type="checkbox" checked={surgeOnly} onChange={e => setSurgeOnly(e.target.checked)} className="accent-[rgb(var(--c-gold))]" />
                    Only on 2× normal volume
                </label>
                <p className="ml-auto pb-2 text-xs text-gray-500">
                    {updated ? `Updated ${updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · refreshes every 5 min` : ''}
                </p>
            </div>

            {error && <Notice tone="error" title="Couldn't load prices" className="mb-6">{error}</Notice>}

            {!data && loading && <p className="py-16 text-center text-sm text-gray-500"><Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-osrs-orange" />Comparing the last hour with the last day…</p>}

            {data && (
                <div className="grid gap-5 lg:grid-cols-2">
                    {([
                        { kind: 'crash' as const, title: 'Crashes', icon: TrendingDown, list: filter(data.crashes), cls: 'text-osrs-red' },
                        { kind: 'spike' as const, title: 'Spikes', icon: TrendingUp, list: filter(data.spikes), cls: 'text-osrs-green' },
                    ]).map(col => (
                        <section key={col.kind} className="panel overflow-hidden">
                            <h2 className={`flex items-center gap-2 border-b border-osrs-border px-4 py-3 font-fantasy text-lg font-semibold tracking-wide ${col.cls}`}>
                                <col.icon className="h-5 w-5" /> {col.title}
                            </h2>
                            {col.list.length === 0 ? (
                                <EmptyState icon={Activity} title="Nothing moving" className="m-4 border-0">Loosen the filters to see smaller moves.</EmptyState>
                            ) : (
                                <ul className="divide-y divide-osrs-border/60">
                                    {col.list.map(m => <MoverRow key={m.id} m={m} kind={col.kind} watched={watched.has(m.id)} onWatch={x => watch(x, col.kind)} />)}
                                </ul>
                            )}
                        </section>
                    ))}
                </div>
            )}

            <p className="mt-6 text-xs text-gray-500">
                Compares the last hour's average buy and sell prices with the last 24 hours. Both sides must move the same way and the smaller move is shown,
                so a few odd trades can't fake a move. High volume usually means a real reaction to news or an update; low volume can be manipulation.
            </p>
        </div>
    );
};

export default MarketMoversPage;
