import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Skull, Search } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PlayerSearch from '../components/PlayerSearch';
import { EmptyState, ItemImg, Notice, Segmented, StatTile } from '../components/ui';
import { toolForPath } from '../config/tools';
import { usePlayerLookup } from '../hooks/usePlayerLookup';
import { fetchWomGains, fetchWomPlayer, metricName, WomGains, WomPeriod } from '../services/wom';

const CLUES: Array<{ metric: string; label: string; icon: number }> = [
    { metric: 'clue_scrolls_beginner', label: 'Beginner', icon: 23182 },
    { metric: 'clue_scrolls_easy', label: 'Easy', icon: 2677 },
    { metric: 'clue_scrolls_medium', label: 'Medium', icon: 2801 },
    { metric: 'clue_scrolls_hard', label: 'Hard', icon: 2722 },
    { metric: 'clue_scrolls_elite', label: 'Elite', icon: 12073 },
    { metric: 'clue_scrolls_master', label: 'Master', icon: 19835 },
];

const MILESTONES = [1, 10, 25, 50, 100, 250, 500, 1000, 2000, 2500, 5000, 10000, 25000, 50000];
const nextMilestone = (n: number) => MILESTONES.find(m => m > n) ?? Math.ceil((n + 1) / 10000) * 10000;
const prevMilestone = (n: number) => [...MILESTONES].reverse().find(m => m <= n) ?? 0;

type Sort = 'kills' | 'gained' | 'name';

const BossTrackerPage: React.FC = () => {
    const player = usePlayerLookup(fetchWomPlayer);
    const [period, setPeriod] = useState<WomPeriod>('week');
    const [gains, setGains] = useState<WomGains | null>(null);
    const [sort, setSort] = useState<Sort>('kills');
    const [query, setQuery] = useState('');
    const name = player.player;

    useEffect(() => {
        if (!name) return;
        let cancelled = false;
        setGains(null);
        fetchWomGains(name, period).then(g => { if (!cancelled) setGains(g); }).catch(() => { if (!cancelled) setGains(null); });
        return () => { cancelled = true; };
    }, [name, period, player.data]);

    const snapshot = player.data?.latestSnapshot?.data;
    const bosses = useMemo(() => {
        if (!snapshot) return [];
        const list = Object.values(snapshot.bosses)
            .filter(b => b.kills > 0)
            .map(b => ({ ...b, gained: gains?.data.bosses[b.metric]?.kills.gained ?? 0 }));
        const by: Record<Sort, (a: typeof list[number], b: typeof list[number]) => number> = {
            kills: (a, b) => b.kills - a.kills,
            gained: (a, b) => b.gained - a.gained || b.kills - a.kills,
            name: (a, b) => metricName(a.metric).localeCompare(metricName(b.metric)),
        };
        return list.sort(by[sort]);
    }, [snapshot, gains, sort]);

    const visible = bosses.filter(b => !query || metricName(b.metric).toLowerCase().includes(query.toLowerCase()));
    const totalKills = bosses.reduce((s, b) => s + b.kills, 0);
    const killsGained = bosses.reduce((s, b) => s + Math.max(0, b.gained), 0);
    const clueTotal = snapshot?.activities.clue_scrolls_all?.score ?? 0;
    const cluesGained = gains?.data.activities.clue_scrolls_all?.score.gained ?? 0;
    const closest = bosses
        .map(b => ({ ...b, next: nextMilestone(b.kills) }))
        .sort((a, b) => (a.next - a.kills) / a.next - (b.next - b.kills) / b.next)
        .slice(0, 4);

    return (
        <div>
            <PageHeader tool={toolForPath('/bosses')!} />
            <PlayerSearch username={player.username} onChange={player.setUsername} onSubmit={player.lookup} loading={player.loading} />
            {player.error && <Notice tone="error" title="Couldn't load this player" className="mb-6">{player.error}</Notice>}

            {!name && !player.loading && !player.error && (
                <EmptyState icon={Skull} title="Kill counts and clue scrolls">
                    Look up a player to see every boss they've killed, clue scrolls by tier and what they've done recently.
                    The hiscores only list a boss once a player has enough kills to rank (usually 5 to 50).
                </EmptyState>
            )}
            {player.loading && !name && <p className="py-16 text-center text-sm text-gray-500"><Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-osrs-red" />Updating from the hiscores…</p>}

            {name && player.data && snapshot && (
                <>
                    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="text-sm text-gray-400">Bossing for</p>
                            <p className="font-fantasy text-2xl font-semibold tracking-wide text-osrs-gold">{player.data.displayName}</p>
                        </div>
                        <Segmented value={period} onChange={setPeriod} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} />
                    </div>

                    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <StatTile label="Boss kills" value={totalKills.toLocaleString()} tone="gold" hint={`${bosses.length} bosses`} />
                        <StatTile label={`Kills this ${period}`} value={gains ? `+${killsGained.toLocaleString()}` : '…'} tone="good" />
                        <StatTile label="Clues completed" value={clueTotal > 0 ? clueTotal.toLocaleString() : '–'} tone="magic" hint={gains && cluesGained > 0 ? `+${cluesGained} this ${period}` : undefined} />
                        <StatTile label="Efficient boss hours" value={player.data.ehb ? player.data.ehb.toFixed(0) : '–'} tone="blue" hint="EHB" />
                    </div>

                    <section className="panel mb-6 p-5">
                        <h2 className="section-title mb-4">Clue scrolls</h2>
                        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                            {CLUES.map(c => {
                                const score = snapshot.activities[c.metric]?.score ?? -1;
                                const gained = gains?.data.activities[c.metric]?.score.gained ?? 0;
                                return (
                                    <div key={c.metric} className="card flex flex-col items-center gap-1 p-3 text-center">
                                        <ItemImg id={c.icon} size={32} />
                                        <p className="text-[11px] uppercase tracking-wider text-gray-500">{c.label}</p>
                                        <p className="font-mono text-lg font-semibold text-osrs-text">{score > 0 ? score.toLocaleString() : '–'}</p>
                                        {gained > 0 && <p className="font-mono text-[11px] text-osrs-green">+{gained}</p>}
                                    </div>
                                );
                            })}
                        </div>
                        <p className="mt-3 text-xs text-gray-500">A dash means fewer completions than the hiscores need to rank that tier.</p>
                    </section>

                    {closest.length > 0 && (
                        <section className="mb-6">
                            <h2 className="section-title mb-3">Closest milestones</h2>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                {closest.map(b => {
                                    const from = prevMilestone(b.kills);
                                    const pct = ((b.kills - from) / Math.max(1, b.next - from)) * 100;
                                    return (
                                        <div key={b.metric} className="card p-4">
                                            <p className="truncate text-sm font-medium text-osrs-text">{metricName(b.metric)}</p>
                                            <p className="mt-1 font-mono text-xs text-gray-400">
                                                {b.kills.toLocaleString()} / <span className="text-osrs-gold">{b.next.toLocaleString()}</span>
                                                <span className="text-gray-600"> · {(b.next - b.kills).toLocaleString()} to go</span>
                                            </p>
                                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-osrs-bg">
                                                <div className="h-full rounded-full bg-osrs-gold" style={{ width: `${pct}%` }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}

                    <section className="panel overflow-hidden">
                        <div className="flex flex-col gap-3 border-b border-osrs-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                            <h2 className="section-title">Bosses</h2>
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <Segmented value={sort} onChange={setSort} options={[{ value: 'kills', label: 'Most kills' }, { value: 'gained', label: 'Recent' }, { value: 'name', label: 'A–Z' }]} />
                                <div className="relative sm:w-52">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                                    <input className="input py-2 pl-9 text-sm" aria-label="Filter bosses" placeholder="Filter bosses…" value={query} onChange={e => setQuery(e.target.value)} />
                                </div>
                            </div>
                        </div>
                        {visible.length === 0 ? (
                            <EmptyState icon={Skull} title={bosses.length ? 'No match' : 'No ranked boss kills yet'} className="m-4 border-0" />
                        ) : (
                            <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
                                {visible.map(b => (
                                    <li key={b.metric} className="flex items-center gap-3 border-b border-osrs-border/60 px-4 py-2.5">
                                        <span className="min-w-0 flex-1 truncate text-sm text-osrs-text">{metricName(b.metric)}</span>
                                        {b.gained > 0 && <span className="font-mono text-[11px] text-osrs-green">+{b.gained.toLocaleString()}</span>}
                                        <span className="font-mono text-sm font-semibold text-osrs-gold">{b.kills.toLocaleString()}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                    <p className="mt-4 text-xs text-gray-500">Data from Wise Old Man. Kill counts update each time a player is looked up.</p>
                </>
            )}
        </div>
    );
};

export default BossTrackerPage;
