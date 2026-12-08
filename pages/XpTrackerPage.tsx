import React, { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LineChart as LineIcon, Loader2 } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PlayerSearch from '../components/PlayerSearch';
import { EmptyState, Notice, Segmented, StatTile } from '../components/ui';
import { toolForPath } from '../config/tools';
import { usePlayerLookup } from '../hooks/usePlayerLookup';
import { fetchWomGains, fetchWomPlayer, fetchWomTimeline, metricName, WomGains, WomPeriod, WomTimelinePoint } from '../services/wom';
import { axisFormatter, formatCompact } from '../utils/format';

const PERIODS: Array<{ value: WomPeriod; label: string }> = [
    { value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' },
];

const skillIcon = (metric: string) => {
    const name = metric === 'runecrafting' ? 'Runecraft' : metric === 'overall' ? 'Stats' : metric.charAt(0).toUpperCase() + metric.slice(1);
    return `https://oldschool.runescape.wiki/images/${name}_icon.png`;
};

const AXIS = { stroke: '#8a7e69', fontSize: 11 };

const XpTrackerPage: React.FC = () => {
    const player = usePlayerLookup(fetchWomPlayer);
    const [period, setPeriod] = useState<WomPeriod>('week');
    const [gains, setGains] = useState<WomGains | null>(null);
    const [metric, setMetric] = useState('overall');
    const [timeline, setTimeline] = useState<WomTimelinePoint[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const name = player.player;

    useEffect(() => {
        if (!name) return;
        let cancelled = false;
        setLoading(true);
        setError(null);
        fetchWomGains(name, period)
            .then(g => { if (!cancelled) setGains(g); })
            .catch(err => { if (!cancelled) setError(err?.message || 'Could not load gains.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [name, period, player.data]);

    useEffect(() => {
        if (!name) return;
        let cancelled = false;
        setTimeline(null);
        fetchWomTimeline(name, metric, period)
            .then(t => { if (!cancelled) setTimeline([...t].reverse()); })
            .catch(() => { if (!cancelled) setTimeline([]); });
        return () => { cancelled = true; };
    }, [name, metric, period, player.data]);

    const skills = useMemo(() => {
        if (!gains) return [];
        return Object.values(gains.data.skills)
            .filter(s => s.metric !== 'overall')
            .sort((a, b) => b.experience.gained - a.experience.gained);
    }, [gains]);
    const overall = gains?.data.skills.overall;
    const levelsGained = skills.reduce((s, x) => s + Math.max(0, x.level.gained), 0);
    const active = skills.filter(s => s.experience.gained > 0);
    const chart = (timeline ?? []).map(p => ({ t: new Date(p.date).getTime(), value: p.value }));
    const chartGained = chart.length > 1 ? chart[chart.length - 1].value - chart[0].value : 0;
    const yTick = useMemo(() => axisFormatter(chart.map(c => c.value)), [timeline]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div>
            <PageHeader tool={toolForPath('/xp')!} />
            <PlayerSearch username={player.username} onChange={player.setUsername} onSubmit={player.lookup} loading={player.loading} />
            {(player.error || error) && <Notice tone="error" title="Couldn't load this player" className="mb-6">{player.error || error}</Notice>}

            {!name && !player.loading && !player.error && (
                <EmptyState icon={LineIcon} title="Track any player's gains">
                    Looking a player up records a snapshot on Wise Old Man, so gains build up over time even if they weren't tracked before.
                </EmptyState>
            )}
            {player.loading && !name && <p className="py-16 text-center text-sm text-gray-500"><Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-osrs-blue" />Updating from the hiscores…</p>}

            {name && player.data && (
                <>
                    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="text-sm text-gray-400">Gains for</p>
                            <p className="font-fantasy text-2xl font-semibold tracking-wide text-osrs-gold">{player.data.displayName}</p>
                        </div>
                        <Segmented value={period} onChange={setPeriod} options={PERIODS} />
                    </div>

                    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <StatTile label="XP gained" value={overall ? formatCompact(overall.experience.gained) : '–'} tone="gold" hint={overall ? `${formatCompact(overall.experience.end)} total` : undefined} />
                        <StatTile label="Levels gained" value={levelsGained} tone="good" hint={overall ? `total level ${overall.level.end.toLocaleString()}` : undefined} />
                        <StatTile label="Efficient hours" value={overall?.ehp ? overall.ehp.gained.toFixed(1) : '–'} tone="blue" hint="EHP gained" />
                        <StatTile
                            label="Overall rank"
                            value={overall ? overall.rank.end.toLocaleString() : '–'}
                            hint={overall && overall.rank.gained !== 0 ? `${overall.rank.gained < 0 ? 'up' : 'down'} ${Math.abs(overall.rank.gained).toLocaleString()}` : 'no change'}
                        />
                    </div>

                    {gains && !gains.startsAt && (
                        <Notice tone="info" className="mb-6">
                            Wise Old Man has no earlier snapshot for this period yet. Gains appear once the player has been looked up at least twice.
                        </Notice>
                    )}

                    <section className="panel mb-6 p-5">
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <h2 className="section-title flex items-center gap-2">
                                <img src={skillIcon(metric)} alt="" className="h-5 w-5" onError={e => ((e.target as HTMLImageElement).style.display = 'none')} />
                                {metric === 'overall' ? 'Total XP' : `${metricName(metric)} XP`}
                            </h2>
                            {metric !== 'overall' && <button onClick={() => setMetric('overall')} className="text-xs font-semibold text-osrs-gold hover:underline">Show total</button>}
                        </div>
                        <div className="h-56">
                            {timeline === null ? (
                                <p className="pt-20 text-center text-sm text-gray-500"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></p>
                            ) : chart.length < 2 || chartGained === 0 ? (
                                <p className="pt-20 text-center text-sm text-gray-500">
                                    {chart.length < 2 ? 'Not enough snapshots in this period to draw a line.' : `No XP gained this ${period}.`}
                                </p>
                            ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={chart}>
                                        <defs>
                                            <linearGradient id="xpFill" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#60aaeb" stopOpacity={0.35} />
                                                <stop offset="100%" stopColor="#60aaeb" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid stroke="#3d3428" vertical={false} />
                                        <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} {...AXIS} tickLine={false}
                                            tickFormatter={t => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' })} />
                                        <YAxis {...AXIS} tickFormatter={yTick} width={64} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
                                        <Tooltip
                                            contentStyle={{ background: 'rgb(37 32 25)', border: '1px solid rgb(89 75 55)', borderRadius: 8, fontSize: 12 }}
                                            labelFormatter={t => new Date(t as number).toLocaleString()}
                                            formatter={(v: number) => [v.toLocaleString(), 'XP']}
                                        />
                                        <Area dataKey="value" stroke="#60aaeb" strokeWidth={2} fill="url(#xpFill)" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </section>

                    <section className="panel overflow-hidden">
                        <div className="flex items-center justify-between border-b border-osrs-border px-4 py-3">
                            <h2 className="section-title">Skills</h2>
                            <p className="text-xs text-gray-500">{loading ? 'Loading…' : `${active.length} trained · click a skill to chart it`}</p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[520px] text-sm">
                                <thead className="text-left text-[11px] uppercase tracking-wider text-gray-500">
                                    <tr><th className="px-4 py-2">Skill</th><th className="px-3 py-2 text-right">XP gained</th><th className="px-3 py-2 text-right">Level</th><th className="px-3 py-2 text-right">EHP</th><th className="px-4 py-2 text-right">Rank change</th></tr>
                                </thead>
                                <tbody className="divide-y divide-osrs-border/60">
                                    {skills.map(s => {
                                        const gained = s.experience.gained > 0;
                                        return (
                                            <tr key={s.metric} onClick={() => setMetric(s.metric)}
                                                className={`cursor-pointer transition-colors hover:bg-osrs-raised/50 ${metric === s.metric ? 'bg-osrs-gold/5' : ''} ${gained ? '' : 'text-gray-600'}`}>
                                                <td className="px-4 py-2">
                                                    <span className="flex items-center gap-2"><img src={skillIcon(s.metric)} alt="" className="h-4 w-4" />{metricName(s.metric)}</span>
                                                </td>
                                                <td className={`px-3 py-2 text-right font-mono ${gained ? 'font-semibold text-osrs-gold' : ''}`}>{gained ? `+${s.experience.gained.toLocaleString()}` : '0'}</td>
                                                <td className="px-3 py-2 text-right font-mono">
                                                    {s.level.gained > 0 ? <><span className="text-gray-500">{s.level.start}→</span><span className="text-osrs-green">{s.level.end}</span></> : s.level.end}
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono">{s.ehp && s.ehp.gained > 0 ? s.ehp.gained.toFixed(2) : '–'}</td>
                                                <td className={`px-4 py-2 text-right font-mono ${s.rank.gained < 0 ? 'text-osrs-green' : s.rank.gained > 0 ? 'text-osrs-red' : ''}`}>
                                                    {s.rank.gained === 0 ? '–' : `${s.rank.gained < 0 ? '▲' : '▼'} ${Math.abs(s.rank.gained).toLocaleString()}`}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </>
            )}
        </div>
    );
};

export default XpTrackerPage;
