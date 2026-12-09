import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { refreshPrices } from '../services/market';
import { formatAge, useNow, usePricesUpdatedAt, useServiceProblems } from '../hooks/useDataStatus';

const STALE_MS = 5 * 60_000;

/**
 * Header indicator: how old the shared prices are, a refresh button, and a warning when
 * the Wiki or Wise Old Man is down or rate-limiting.
 */
const DataStatus: React.FC = () => {
    const updatedAt = usePricesUpdatedAt();
    const problems = useServiceProblems();
    const now = useNow(5_000);
    const [open, setOpen] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onDown);
        window.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
    }, [open]);

    const refresh = async () => {
        setRefreshing(true);
        try { await refreshPrices(); } catch { /* shown as a problem */ } finally { setRefreshing(false); }
    };

    const age = updatedAt ? now - updatedAt : null;
    const stale = age !== null && age > STALE_MS;
    const dot = problems.length ? 'bg-osrs-red' : stale ? 'bg-osrs-yellow' : updatedAt ? 'bg-osrs-green' : 'bg-gray-600';
    const label = problems.length ? 'Data problem' : age === null ? 'Prices' : `Prices ${formatAge(age)} ago`;

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                aria-label={`Data status: ${label}`}
                data-testid="data-status"
                className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-white/5 ${problems.length ? 'text-osrs-red' : 'text-gray-400'}`}
            >
                <span className="relative flex h-2 w-2">
                    {problems.length > 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-osrs-red opacity-60" />}
                    <span className={`relative inline-flex h-2 w-2 rounded-full ${dot}`} />
                </span>
                <span className="hidden font-mono lg:inline">{label}</span>
            </button>

            {open && (
                <div className="panel trim-gold absolute right-0 top-full z-50 mt-3 w-[300px] p-4 text-sm shadow-2xl animate-fade-in-up" role="dialog" aria-label="Data status">
                    <p className="section-title !text-base mb-2">Live data</p>
                    <p className="text-xs text-gray-400">
                        {updatedAt
                            ? <>Prices downloaded <span className="font-mono text-osrs-text">{formatAge(age!)}</span> ago and shared by every tool. They refresh on their own about once a minute when a tool needs them.</>
                            : 'No prices downloaded yet. Open a market tool or refresh now.'}
                    </p>

                    {problems.length > 0 && (
                        <ul className="mt-3 space-y-2">
                            {problems.map(p => (
                                <li key={p.id} className="flex gap-2 rounded-lg border border-osrs-red/30 bg-osrs-red/10 p-2.5 text-xs text-gray-200">
                                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-osrs-red" />
                                    <span>
                                        {p.message}
                                        <span className="mt-0.5 block text-[11px] text-gray-500">
                                            {formatAge(now - p.at)} ago{p.okAt ? ` · last worked ${formatAge(now - p.okAt)} ago` : ''}
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}

                    <button type="button" onClick={refresh} disabled={refreshing} className="btn-secondary mt-4 w-full py-2 text-xs">
                        {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                        {refreshing ? 'Refreshing…' : 'Refresh prices now'}
                    </button>
                    <p className="mt-2 text-[11px] text-gray-600">Results already on screen keep their prices until you scan again.</p>
                </div>
            )}
        </div>
    );
};

export default DataStatus;
