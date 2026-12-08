import React from 'react';
import { CalendarRange, Loader2 } from 'lucide-react';
import { PriceHistorySummary } from '../types';
import { describeHistory } from '../services/history';

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const TONE = { good: 'text-osrs-green', bad: 'text-osrs-red', neutral: 'text-gray-400' } as const;
const TONE_BADGE = { good: 'bg-osrs-green/10 text-osrs-green', bad: 'bg-osrs-red/10 text-osrs-red', neutral: 'bg-white/5 text-gray-400' } as const;

const gp = (v: number) =>
    v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${(v / 1e3).toFixed(1)}K` : Math.round(v).toLocaleString();

const Sparkline: React.FC<{ values: number[]; className?: string }> = ({ values, className = '' }) => {
    if (values.length < 2) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 26}`).join(' ');
    return (
        <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={className} aria-hidden="true">
            <polyline points={pts} fill="none" stroke="rgb(var(--c-gold))" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
    );
};

interface YearOutlookProps {
    history: PriceHistorySummary | null | undefined;
    loading?: boolean;
    variant?: 'compact' | 'full';
}

/** 12-month price position, momentum and last year's seasonal move for one item. */
const YearOutlook: React.FC<YearOutlookProps> = ({ history, loading, variant = 'compact' }) => {
    if (history === undefined) {
        return loading ? (
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-gray-500">
                <Loader2 className="h-3 w-3 animate-spin" /> Loading 12-month history…
            </p>
        ) : null;
    }
    if (history === null) {
        return variant === 'full' ? <p className="text-xs text-gray-500">Not enough trade history for a 12-month view.</p> : null;
    }

    const d = describeHistory(history);
    // The bar is a price scale from the yearly low to high, so place today's price on it linearly
    const range = history.high12m - history.low12m;
    const linear = range > 0 ? (history.current - history.low12m) / range : 0.5;
    const markerLeft = `${Math.min(98, Math.max(2, linear * 100))}%`;

    if (variant === 'compact') {
        return (
            <div className="mt-3 rounded-lg border border-osrs-border bg-osrs-bg/40 px-3 py-2" title={`12-month range ${gp(history.low12m)} – ${gp(history.high12m)}`}>
                <div className="flex items-center justify-between gap-2">
                    <span className={`badge ${TONE_BADGE[d.position.tone]}`}>{d.position.label}</span>
                    <Sparkline values={history.weekly} className="h-5 w-20" />
                </div>
                {d.seasonal && <p className={`mt-1.5 text-[11px] ${TONE[d.seasonal.tone]}`}>{d.seasonal.label}</p>}
            </div>
        );
    }

    const known = history.monthly.filter((m): m is number => m !== null);
    const mMin = Math.min(...known);
    const mMax = Math.max(...known);
    const thisMonth = new Date().getUTCMonth();

    return (
        <section className="card p-4">
            <h3 className="section-title !text-base mb-4 flex items-center gap-2">
                <CalendarRange className="h-4 w-4" /> 12-month view
            </h3>

            {/* Where today sits in the yearly range */}
            <div>
                <div className="flex justify-between text-[11px] text-gray-500">
                    <span>Low <span className="font-mono text-gray-300">{gp(history.low12m)}</span></span>
                    <span className={TONE[d.position.tone]}>{d.position.label}</span>
                    <span>High <span className="font-mono text-gray-300">{gp(history.high12m)}</span></span>
                </div>
                <div className="relative mt-1.5 h-2 rounded-full bg-gradient-to-r from-osrs-green/40 via-osrs-gold/30 to-osrs-red/40">
                    <span className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-osrs-text shadow" style={{ left: markerLeft }} />
                </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                {[
                    { label: 'Now', value: gp(history.current), cls: 'text-osrs-text' },
                    { label: '12-mo average', value: gp(history.avg12m), cls: 'text-gray-300' },
                    { label: '30 days', value: history.change30d === null ? '–' : d.pct(history.change30d), cls: history.change30d === null ? 'text-gray-500' : history.change30d >= 0 ? 'text-osrs-green' : 'text-osrs-red' },
                    { label: '90 days', value: history.change90d === null ? '–' : d.pct(history.change90d), cls: history.change90d === null ? 'text-gray-500' : history.change90d >= 0 ? 'text-osrs-green' : 'text-osrs-red' },
                ].map(s => (
                    <div key={s.label} className="rounded-lg bg-osrs-bg/60 p-2.5">
                        <dt className="text-[10px] uppercase tracking-wider text-gray-500">{s.label}</dt>
                        <dd className={`mt-0.5 font-mono text-sm font-semibold ${s.cls}`}>{s.value}</dd>
                    </div>
                ))}
            </dl>

            {/* Average price by month */}
            <div className="mt-4">
                <p className="mb-2 text-[11px] text-gray-500">Average price by month</p>
                <div className="flex h-20 items-end gap-1">
                    {history.monthly.map((m, i) => {
                        const h = m === null ? 0 : mMax === mMin ? 60 : 15 + ((m - mMin) / (mMax - mMin)) * 85;
                        return (
                            <div key={i} className="flex flex-1 flex-col items-center gap-1" title={m === null ? 'No data' : `${gp(m)} gp`}>
                                <div
                                    className={`w-full rounded-t ${i === thisMonth ? 'bg-osrs-gold' : 'bg-osrs-border-strong'}`}
                                    style={{ height: `${h}%` }}
                                />
                                <span className={`text-[10px] ${i === thisMonth ? 'text-osrs-gold' : 'text-gray-500'}`}>{MONTHS[i]}</span>
                            </div>
                        );
                    })}
                </div>
            </div>

            {d.seasonal && (
                <p className={`mt-4 text-sm ${TONE[d.seasonal.tone]}`}>
                    {d.seasonal.label}.{' '}
                    <span className="text-xs text-gray-500">Based on one year of data, so treat this as a hint rather than a forecast.</span>
                </p>
            )}
        </section>
    );
};

export default YearOutlook;
