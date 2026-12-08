import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Flag, Loader2, Plus, Target, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PlayerSearch from '../components/PlayerSearch';
import { EmptyState, Notice, Segmented, StatTile } from '../components/ui';
import { toolForPath } from '../config/tools';
import { usePlayerLookup } from '../hooks/usePlayerLookup';
import { getPlayerStats, XP_RATES } from '../services/osrs';
import { fetchQuests, loadCompleted, questPointsFor, QuestInfo, SKILL_NAMES } from '../services/quests';
import { buildPlan, Goal, goalKey, goalLabel, PRESETS } from '../services/goals';
import { achievementDiaries } from '../utils/achievementDiaries';
import { wikiUrl } from '../services/wiki';
import { formatCompact, formatHours } from '../utils/format';

const GOALS_KEY = 'osrs_goals';
const RATES_KEY = 'osrs_goal_rates';

const load = <T,>(key: string, fallback: T): T => {
    try { return JSON.parse(localStorage.getItem(key) || '') as T; } catch { return fallback; }
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const skillIcon = (skill: string) => `https://oldschool.runescape.wiki/images/${cap(skill)}_icon.png`;
const TIERS = ['Easy', 'Medium', 'Hard', 'Elite'];

type Kind = Goal['kind'];

const AddGoal: React.FC<{ quests: QuestInfo[]; onAdd: (g: Goal[]) => void }> = ({ quests, onAdd }) => {
    const [kind, setKind] = useState<Kind>('skill');
    const [skill, setSkill] = useState('slayer');
    const [level, setLevel] = useState(70);
    const [quest, setQuest] = useState('');
    const [region, setRegion] = useState(achievementDiaries[0].region);
    const [tier, setTier] = useState('Hard');
    const questMatch = quests.find(q => q.name.toLowerCase() === quest.trim().toLowerCase());

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (kind === 'skill') onAdd([{ kind, skill, level: Math.min(99, Math.max(2, level)) }]);
        else if (kind === 'quest' && questMatch) { onAdd([{ kind, name: questMatch.name }]); setQuest(''); }
        else if (kind === 'diary') onAdd([{ kind, region, tier }]);
    };

    return (
        <form onSubmit={submit} className="panel trim-gold p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="section-title">Add a goal</h2>
                <Segmented value={kind} onChange={setKind} options={[{ value: 'skill', label: 'Skill' }, { value: 'quest', label: 'Quest' }, { value: 'diary', label: 'Diary' }]} />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                {kind === 'skill' && (
                    <>
                        <div className="flex-1">
                            <label className="label" htmlFor="goal-skill">Skill</label>
                            <select id="goal-skill" className="input" value={skill} onChange={e => setSkill(e.target.value)}>
                                {[...SKILL_NAMES].sort().map(s => <option key={s} value={s}>{cap(s)}</option>)}
                            </select>
                        </div>
                        <div className="sm:w-28">
                            <label className="label" htmlFor="goal-level">Level</label>
                            <input id="goal-level" type="number" min={2} max={99} className="input font-mono" value={level} onChange={e => setLevel(Number(e.target.value))} />
                        </div>
                    </>
                )}
                {kind === 'quest' && (
                    <div className="flex-1">
                        <label className="label" htmlFor="goal-quest">Quest</label>
                        <input id="goal-quest" list="goal-quests" className="input" value={quest} onChange={e => setQuest(e.target.value)} placeholder="e.g. Dragon Slayer II" autoComplete="off" />
                        <datalist id="goal-quests">
                            {quests.filter(q => q.kind !== 'subquest').map(q => <option key={q.name} value={q.name} />)}
                        </datalist>
                    </div>
                )}
                {kind === 'diary' && (
                    <>
                        <div className="flex-1">
                            <label className="label" htmlFor="goal-region">Region</label>
                            <select id="goal-region" className="input" value={region} onChange={e => setRegion(e.target.value)}>
                                {achievementDiaries.map(d => <option key={d.region} value={d.region}>{d.region}</option>)}
                            </select>
                        </div>
                        <div className="sm:w-36">
                            <label className="label" htmlFor="goal-tier">Tier</label>
                            <select id="goal-tier" className="input" value={tier} onChange={e => setTier(e.target.value)}>
                                {TIERS.map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                        </div>
                    </>
                )}
                <button type="submit" className="btn-primary" disabled={kind === 'quest' && !questMatch}><Plus className="h-4 w-4" /> Add</button>
            </div>
        </form>
    );
};

const GoalPlannerPage: React.FC = () => {
    const player = usePlayerLookup(getPlayerStats);
    const [quests, setQuests] = useState<QuestInfo[] | null>(null);
    const [questError, setQuestError] = useState<string | null>(null);
    const [goals, setGoals] = useState<Goal[]>(() => load(GOALS_KEY, []));
    const [rates, setRates] = useState<Record<string, number>>(() => load(RATES_KEY, {}));
    const [completed, setCompleted] = useState<Set<string>>(loadCompleted);

    useEffect(() => {
        fetchQuests().then(setQuests).catch(err => setQuestError(err?.message || 'Could not load quests.'));
        const refresh = () => setCompleted(loadCompleted());
        window.addEventListener('completedQuestsUpdated', refresh);
        return () => window.removeEventListener('completedQuestsUpdated', refresh);
    }, []);
    useEffect(() => { localStorage.setItem(GOALS_KEY, JSON.stringify(goals)); }, [goals]);
    useEffect(() => { localStorage.setItem(RATES_KEY, JSON.stringify(rates)); }, [rates]);

    const addGoals = (add: Goal[]) => setGoals(prev => {
        const map = new Map(prev.map(g => [goalKey(g), g]));
        add.forEach(g => map.set(goalKey(g), g));
        return [...map.values()];
    });
    const removeGoal = (key: string) => setGoals(prev => prev.filter(g => goalKey(g) !== key));

    const plan = useMemo(() => buildPlan(goals, quests ?? [], player.data, completed, rates), [goals, quests, player.data, completed, rates]);
    // Quest point requirements (e.g. 200 for Dragon Slayer II) can need quests outside the prerequisite chain
    const qpCheck = useMemo(() => {
        if (!quests) return null;
        const byName = new Map(quests.map(q => [q.name, q]));
        const required = Math.max(0, ...plan.quests.map(q => byName.get(q)?.questPointsRequired ?? 0));
        if (!required) return null;
        const afterPlan = questPointsFor(quests, new Set([...completed, ...plan.quests]));
        return { required, afterPlan, short: Math.max(0, required - afterPlan) };
    }, [quests, plan.quests, completed]);
    const setRate = (skill: string, k: number) => setRates(prev => ({ ...prev, [skill]: Math.max(1000, Math.round(k * 1000)) }));

    return (
        <div>
            <PageHeader tool={toolForPath('/goals')!} />
            <PlayerSearch username={player.username} onChange={player.setUsername} onSubmit={player.lookup} loading={player.loading} />
            {player.error && <Notice tone="error" title="Couldn't load stats" className="mb-6">{player.error}</Notice>}
            {questError && <Notice tone="error" title="Couldn't load quests" className="mb-6">{questError}</Notice>}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <div className="space-y-5">
                    {quests ? <AddGoal quests={quests} onAdd={addGoals} /> : !questError && (
                        <p className="panel p-6 text-center text-sm text-gray-500"><Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" />Loading quests…</p>
                    )}

                    <section className="panel p-4">
                        <h2 className="section-title mb-3">Presets</h2>
                        <div className="flex flex-wrap gap-2">
                            {PRESETS.map(p => (
                                <button key={p.id} className="chip" disabled={!quests} onClick={() => quests && addGoals(p.build(quests))}>{p.label}</button>
                            ))}
                        </div>
                    </section>

                    <section className="panel overflow-hidden">
                        <div className="flex items-center justify-between border-b border-osrs-border px-4 py-3">
                            <h2 className="section-title">Your goals <span className="ml-1 font-mono text-sm text-gray-500">{goals.length}</span></h2>
                            {goals.length > 0 && <button className="text-xs text-gray-500 hover:text-osrs-red" onClick={() => setGoals([])}>Clear all</button>}
                        </div>
                        {goals.length === 0 ? (
                            <p className="px-4 py-6 text-center text-sm text-gray-500">No goals yet. Add one above or pick a preset.</p>
                        ) : (
                            <ul className="max-h-[360px] divide-y divide-osrs-border/60 overflow-y-auto custom-scrollbar">
                                {goals.map(g => {
                                    const key = goalKey(g);
                                    const done = g.kind === 'quest' && completed.has(g.name);
                                    return (
                                        <li key={key} className="flex items-center gap-2.5 px-4 py-2 text-sm">
                                            {g.kind === 'skill' ? <img src={skillIcon(g.skill)} alt="" className="h-4 w-4" />
                                                : g.kind === 'quest' ? <Flag className="h-4 w-4 text-osrs-blue" /> : <Target className="h-4 w-4 text-osrs-magic" />}
                                            <span className={`min-w-0 flex-1 truncate ${done ? 'text-gray-500 line-through' : 'text-osrs-text'}`}>{goalLabel(g)}</span>
                                            <button onClick={() => removeGoal(key)} className="rounded p-1 text-gray-600 hover:text-osrs-red" aria-label={`Remove ${goalLabel(g)}`}><X className="h-3.5 w-3.5" /></button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                </div>

                <div>
                    {goals.length === 0 ? (
                        <EmptyState icon={Target} title="Plan your next milestone">
                            Add skill levels, quests or diaries. The planner works out every level and prerequisite quest you still need,
                            and roughly how long the training takes.
                        </EmptyState>
                    ) : plan.complete ? (
                        <EmptyState icon={CheckCircle2} title="All goals met">
                            {player.data ? 'Your levels and ticked quests already cover every goal.' : 'Look up a player to check levels against these goals.'}
                        </EmptyState>
                    ) : (
                        <div className="space-y-5">
                            <div className="grid grid-cols-3 gap-4">
                                <StatTile label="Training" value={formatHours(plan.totalHours)} tone="gold" hint="at the rates below" />
                                <StatTile label="Skills to train" value={plan.skills.length} tone="blue" />
                                <StatTile label="Quests to do" value={plan.quests.length} tone="magic" />
                            </div>
                            {qpCheck && qpCheck.short > 0 && (
                                <Notice tone="warning">
                                    These goals need {qpCheck.required} quest points. Finishing every quest below gets you to {qpCheck.afterPlan},
                                    so you'll need {qpCheck.short} more from other quests. Tick off what you've done in the Quest Helper for an accurate count.
                                </Notice>
                            )}
                            {!player.data && <Notice tone="info">No player loaded, so every skill starts from level 1. Look up a player for a real plan.</Notice>}

                            {plan.skills.length > 0 && (
                                <section className="panel overflow-hidden">
                                    <div className="flex items-center justify-between border-b border-osrs-border px-4 py-3">
                                        <h2 className="section-title">Levels needed</h2>
                                        <p className="text-xs text-gray-500">XP/hour is editable</p>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[560px] text-sm">
                                            <thead className="text-left text-[11px] uppercase tracking-wider text-gray-500">
                                                <tr><th className="px-4 py-2">Skill</th><th className="px-3 py-2 text-right">Level</th><th className="px-3 py-2 text-right">XP left</th><th className="px-3 py-2 text-right">K XP/h</th><th className="px-4 py-2 text-right">Time</th></tr>
                                            </thead>
                                            <tbody className="divide-y divide-osrs-border/60">
                                                {plan.skills.map(s => (
                                                    <tr key={s.skill}>
                                                        <td className="px-4 py-2">
                                                            <span className="flex items-center gap-2"><img src={skillIcon(s.skill)} alt="" className="h-4 w-4" />{cap(s.skill)}</span>
                                                            <span className="block truncate text-[11px] text-gray-500" title={s.reasons.join(', ')}>for {s.reasons.slice(0, 2).join(', ')}{s.reasons.length > 2 ? ` +${s.reasons.length - 2}` : ''}</span>
                                                        </td>
                                                        <td className="px-3 py-2 text-right font-mono"><span className="text-gray-500">{s.currentLevel}→</span><span className="text-osrs-gold">{s.target}</span></td>
                                                        <td className="px-3 py-2 text-right font-mono text-gray-300">{formatCompact(s.xpNeeded)}</td>
                                                        <td className="px-3 py-2 text-right">
                                                            <input
                                                                type="number" min={1} step={5}
                                                                aria-label={`${s.skill} thousand XP per hour`}
                                                                className="input w-20 px-2 py-1 text-right font-mono text-xs"
                                                                value={Math.round(s.rate / 1000)}
                                                                onChange={e => setRate(s.skill, Number(e.target.value) || 1)}
                                                            />
                                                            {rates[s.skill] && rates[s.skill] !== XP_RATES[s.skill] && (
                                                                <button className="ml-1 text-[10px] text-gray-500 hover:text-osrs-gold" onClick={() => setRates(({ [s.skill]: _, ...rest }) => rest)}>reset</button>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2 text-right font-mono font-semibold text-osrs-text">{formatHours(s.hours)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {plan.quests.length > 0 && (
                                <section className="panel p-4">
                                    <div className="mb-3 flex items-center justify-between">
                                        <h2 className="section-title">Quests, in order</h2>
                                        <p className="text-xs text-gray-500">Tick them off in the Quest Helper</p>
                                    </div>
                                    <ol className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                                        {plan.quests.map((q, i) => (
                                            <li key={q} className="flex gap-2">
                                                <span className="w-6 shrink-0 text-right font-mono text-xs leading-5 text-gray-600">{i + 1}.</span>
                                                <a href={wikiUrl(q)} target="_blank" rel="noopener noreferrer" className="truncate text-osrs-text hover:text-osrs-gold">{q}</a>
                                            </li>
                                        ))}
                                    </ol>
                                </section>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default GoalPlannerPage;
