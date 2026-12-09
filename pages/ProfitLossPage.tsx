import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileUp, Plus, Trash2, Wallet } from 'lucide-react';
import OpenPositions from '../components/OpenPositions';
import { downloadText } from '../services/storage';
import PageHeader from '../components/PageHeader';
import { EmptyState, ItemImg, Notice, Segmented, StatTile } from '../components/ui';
import { toolForPath } from '../config/tools';
import { addCompletedFlip, clearFlipHistory, getFlipHistory, importFlips, removeFlip } from '../services/alerts';
import { fetchItemMapping } from '../services/market';
import { flipProfit, ledgerToCsv, parseLedgerCsv, summarizeLedger } from '../services/ledger';
import { calculateGeTax } from '../utils/tax';
import { formatCompact, formatPct, parseGP } from '../utils/format';
import { CompletedFlip, WikiItemMapping } from '../types';

const AXIS = { stroke: '#8a7e69', fontSize: 11 };
const TOOLTIP = { contentStyle: { background: 'rgb(37 32 25)', border: '1px solid rgb(89 75 55)', borderRadius: 8, fontSize: 12 }, labelStyle: { color: '#eee5d2' } };

const LogFlipForm: React.FC<{ items: WikiItemMapping[] }> = ({ items }) => {
    const [name, setName] = useState('');
    const [qty, setQty] = useState('');
    const [buy, setBuy] = useState('');
    const [sell, setSell] = useState('');
    const item = items.find(i => i.name.toLowerCase() === name.trim().toLowerCase());
    const q = parseGP(qty), b = parseGP(buy), s = parseGP(sell);
    const preview = item && q > 0 && b > 0 && s > 0 ? flipProfit(b, s, q) : null;

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!item || preview === null) return;
        addCompletedFlip({
            id: item.id, name: item.name, purchasePrice: b, sellPrice: s, quantity: q,
            profit: preview, roi: ((s - calculateGeTax(s) - b) / b) * 100,
        });
        setName(''); setQty(''); setBuy(''); setSell('');
    };

    return (
        <form onSubmit={submit} className="panel trim-gold grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
            <div>
                <label className="label" htmlFor="log-item">Item</label>
                <input id="log-item" list="log-items" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Start typing an item…" autoComplete="off" />
                <datalist id="log-items">
                    {name.length >= 2 && items.filter(i => i.name.toLowerCase().includes(name.toLowerCase())).slice(0, 30).map(i => <option key={i.id} value={i.name} />)}
                </datalist>
            </div>
            <div>
                <label className="label" htmlFor="log-qty">Quantity</label>
                <input id="log-qty" className="input font-mono" value={qty} onChange={e => setQty(e.target.value)} placeholder="1000" inputMode="numeric" />
            </div>
            <div>
                <label className="label" htmlFor="log-buy">Bought at</label>
                <input id="log-buy" className="input font-mono" value={buy} onChange={e => setBuy(e.target.value)} placeholder="each" />
            </div>
            <div>
                <label className="label" htmlFor="log-sell">Sold at</label>
                <input id="log-sell" className="input font-mono" value={sell} onChange={e => setSell(e.target.value)} placeholder="each" />
            </div>
            <button type="submit" className="btn-primary" disabled={preview === null}>
                <Plus className="h-4 w-4" /> Log flip
            </button>
            <p className="text-xs text-gray-500 sm:col-span-2 lg:col-span-5">
                {preview !== null
                    ? <>Profit after tax: <span className={`font-mono font-semibold ${preview >= 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>{preview.toLocaleString()} gp</span></>
                    : name && !item ? 'Pick an item from the list.' : 'Flips marked as sold in Market Watch are added automatically.'}
            </p>
        </form>
    );
};

const ProfitLossPage: React.FC = () => {
    const [history, setHistory] = useState<CompletedFlip[]>(getFlipHistory);
    const [items, setItems] = useState<WikiItemMapping[]>([]);
    const [days, setDays] = useState<'7' | '30' | '90'>('30');

    useEffect(() => {
        const refresh = () => setHistory(getFlipHistory());
        window.addEventListener('flipHistoryUpdated', refresh);
        fetchItemMapping().then(setItems).catch(() => setItems([]));
        return () => window.removeEventListener('flipHistoryUpdated', refresh);
    }, []);

    const s = useMemo(() => summarizeLedger(history, Number(days)), [history, days]);
    const chartData = s.daily.map(d => ({ ...d, label: d.date.slice(5) }));

    const exportCsv = () => downloadText(`flips-${new Date().toISOString().slice(0, 10)}.csv`, ledgerToCsv(history), 'text/csv');

    const fileRef = useRef<HTMLInputElement>(null);
    const [importNote, setImportNote] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
    const importCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
            const mapping = items.length ? items : await fetchItemMapping();
            const { flips, skipped } = parseLedgerCsv(await file.text(), mapping);
            const added = importFlips(flips);
            const dupes = flips.length - added;
            const parts = [`Imported ${added.toLocaleString()} flip${added === 1 ? '' : 's'}.`];
            if (dupes) parts.push(`${dupes.toLocaleString()} already in the ledger.`);
            if (skipped.length) {
                const shown = skipped.slice(0, 3).map(s => `row ${s.row}: ${s.reason}`).join('; ');
                parts.push(`Skipped ${skipped.length.toLocaleString()} (${shown}${skipped.length > 3 ? '; …' : ''}).`);
            }
            setImportNote({ tone: added || !skipped.length ? 'info' : 'error', text: parts.join(' ') });
        } catch (err) {
            setImportNote({ tone: 'error', text: err instanceof Error ? err.message : 'Could not read that file.' });
        }
    };

    return (
        <div>
            <PageHeader
                tool={toolForPath('/ledger')!}
                actions={(
                    <>
                        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={importCsv} />
                        <button onClick={() => fileRef.current?.click()} className="btn-secondary" title="Add flips from a CSV file"><FileUp className="h-4 w-4" /> Import</button>
                        {history.length > 0 && <>
                        <button onClick={exportCsv} className="btn-secondary"><Download className="h-4 w-4" /> CSV</button>
                        <button onClick={() => { if (confirm('Delete every logged flip?')) clearFlipHistory(); }} className="btn-ghost text-gray-500 hover:text-osrs-red">Reset</button>
                        </>}
                    </>
                )}
            />

            {importNote && <Notice tone={importNote.tone} className="mb-6">{importNote.text}</Notice>}

            <OpenPositions />

            <div className="mb-6"><LogFlipForm items={items} /></div>

            {history.length === 0 ? (
                <EmptyState icon={Wallet} title="No flips logged yet">
                    Log a flip above, or track a buy when setting a price alert and mark it as sold from Market Watch.
                </EmptyState>
            ) : (
                <>
                    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <StatTile label="Total profit" value={formatCompact(s.profit)} tone={s.profit >= 0 ? 'gold' : 'bad'} hint={`${s.flips} flips`} />
                        <StatTile label="Win rate" value={formatPct(s.winRate, 0, false)} tone={s.winRate >= 0.5 ? 'good' : 'bad'} hint={`average ROI ${s.avgRoi.toFixed(1)}%`} />
                        <StatTile label="Tax paid" value={formatCompact(s.taxPaid)} hint={`on ${formatCompact(s.invested)} invested`} />
                        <StatTile label="Best flip" value={s.best ? `+${formatCompact(s.best.profit)}` : '–'} tone="good" hint={s.best?.name} />
                    </div>

                    <section className="panel mb-6 p-5">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <h2 className="section-title">Profit by day</h2>
                            <Segmented value={days} onChange={setDays} options={[{ value: '7', label: '7d' }, { value: '30', label: '30d' }, { value: '90', label: '90d' }]} />
                        </div>
                        <div className="h-56">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={chartData}>
                                    <CartesianGrid stroke="#3d3428" vertical={false} />
                                    <XAxis dataKey="label" {...AXIS} tickLine={false} />
                                    <YAxis {...AXIS} tickFormatter={formatCompact} width={52} tickLine={false} axisLine={false} />
                                    <Tooltip {...TOOLTIP} formatter={(v: number) => [`${v.toLocaleString()} gp`, 'Profit']} cursor={{ fill: 'rgb(255 255 255 / 0.04)' }} />
                                    <Bar dataKey="profit" radius={[3, 3, 0, 0]}>
                                        {chartData.map(d => <Cell key={d.date} fill={d.profit >= 0 ? '#e8b642' : '#ef5c4e'} />)}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                        <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-gray-500">Running total</h3>
                        <div className="h-32">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={chartData}>
                                    <XAxis dataKey="label" hide />
                                    <YAxis {...AXIS} tickFormatter={formatCompact} width={52} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
                                    <Tooltip {...TOOLTIP} formatter={(v: number) => [`${v.toLocaleString()} gp`, 'Total']} />
                                    <Line dataKey="cumulative" stroke="#5ecc6e" strokeWidth={2} dot={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </section>

                    <div className="grid gap-6 lg:grid-cols-2">
                        <section className="panel overflow-hidden">
                            <h2 className="section-title border-b border-osrs-border px-4 py-3">By item</h2>
                            <div className="max-h-[420px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-sm">
                                    <thead className="sticky top-0 bg-osrs-panel text-left text-[11px] uppercase tracking-wider text-gray-500">
                                        <tr><th className="px-4 py-2">Item</th><th className="px-3 py-2 text-right">Flips</th><th className="px-3 py-2 text-right">Profit</th><th className="px-4 py-2 text-right">ROI</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-osrs-border/60">
                                        {s.items.map(i => (
                                            <tr key={i.id}>
                                                <td className="px-4 py-2"><span className="flex items-center gap-2"><ItemImg id={i.id} size={22} /><span className="truncate">{i.name}</span></span></td>
                                                <td className="px-3 py-2 text-right font-mono text-gray-400">{i.flips}</td>
                                                <td className={`px-3 py-2 text-right font-mono font-semibold ${i.profit >= 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>{formatCompact(i.profit)}</td>
                                                <td className="px-4 py-2 text-right font-mono text-gray-400">{i.roi.toFixed(1)}%</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        <section className="panel overflow-hidden">
                            <h2 className="section-title border-b border-osrs-border px-4 py-3">Recent flips</h2>
                            <ul className="max-h-[420px] divide-y divide-osrs-border/60 overflow-y-auto custom-scrollbar">
                                {history.slice(0, 200).map(f => (
                                    <li key={f.timestamp} className="group flex items-center gap-3 px-4 py-2.5">
                                        <ItemImg id={f.id} size={24} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm text-osrs-text">{f.name}</p>
                                            <p className="font-mono text-[11px] text-gray-500">
                                                {f.quantity.toLocaleString()} × {formatCompact(f.purchasePrice)} → {formatCompact(f.sellPrice)} · {new Date(f.timestamp).toLocaleDateString()}
                                            </p>
                                        </div>
                                        <span className={`font-mono text-sm font-semibold ${f.profit >= 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>{f.profit >= 0 ? '+' : ''}{formatCompact(f.profit)}</span>
                                        <button onClick={() => removeFlip(f.timestamp)} className="rounded p-1 text-gray-600 opacity-0 transition-opacity hover:text-osrs-red group-hover:opacity-100 focus:opacity-100" aria-label={`Delete ${f.name} flip`}>
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </div>
                </>
            )}
        </div>
    );
};

export default ProfitLossPage;
