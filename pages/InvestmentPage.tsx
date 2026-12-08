import React, { useMemo, useState } from 'react';
import { AlertTriangle, PiggyBank, Search } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import YearOutlook from '../components/YearOutlook';
import { EmptyState, ItemImg, Notice, Segmented } from '../components/ui';
import { toolForPath } from '../config/tools';
import { InvestmentIdea, InvestmentScan, scanInvestments } from '../services/investments';
import { MembershipStatus } from '../types';
import { formatCompact, formatPct, parseGP } from '../utils/format';

type SortKey = 'signal' | 'upside' | 'seasonal' | 'turnover';
const SORTS: Record<SortKey, { label: string; value: (i: InvestmentIdea) => number }> = {
    signal: { label: 'Signal', value: i => i.signal },
    upside: { label: 'Upside', value: i => i.netReturnAtAverage },
    seasonal: { label: 'Seasonal', value: i => i.history.seasonalNext30d ?? -Infinity },
    turnover: { label: 'Liquidity', value: i => i.dailyTurnover },
};

const pctClass = (v: number | null) => (v === null ? 'text-gray-500' : v > 0 ? 'text-osrs-green' : v < 0 ? 'text-osrs-red' : 'text-gray-400');

const IdeaCard: React.FC<{ idea: InvestmentIdea }> = ({ idea }) => {
    const [open, setOpen] = useState(false);
    const h = idea.history;
    return (
        <article className="card flex flex-col p-4">
            <header className="flex items-start gap-3">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-osrs-border bg-osrs-bg/60">
                    <ItemImg id={idea.id} size={32} />
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold text-osrs-text" title={idea.name}>{idea.name}</h3>
                    <p className="text-xs text-gray-500">{formatCompact(idea.dailyTurnover)} gp traded / day</p>
                </div>
                <span className="badge bg-osrs-green/10 text-osrs-green" title="Half the gap to the recent average, half last year's move, less tax">
                    Signal {formatPct(idea.signal, 0)}
                </span>
            </header>

            <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-osrs-border bg-osrs-border text-xs">
                {[
                    { label: 'Buy now', value: idea.price.toLocaleString(), cls: 'text-gray-200' },
                    { label: 'Recovery target', value: Math.round(idea.target).toLocaleString(), cls: 'text-osrs-gold' },
                    { label: 'Return at target', value: formatPct(idea.netReturnAtAverage), cls: pctClass(idea.netReturnAtAverage), hint: 'after 2% tax' },
                    { label: 'This time last year', value: h.seasonalNext30d === null ? '–' : formatPct(h.seasonalNext30d, 0), cls: pctClass(h.seasonalNext30d), hint: 'next 30 days' },
                ].map(s => (
                    <div key={s.label} className="bg-osrs-card px-3 py-2">
                        <dt className="text-[10px] uppercase tracking-wider text-gray-500">{s.label}</dt>
                        <dd className={`mt-0.5 font-mono font-medium ${s.cls}`}>{s.value}{s.hint && <span className="ml-1 font-sans text-[10px] text-gray-500">{s.hint}</span>}</dd>
                    </div>
                ))}
            </dl>

            <p className="mt-3 text-xs text-gray-400">
                Buy <span className="font-mono text-gray-200">{idea.units.toLocaleString()}</span> for{' '}
                <span className="font-mono text-gray-200">{formatCompact(idea.units * idea.price)}</span> →{' '}
                <span className="font-mono text-osrs-green">+{formatCompact(idea.profitAtAverage)}</span> if it recovers
                <span className="text-gray-600"> · limit {idea.limit.toLocaleString()}/4h</span>
            </p>

            {idea.warnings.length > 0 && (
                <ul className="mt-2 space-y-1">
                    {idea.warnings.map(w => (
                        <li key={w} className="flex items-start gap-1.5 text-[11px] text-osrs-orange"><AlertTriangle className="mt-px h-3 w-3 shrink-0" />{w}</li>
                    ))}
                </ul>
            )}

            <button onClick={() => setOpen(!open)} className="mt-3 self-start text-xs font-semibold text-osrs-gold hover:underline">
                {open ? 'Hide' : 'Show'} 12-month view
            </button>
            {open && <div className="mt-3"><YearOutlook history={h} variant="full" /></div>}
        </article>
    );
};

const InvestmentPage: React.FC = () => {
    const [budgetInput, setBudgetInput] = useState('50m');
    const [membership, setMembership] = useState<MembershipStatus>(MembershipStatus.P2P);
    const [liquidity, setLiquidity] = useState<'5000000' | '20000000' | '100000000'>('20000000');
    const [poolSize, setPoolSize] = useState(150);
    const [scan, setScan] = useState<InvestmentScan | null>(null);
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sort, setSort] = useState<SortKey>('signal');
    const [showDeclining, setShowDeclining] = useState(false);

    const run = async (e?: React.FormEvent) => {
        e?.preventDefault();
        setError(null);
        setScan(null);
        setProgress({ done: 0, total: poolSize });
        try {
            const result = await scanInvestments(
                { budget: parseGP(budgetInput), membership, minDailyTurnover: Number(liquidity), poolSize },
                (done, total) => setProgress({ done, total })
            );
            setScan(result);
        } catch (err: any) {
            setError(err?.message || 'The scan failed. Try again in a minute.');
        } finally {
            setProgress(null);
        }
    };

    const ideas = useMemo(() => {
        if (!scan) return [];
        const list = scan.ideas.filter(i => showDeclining || !i.declining);
        return [...list].sort((a, b) => SORTS[sort].value(b) - SORTS[sort].value(a));
    }, [scan, sort, showDeclining]);
    const hiddenDeclining = scan ? scan.ideas.filter(i => i.declining).length : 0;

    return (
        <div>
            <PageHeader tool={toolForPath('/investments')!} />

            <form onSubmit={run} className="panel trim-gold mb-6 grid gap-4 p-5 md:grid-cols-[1fr_auto_auto_auto] md:items-end">
                <div>
                    <label className="label" htmlFor="inv-budget">Budget</label>
                    <input id="inv-budget" className="input font-mono" value={budgetInput} onChange={e => setBudgetInput(e.target.value)} placeholder="e.g. 50m" />
                </div>
                <div>
                    <p className="label">Members</p>
                    <Segmented
                        value={membership}
                        onChange={setMembership}
                        options={[{ value: MembershipStatus.F2P, label: 'F2P' }, { value: MembershipStatus.P2P, label: 'Members' }]}
                    />
                </div>
                <div>
                    <p className="label">Traded per day</p>
                    <Segmented
                        value={liquidity}
                        onChange={setLiquidity}
                        options={[{ value: '5000000', label: '5M+' }, { value: '20000000', label: '20M+' }, { value: '100000000', label: '100M+' }]}
                    />
                </div>
                <button type="submit" className="btn-primary md:w-44" disabled={!!progress}>
                    <Search className="h-4 w-4" /> {progress ? 'Scanning…' : 'Find investments'}
                </button>
                <div className="md:col-span-4">
                    <label className="label" htmlFor="inv-pool">Items to check: <span className="font-mono text-osrs-text">{poolSize}</span> most traded</label>
                    <input id="inv-pool" type="range" min={50} max={300} step={25} value={poolSize} onChange={e => setPoolSize(Number(e.target.value))} className="w-full accent-[rgb(var(--c-gold))]" />
                    <p className="mt-1 text-xs text-gray-500">Each item needs a year of prices from the Wiki, so bigger scans take longer.</p>
                </div>
            </form>

            {error && <Notice tone="error" title="Scan failed" className="mb-6">{error}</Notice>}

            {progress && (
                <div className="panel mb-6 p-5">
                    <p className="text-sm text-gray-300">Loading 12-month prices… <span className="font-mono">{progress.done}/{progress.total}</span></p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-osrs-bg">
                        <div className="h-full rounded-full bg-osrs-gold transition-all" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
                    </div>
                </div>
            )}

            {!scan && !progress && !error && (
                <EmptyState icon={PiggyBank} title="Buy low, hold, sell at normal prices">
                    Finds actively traded items priced below their recent average, and checks how they moved at this time last year.
                    These are signals from past prices, not guarantees.
                </EmptyState>
            )}

            {scan && (
                <>
                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-sm text-gray-400">
                            <span className="font-mono text-osrs-text">{ideas.length}</span> ideas from {scan.checked} liquid items
                            {!showDeclining && hiddenDeclining > 0 && (
                                <> · <button className="text-osrs-gold hover:underline" onClick={() => setShowDeclining(true)}>show {hiddenDeclining} in a long decline</button></>
                            )}
                            {showDeclining && <> · <button className="text-osrs-gold hover:underline" onClick={() => setShowDeclining(false)}>hide long declines</button></>}
                        </p>
                        <Segmented value={sort} onChange={setSort} options={(Object.keys(SORTS) as SortKey[]).map(k => ({ value: k, label: SORTS[k].label }))} />
                    </div>
                    {ideas.length === 0 ? (
                        <EmptyState icon={PiggyBank} title="Nothing below its recent average">Try a lower liquidity filter or a bigger scan.</EmptyState>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                            {ideas.map(i => <IdeaCard key={i.id} idea={i} />)}
                        </div>
                    )}
                    <p className="mt-6 text-xs text-gray-500">
                        Recovery target is the lower of the 12-month and 90-day averages. "This time last year" is one year of data, so treat it as a hint.
                        Units are capped at your budget and one day of buy limits.
                    </p>
                </>
            )}
        </div>
    );
};

export default InvestmentPage;
