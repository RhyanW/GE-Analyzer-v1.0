import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, ExternalLink, Loader2, ScrollText, Search } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PlayerSearch from '../components/PlayerSearch';
import { EmptyState, Notice, Segmented, StatTile } from '../components/ui';
import { toolForPath } from '../config/tools';
import { usePlayerLookup } from '../hooks/usePlayerLookup';
import { getPlayerStats } from '../services/osrs';
import { checkQuest, fetchQuests, loadCompleted, questPointsFor, QuestCheck, QuestInfo, saveCompleted } from '../services/quests';
import { wikiUrl } from '../services/wiki';

type Tab = 'ready' | 'blocked' | 'done' | 'all';
type KindFilter = 'quest' | 'miniquest' | 'all';

const DIFFICULTY_CLS: Record<string, string> = {
    Novice: 'bg-osrs-green/10 text-osrs-green', Intermediate: 'bg-osrs-blue/10 text-osrs-blue', Experienced: 'bg-osrs-gold/10 text-osrs-gold',
    Master: 'bg-osrs-orange/10 text-osrs-orange', Grandmaster: 'bg-osrs-red/10 text-osrs-red',
};

const skillIcon = (skill: string) => `https://oldschool.runescape.wiki/images/${skill.charAt(0).toUpperCase() + skill.slice(1)}_icon.png`;

const QuestRow: React.FC<{ c: QuestCheck; hasStats: boolean; onToggle: (q: QuestInfo) => void; onFind: (name: string) => void }> = ({ c, hasStats, onToggle, onFind }) => {
    const { quest } = c;
    const done = c.status === 'done';
    return (
        <li className={`flex gap-3 px-4 py-3 ${done ? 'opacity-60' : ''}`}>
            <button onClick={() => onToggle(quest)} className="mt-0.5 shrink-0" aria-label={done ? `Mark ${quest.name} not done` : `Mark ${quest.name} done`} title={done ? 'Completed' : 'Mark as completed'}>
                {done ? <CheckCircle2 className="h-5 w-5 text-osrs-green" /> : <Circle className="h-5 w-5 text-gray-600 hover:text-osrs-gold" />}
            </button>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <a href={wikiUrl(quest.name)} target="_blank" rel="noopener noreferrer" className="font-medium text-osrs-text hover:text-osrs-gold">
                        {quest.name}<ExternalLink className="ml-1 inline h-3 w-3 opacity-40" />
                    </a>
                    <span className={`badge ${DIFFICULTY_CLS[quest.difficulty] ?? 'bg-white/5 text-gray-400'}`}>{quest.difficulty}</span>
                    {quest.kind === 'miniquest' && <span className="badge bg-white/5 text-gray-400">Miniquest</span>}
                    {quest.length && <span className="text-[11px] text-gray-500">{quest.length}</span>}
                    {quest.questPoints !== null && quest.questPoints > 0 && <span className="text-[11px] text-gray-500">· {quest.questPoints} QP</span>}
                    {c.status === 'ready' && hasStats && <span className="badge bg-osrs-green/10 text-osrs-green">Ready</span>}
                </div>
                {!done && (c.missingSkills.length > 0 || c.missingQuests.length > 0 || c.questPointsShort > 0) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {hasStats && c.missingSkills.map(s => (
                            <span key={s.skill} className="inline-flex items-center gap-1 rounded-md bg-osrs-red/10 px-2 py-0.5 text-[11px] text-osrs-red" title={s.boostable ? 'Can be boosted' : 'Cannot be boosted'}>
                                <img src={skillIcon(s.skill)} alt="" className="h-3.5 w-3.5" />
                                <span className="font-mono">{s.current}/{s.level}</span>
                                {s.boostable && <span className="text-gray-500">boostable</span>}
                            </span>
                        ))}
                        {c.questPointsShort > 0 && (
                            <span className="rounded-md bg-osrs-red/10 px-2 py-0.5 text-[11px] text-osrs-red">{quest.questPointsRequired} quest points</span>
                        )}
                        {c.missingQuests.slice(0, 6).map(q => (
                            <button key={q} onClick={() => onFind(q)} className="rounded-md bg-osrs-blue/10 px-2 py-0.5 text-[11px] text-osrs-blue hover:bg-osrs-blue/20">{q}</button>
                        ))}
                        {c.missingQuests.length > 6 && <span className="px-1 text-[11px] text-gray-500">+{c.missingQuests.length - 6} more quests</span>}
                    </div>
                )}
                {!hasStats && !done && quest.skills.length > 0 && (
                    <p className="mt-1.5 text-[11px] text-gray-500">{quest.skills.map(s => `${s.level} ${s.skill}`).join(', ')}</p>
                )}
            </div>
        </li>
    );
};

const QuestHelperPage: React.FC = () => {
    const player = usePlayerLookup(getPlayerStats);
    const [quests, setQuests] = useState<QuestInfo[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [completed, setCompleted] = useState<Set<string>>(loadCompleted);
    const [tab, setTab] = useState<Tab>('ready');
    const [kind, setKind] = useState<KindFilter>('quest');
    const [query, setQuery] = useState('');
    const [note, setNote] = useState<string | null>(null);

    useEffect(() => {
        fetchQuests().then(setQuests).catch(err => setLoadError(err?.message || 'Could not load quests from the Wiki.'));
    }, []);

    const qp = useMemo(() => (quests ? questPointsFor(quests, completed) : 0), [quests, completed]);
    const checks = useMemo(
        () => (quests ?? []).filter(q => q.kind !== 'subquest').map(q => checkQuest(q, player.data, completed, qp)),
        [quests, player.data, completed, qp]
    );

    const toggle = (q: QuestInfo) => {
        const next = new Set(completed);
        if (next.has(q.name)) {
            next.delete(q.name);
            setNote(null);
        } else {
            next.add(q.name);
            const added = q.quests.filter(p => !next.has(p));
            added.forEach(p => next.add(p));
            setNote(added.length ? `Also marked ${added.length} prerequisite quest${added.length === 1 ? '' : 's'} as done.` : null);
        }
        setCompleted(next);
        saveCompleted(next);
    };

    const visible = checks
        .filter(c => kind === 'all' || (c.quest.kind ?? 'quest') === kind)
        .filter(c => tab === 'all' || c.status === tab)
        .filter(c => !query || c.quest.name.toLowerCase().includes(query.toLowerCase()));
    const count = (t: Tab) => checks.filter(c => (kind === 'all' || (c.quest.kind ?? 'quest') === kind) && (t === 'all' || c.status === t)).length;
    const questCount = checks.filter(c => c.quest.kind === 'quest');

    return (
        <div>
            <PageHeader tool={toolForPath('/quests')!} />
            <PlayerSearch username={player.username} onChange={player.setUsername} onSubmit={player.lookup} loading={player.loading} />
            {player.error && <Notice tone="error" title="Couldn't load stats" className="mb-6">{player.error}</Notice>}
            {loadError && <Notice tone="error" title="Couldn't load quests" className="mb-6">{loadError}</Notice>}

            {!quests && !loadError && <p className="py-16 text-center text-sm text-gray-500"><Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-osrs-blue" />Loading quests from the Wiki…</p>}

            {quests && (
                <>
                    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <StatTile label="Quests done" value={`${questCount.filter(c => c.status === 'done').length}/${questCount.length}`} tone="gold" />
                        <StatTile label="Quest points" value={qp} hint="from quests ticked here" tone="blue" />
                        <StatTile label="Ready to start" value={questCount.filter(c => c.status === 'ready').length} tone="good" hint={player.data ? 'with your current levels' : 'look up a player to check levels'} />
                        <StatTile label="Blocked" value={questCount.filter(c => c.status === 'blocked').length} tone="bad" />
                    </div>

                    <Notice tone="info" className="mb-4">
                        The hiscores don't show completed quests, so tick the ones you've done. Your list is saved in this browser and used by the Goal Planner.
                    </Notice>
                    {note && <p className="mb-3 text-xs text-osrs-green">{note}</p>}

                    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <Segmented value={tab} onChange={setTab} options={([
                            ['ready', 'Ready'], ['blocked', 'Blocked'], ['done', 'Done'], ['all', 'All'],
                        ] as Array<[Tab, string]>).map(([v, l]) => ({ value: v, label: <>{l} <span className="ml-1 font-mono text-xs opacity-60">{count(v)}</span></> }))} />
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                            <Segmented value={kind} onChange={setKind} options={[{ value: 'quest', label: 'Quests' }, { value: 'miniquest', label: 'Miniquests' }, { value: 'all', label: 'Both' }]} />
                            <div className="relative sm:w-64">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                                <input className="input py-2 pl-9 text-sm" aria-label="Search quests" placeholder="Search quests…" value={query} onChange={e => setQuery(e.target.value)} />
                            </div>
                        </div>
                    </div>

                    {visible.length === 0 ? (
                        <EmptyState icon={ScrollText} title={tab === 'ready' ? 'Nothing ready right now' : 'No quests here'}>
                            {tab === 'ready' ? 'Check the Blocked tab to see what to train or which quests to do first.' : 'Try another tab or clear the search.'}
                        </EmptyState>
                    ) : (
                        <ul className="panel divide-y divide-osrs-border/60 overflow-hidden">
                            {visible.map(c => (
                                <QuestRow key={c.quest.name} c={c} hasStats={!!player.data} onToggle={toggle} onFind={name => { setQuery(name); setTab('all'); }} />
                            ))}
                        </ul>
                    )}
                    <p className="mt-4 text-xs text-gray-500">Requirements come from the OSRS Wiki. Quest points are shown where known.</p>
                </>
            )}
        </div>
    );
};

export default QuestHelperPage;
