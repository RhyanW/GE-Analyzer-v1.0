import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Crosshair, ExternalLink, Link2, Loader2, Search, UserRound } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { usePlayer } from '../context/PlayerContext';
import PageHeader from '../components/PageHeader';
import { EmptyState, Notice, Segmented, StatTile } from '../components/ui';
import { toolForPath } from '../config/tools';
import { getPlayerStats } from '../services/osrs';
import {
    AmmoClass, calculateDps, DpsInput, fetchMonster, MAGIC_POTIONS, MAGIC_PRAYERS, MELEE_POTIONS, MELEE_PRAYERS, MeleeStance, Monster,
    RANGED_POTIONS, RANGED_PRAYERS, RangedStance, SPELLS, Style,
} from '../services/dps';
import { searchWikiTitles, wikiUrl } from '../services/wiki';
import { KEYS, readJson, writeJson } from '../services/storage';
import { dpsToParams, paramsToDps } from '../utils/dpsLink';

const STORAGE_KEY = KEYS.dpsSetup;

interface Setup {
    style: Style;
    levels: DpsInput['levels'];
    potion: string;
    prayer: string;
    meleeStance: MeleeStance;
    rangedStance: RangedStance;
    ammo: AmmoClass;
    attackBonus: number;
    strengthBonus: number;
    magicDamage: number;
    weaponSpeed: number;
    spell: string;
    slayerHelm: boolean;
    salve: boolean;
}

const DEFAULT_SETUP: Setup = {
    style: 'slash', levels: { attack: 99, strength: 99, ranged: 99, magic: 99 },
    potion: 'super', prayer: 'piety', meleeStance: 'aggressive', rangedStance: 'rapid', ammo: 'standard',
    attackBonus: 130, strengthBonus: 120, magicDamage: 20, weaponSpeed: 4, spell: 'sanguinesti', slayerHelm: false, salve: false,
};

const isMelee = (s: Style) => s === 'stab' || s === 'slash' || s === 'crush';
const potionsFor = (s: Style) => (s === 'magic' ? MAGIC_POTIONS : s === 'ranged' ? RANGED_POTIONS : MELEE_POTIONS);
const prayersFor = (s: Style) => (s === 'magic' ? MAGIC_PRAYERS : s === 'ranged' ? RANGED_PRAYERS : MELEE_PRAYERS);
const fallbackPotion = (s: Style) => (s === 'magic' ? 'saturated' : s === 'ranged' ? 'ranging' : 'super');
const fallbackPrayer = (s: Style) => (s === 'magic' ? 'augury' : s === 'ranged' ? 'rigour' : 'piety');

const toInput = (s: Setup): DpsInput => {
    const potions = potionsFor(s.style);
    const prayers = prayersFor(s.style);
    return {
        ...s,
        potion: potions.find(p => p.id === s.potion) ?? potions[0],
        prayer: prayers.find(p => p.id === s.prayer) ?? prayers[0],
        spell: SPELLS.find(x => x.id === s.spell) ?? SPELLS[0],
    };
};

const NumField: React.FC<{ id: string; label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; hint?: string }> = ({ id, label, value, onChange, min = -999, max = 999, hint }) => (
    <div>
        <label className="label" htmlFor={id}>{label}</label>
        <input id={id} type="number" min={min} max={max} className="input font-mono" value={value}
            onChange={e => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))} />
        {hint && <p className="mt-1 text-[11px] text-gray-500">{hint}</p>}
    </div>
);

const MonsterSearch: React.FC<{ onPick: (page: string) => void; initial?: string }> = ({ onPick, initial = '' }) => {
    const [query, setQuery] = useState(initial);
    const [results, setResults] = useState<string[]>([]);
    const [open, setOpen] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => {
        clearTimeout(timer.current);
        if (query.trim().length < 2) { setResults([]); return; }
        timer.current = setTimeout(() => { searchWikiTitles(query, 8).then(setResults).catch(() => setResults([])); }, 250);
        return () => clearTimeout(timer.current);
    }, [query]);

    const pick = (page: string) => { onPick(page); setQuery(page); setOpen(false); };

    return (
        <div className="relative">
            <label className="label" htmlFor="dps-monster">Monster</label>
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                <input
                    id="dps-monster" className="input pl-9" placeholder="Search the Wiki, e.g. Vorkath" autoComplete="off"
                    value={query}
                    onChange={e => { setQuery(e.target.value); setOpen(true); }}
                    onFocus={() => setOpen(true)}
                    onBlur={() => setTimeout(() => setOpen(false), 150)}
                    onKeyDown={e => { if (e.key === 'Enter' && query.trim()) { e.preventDefault(); pick(results[0] ?? query.trim()); } }}
                />
            </div>
            {open && results.length > 0 && (
                <ul className="panel absolute z-20 mt-1 w-full overflow-hidden py-1 shadow-xl">
                    {results.map(r => (
                        <li key={r}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-osrs-raised" onMouseDown={() => pick(r)}>{r}</button></li>
                    ))}
                </ul>
            )}
        </div>
    );
};

const DpsCalculatorPage: React.FC = () => {
    const [searchParams] = useSearchParams();
    // A shared link wins over the setup remembered from last time
    const [fromLink] = useState(() => paramsToDps(searchParams, DEFAULT_SETUP));
    const [setup, setSetup] = useState<Setup>(() => fromLink?.setup ?? { ...DEFAULT_SETUP, ...readJson<Partial<Setup>>(STORAGE_KEY, {}) });
    const [monsterPage, setMonsterPage] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [versions, setVersions] = useState<Monster[]>([]);
    const [versionIdx, setVersionIdx] = useState(0);
    const [loadingMonster, setLoadingMonster] = useState(false);
    const [monsterError, setMonsterError] = useState<string | null>(null);
    const { player, setPlayer } = usePlayer();
    const [statsName, setStatsName] = useState(player);
    useEffect(() => { if (player) setStatsName(player); }, [player]);
    const [statsLoading, setStatsLoading] = useState(false);
    const [statsNote, setStatsNote] = useState<string | null>(null);

    useEffect(() => { writeJson(STORAGE_KEY, setup); }, [setup]);
    const set = <K extends keyof Setup>(key: K, value: Setup[K]) => setSetup(prev => ({ ...prev, [key]: value }));

    const changeStyle = (style: Style) => setSetup(prev => {
        const sameFamily = isMelee(style) === isMelee(prev.style) && (style === 'ranged') === (prev.style === 'ranged');
        return sameFamily ? { ...prev, style } : { ...prev, style, potion: fallbackPotion(style), prayer: fallbackPrayer(style) };
    });

    const pickMonster = async (page: string, version = 0) => {
        setLoadingMonster(true);
        setMonsterError(null);
        setMonsterPage(page);
        try {
            const list = await fetchMonster(page);
            setVersions(list);
            setVersionIdx(version < list.length ? version : 0);
            if (!list.length) setMonsterError(`"${page}" has no combat stats on the Wiki. Try the monster's own page.`);
        } catch (err: any) {
            setMonsterError(err?.message || 'Could not load the monster.');
        } finally {
            setLoadingMonster(false);
        }
    };

    // Opening a shared link loads its monster
    useEffect(() => {
        if (fromLink?.monster) void pickMonster(fromLink.monster, fromLink.version);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const copyLink = async () => {
        const url = `${window.location.origin}${window.location.pathname}#/dps?${dpsToParams(setup, versions.length ? monsterPage : null, versionIdx)}`;
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            window.prompt('Copy this link:', url);
        }
    };

    const loadLevels = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!statsName.trim()) return;
        setStatsLoading(true);
        setStatsNote(null);
        try {
            const s = await getPlayerStats(statsName.trim());
            set('levels', { attack: s.attack.level, strength: s.strength.level, ranged: s.ranged.level, magic: s.magic.level });
            setStatsNote(`Loaded ${statsName.trim()}'s levels.`);
            setPlayer(statsName.trim());
        } catch (err: any) {
            setStatsNote(err?.message || 'Player not found.');
        } finally {
            setStatsLoading(false);
        }
    };

    const monster = versions[versionIdx] ?? null;
    const input = toInput(setup);
    const result = useMemo(() => (monster ? calculateDps(input, monster) : null), [monster, JSON.stringify(setup)]); // eslint-disable-line react-hooks/exhaustive-deps
    const styleCompare = useMemo(() => {
        if (!monster || !isMelee(setup.style)) return [];
        return (['stab', 'slash', 'crush'] as Style[]).map(s => ({ style: s, def: monster.defence[s as 'stab'] }));
    }, [monster, setup.style]);

    const undead = monster?.attributes.some(a => /undead/i.test(a));
    const melee = isMelee(setup.style);

    return (
        <div>
            <PageHeader
                tool={toolForPath('/dps')!}
                actions={(
                    <button type="button" onClick={copyLink} className="btn-secondary" title="Copy a link that opens this setup and monster">
                        {copied ? <Check className="h-4 w-4 text-osrs-green" /> : <Link2 className="h-4 w-4" />}
                        {copied ? 'Link copied' : 'Share setup'}
                    </button>
                )}
            />

            <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="space-y-5">
                    <section className="panel trim-gold p-5">
                        <MonsterSearch onPick={page => pickMonster(page)} initial={fromLink?.monster ?? ''} />
                        {loadingMonster && <p className="mt-3 text-sm text-gray-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading stats…</p>}
                        {monsterError && <Notice tone="warning" className="mt-3">{monsterError}</Notice>}
                        {versions.length > 1 && (
                            <div className="mt-3">
                                <p className="label">Version</p>
                                <div className="flex flex-wrap gap-2">
                                    {versions.map((v, i) => (
                                        <button key={v.version || i} className={`chip ${i === versionIdx ? 'is-active' : ''}`} onClick={() => setVersionIdx(i)}>{v.version || 'Default'}</button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {monster && (
                            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6">
                                {[
                                    ['Hitpoints', monster.hitpoints], ['Defence', monster.defenceLevel], ['Magic', monster.magicLevel],
                                    ['Stab def', monster.defence.stab], ['Slash def', monster.defence.slash], ['Crush def', monster.defence.crush],
                                    ['Magic def', monster.defence.magic], ['Light', monster.defence.light ?? monster.defence.ranged],
                                    ['Standard', monster.defence.standard ?? monster.defence.ranged], ['Heavy', monster.defence.heavy ?? monster.defence.ranged],
                                    ['Size', monster.size], ['Combat', monster.combatLevel],
                                ].map(([label, value]) => (
                                    <div key={label as string} className="rounded-md bg-osrs-bg/60 px-2 py-1.5">
                                        <p className="text-[10px] uppercase tracking-wider text-gray-500">{label}</p>
                                        <p className="font-mono font-semibold text-osrs-text">{value}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                        {monster && (
                            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                                {monster.attributes.map(a => <span key={a} className="badge bg-white/5 capitalize text-gray-300">{a}</span>)}
                                <a href={wikiUrl(monster.name)} target="_blank" rel="noopener noreferrer" className="ml-auto text-osrs-gold hover:underline">Wiki <ExternalLink className="inline h-3 w-3" /></a>
                            </p>
                        )}
                    </section>

                    <section className="panel p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <h2 className="section-title">Your setup</h2>
                            <Segmented value={setup.style} onChange={changeStyle} options={[
                                { value: 'stab', label: 'Stab' }, { value: 'slash', label: 'Slash' }, { value: 'crush', label: 'Crush' },
                                { value: 'ranged', label: 'Ranged' }, { value: 'magic', label: 'Magic' },
                            ]} />
                        </div>

                        <form onSubmit={loadLevels} className="mb-4 flex gap-2">
                            <div className="relative flex-1">
                                <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                                <input className="input py-2 pl-9 text-sm" aria-label="Player to load levels from" placeholder="Load levels from a player" value={statsName} onChange={e => setStatsName(e.target.value)} />
                            </div>
                            <button className="btn-secondary" disabled={statsLoading}>{statsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Load'}</button>
                        </form>
                        {statsNote && <p className="-mt-2 mb-3 text-xs text-gray-400">{statsNote}</p>}

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {melee ? (
                                <>
                                    <NumField id="lvl-att" label="Attack" min={1} max={99} value={setup.levels.attack} onChange={v => set('levels', { ...setup.levels, attack: v })} />
                                    <NumField id="lvl-str" label="Strength" min={1} max={99} value={setup.levels.strength} onChange={v => set('levels', { ...setup.levels, strength: v })} />
                                </>
                            ) : setup.style === 'ranged' ? (
                                <NumField id="lvl-rng" label="Ranged" min={1} max={99} value={setup.levels.ranged} onChange={v => set('levels', { ...setup.levels, ranged: v })} />
                            ) : (
                                <NumField id="lvl-mag" label="Magic" min={1} max={99} value={setup.levels.magic} onChange={v => set('levels', { ...setup.levels, magic: v })} />
                            )}
                            <div>
                                <label className="label" htmlFor="dps-potion">Boost</label>
                                <select id="dps-potion" className="input" value={setup.potion} onChange={e => set('potion', e.target.value)}>
                                    {potionsFor(setup.style).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                                </select>
                            </div>
                            <div className={melee ? '' : 'sm:col-span-2'}>
                                <label className="label" htmlFor="dps-prayer">Prayer</label>
                                <select id="dps-prayer" className="input" value={setup.prayer} onChange={e => set('prayer', e.target.value)}>
                                    {prayersFor(setup.style).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                                </select>
                            </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <NumField id="dps-acc" label={setup.style === 'magic' ? 'Magic attack' : setup.style === 'ranged' ? 'Ranged attack' : `${setup.style[0].toUpperCase()}${setup.style.slice(1)} attack`}
                                value={setup.attackBonus} onChange={v => set('attackBonus', v)} />
                            {setup.style === 'magic' ? (
                                <NumField id="dps-mdmg" label="Magic damage %" min={0} max={200} value={setup.magicDamage} onChange={v => set('magicDamage', v)} />
                            ) : (
                                <NumField id="dps-str" label={melee ? 'Melee strength' : 'Ranged strength'} value={setup.strengthBonus} onChange={v => set('strengthBonus', v)} />
                            )}
                            {setup.style === 'magic' ? (
                                <div className="col-span-2">
                                    <label className="label" htmlFor="dps-spell">Spell or staff</label>
                                    <select id="dps-spell" className="input" value={setup.spell} onChange={e => set('spell', e.target.value)}>
                                        {SPELLS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                                    </select>
                                </div>
                            ) : (
                                <>
                                    <NumField id="dps-speed" label="Weapon speed" min={1} max={10} value={setup.weaponSpeed} onChange={v => set('weaponSpeed', v)} hint="ticks; 4 for most" />
                                    <div>
                                        <label className="label" htmlFor="dps-stance">Stance</label>
                                        {melee ? (
                                            <select id="dps-stance" className="input" value={setup.meleeStance} onChange={e => set('meleeStance', e.target.value as MeleeStance)}>
                                                {['accurate', 'aggressive', 'controlled', 'defensive'].map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                                            </select>
                                        ) : (
                                            <select id="dps-stance" className="input" value={setup.rangedStance} onChange={e => set('rangedStance', e.target.value as RangedStance)}>
                                                {['accurate', 'rapid', 'longrange'].map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                                            </select>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-300">
                            {setup.style === 'ranged' && (
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-500">Ammo</span>
                                    <Segmented value={setup.ammo} onChange={v => set('ammo', v)} options={[{ value: 'light', label: 'Light' }, { value: 'standard', label: 'Standard' }, { value: 'heavy', label: 'Heavy' }]} />
                                </div>
                            )}
                            <label className="flex cursor-pointer items-center gap-2">
                                <input type="checkbox" className="accent-[rgb(var(--c-gold))]" checked={setup.slayerHelm} onChange={e => set('slayerHelm', e.target.checked)} />
                                Slayer helm (on task)
                            </label>
                            <label className="flex cursor-pointer items-center gap-2" title="Only counts against undead">
                                <input type="checkbox" className="accent-[rgb(var(--c-gold))]" checked={setup.salve} onChange={e => set('salve', e.target.checked)} />
                                Salve amulet (ei){setup.salve && monster && !undead && <span className="text-xs text-gray-500">(not undead)</span>}
                            </label>
                        </div>
                        <p className="mt-4 text-xs text-gray-500">
                            Enter the totals from your equipment screen. Weapon special effects and set bonuses (e.g. Scythe hits, Void, Twisted bow, Dragon hunter) aren't modelled.
                        </p>
                    </section>
                </div>

                <aside className="lg:sticky lg:top-24 lg:self-start">
                    {!monster || !result ? (
                        <EmptyState icon={Crosshair} title="Pick a monster">Search for a monster to see your max hit, accuracy and kill time.</EmptyState>
                    ) : (
                        <div className="space-y-4">
                            <div className="panel trim-gold p-5 text-center">
                                <p className="text-xs uppercase tracking-wider text-gray-500">Damage per second</p>
                                <p className="mt-1 font-mono text-5xl font-bold text-osrs-gold">{result.dps.toFixed(2)}</p>
                                <p className="mt-2 text-sm text-gray-400">against {monster.name}{monster.version ? ` (${monster.version})` : ''}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <StatTile label="Max hit" value={result.maxHit} tone="bad" />
                                <StatTile label="Accuracy" value={`${(result.hitChance * 100).toFixed(1)}%`} tone="good" />
                                <StatTile label="Time to kill" value={Number.isFinite(result.timeToKill) ? `${result.timeToKill.toFixed(1)}s` : '–'} tone="blue"
                                    hint={Number.isFinite(result.timeToKill) ? `~${Math.floor(3600 / result.timeToKill)} kills/h with no downtime` : undefined} />
                                <StatTile label="Attack speed" value={`${result.speedTicks} ticks`} hint={`${(result.speedTicks * 0.6).toFixed(1)}s per attack`} />
                            </div>
                            <div className="card p-4 font-mono text-xs text-gray-400">
                                <div className="flex justify-between"><span>Attack roll</span><span className="text-gray-200">{result.attackRoll.toLocaleString()}</span></div>
                                <div className="flex justify-between"><span>Defence roll</span><span className="text-gray-200">{result.defenceRoll.toLocaleString()}</span></div>
                                <div className="flex justify-between"><span>Effective accuracy level</span><span className="text-gray-200">{result.effectiveLevels.accuracy}</span></div>
                                {result.effectiveLevels.strength > 0 && <div className="flex justify-between"><span>Effective strength level</span><span className="text-gray-200">{result.effectiveLevels.strength}</span></div>}
                            </div>
                            {styleCompare.length > 0 && (
                                <p className="text-xs text-gray-500">
                                    Weakest melee defence: <span className="capitalize text-osrs-text">{[...styleCompare].sort((a, b) => a.def - b.def)[0].style}</span>
                                    {' '}({styleCompare.map(s => `${s.style} ${s.def}`).join(', ')})
                                </p>
                            )}
                        </div>
                    )}
                </aside>
            </div>
        </div>
    );
};

export default DpsCalculatorPage;
