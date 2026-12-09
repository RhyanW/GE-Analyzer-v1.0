import React, { useEffect, useState } from 'react';
import { Check, Coins } from 'lucide-react';
import { ItemImg } from './ui';
import { useLatestPrices } from '../hooks/useDataStatus';
import { getAlerts, getAlertLivePrice, markTrackedFlipSold, removeAlert, trackedFlipStats } from '../services/alerts';
import { KEYS } from '../services/storage';
import { formatCompact, parseGP } from '../utils/format';
import { PriceAlert } from '../types';

const trackedBuys = () => getAlerts().filter(a => a.isTrackingFlip && a.purchasePrice && a.quantity);

const signedClass = (n: number) => (n >= 0 ? 'text-osrs-green' : 'text-osrs-red');

const PositionRow: React.FC<{ alert: PriceAlert; live: number | null }> = ({ alert, live }) => {
    const [sellAt, setSellAt] = useState('');
    const price = sellAt.trim() ? parseGP(sellAt) : live;
    const stats = trackedFlipStats(alert, price);

    return (
        <li className="flex flex-wrap items-center gap-3 px-4 py-3">
            <ItemImg id={alert.id} size={28} />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-osrs-text">{alert.name}</p>
                <p className="font-mono text-[11px] text-gray-500">
                    {alert.quantity!.toLocaleString()} bought at {alert.purchasePrice!.toLocaleString()}
                    {live ? <> · selling now at {live.toLocaleString()}</> : null}
                </p>
            </div>
            <span className={`w-24 text-right font-mono text-sm font-semibold ${stats ? signedClass(stats.totalProfit) : 'text-gray-500'}`} title="Profit after tax at the sell price">
                {stats ? `${stats.totalProfit >= 0 ? '+' : ''}${formatCompact(stats.totalProfit)}` : '–'}
            </span>
            <input
                className="input w-28 py-1.5 font-mono text-xs" inputMode="decimal" aria-label={`Price ${alert.name} sold at`}
                placeholder={live ? live.toLocaleString() : 'sold at'} value={sellAt} onChange={e => setSellAt(e.target.value)}
            />
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={!price}
                onClick={() => price && markTrackedFlipSold(alert, price)} title="Move it to the ledger at this price">
                <Check className="h-3.5 w-3.5" /> Sold
            </button>
            <button type="button" className="btn-ghost px-2 py-1.5 text-xs text-gray-500 hover:text-osrs-red"
                onClick={() => { if (confirm(`Stop tracking ${alert.name} without logging it?`)) removeAlert(alert.id, alert.targetPrice); }}>
                Drop
            </button>
        </li>
    );
};

/** Buys still being sold, valued at live prices. "Sold" moves one into the ledger. */
const OpenPositions: React.FC = () => {
    const [positions, setPositions] = useState<PriceAlert[]>(trackedBuys);
    const prices = useLatestPrices();

    useEffect(() => {
        const refresh = () => setPositions(trackedBuys());
        const onStorage = (e: StorageEvent) => { if (e.key === KEYS.alerts) refresh(); };
        window.addEventListener('priceAlertsUpdated', refresh);
        window.addEventListener('storage', onStorage);
        return () => {
            window.removeEventListener('priceAlertsUpdated', refresh);
            window.removeEventListener('storage', onStorage);
        };
    }, []);

    if (!positions.length) return null;

    const live = (a: PriceAlert) => getAlertLivePrice({ priceType: 'sell' }, prices?.[a.id]);
    const invested = positions.reduce((s, a) => s + a.purchasePrice! * a.quantity!, 0);
    const unrealised = positions.reduce((s, a) => s + (trackedFlipStats(a, live(a))?.totalProfit ?? 0), 0);

    return (
        <section className="panel mb-6 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-osrs-border px-4 py-3">
                <h2 className="section-title flex items-center gap-2"><Coins className="h-4 w-4" /> Open positions</h2>
                <p className="text-xs text-gray-500">
                    {formatCompact(invested)} tied up ·{' '}
                    <span className={`font-mono font-semibold ${signedClass(unrealised)}`}>{unrealised >= 0 ? '+' : ''}{formatCompact(unrealised)}</span> if sold now
                </p>
            </div>
            <ul className="divide-y divide-osrs-border/60">
                {positions.map(a => <PositionRow key={`${a.id}-${a.targetPrice}-${a.createdAt}`} alert={a} live={live(a)} />)}
            </ul>
        </section>
    );
};

export default OpenPositions;
