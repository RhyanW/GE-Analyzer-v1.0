import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Loader2, Search, Coins } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { EmptyState, ItemImg, Notice, StatTile } from '../components/ui';
import { toolForPath } from '../config/tools';
import { BOSSES, dropVersions, loadLoot, ValuedDrop } from '../services/loot';
import { searchWikiTitles, wikiUrl } from '../services/wiki';
import { formatCompact } from '../utils/format';
import { KEYS, readString, writeString } from '../services/storage';

const rarityLabel = (chance: number) => (chance >= 1 ? 'Always' : `1/${(1 / chance).toLocaleString(undefined, { maximumFractionDigits: chance > 0.01 ? 1 : 0 })}`);
const versionLabel = (v: string) => (v.includes('#') ? v.split('#')[1] : v);

const BossLootPage: React.FC = () => {
    const [boss, setBoss] = useState(() => readString(KEYS.lootBoss) || 'Vorkath');
    const [custom, setCustom] = useState('');
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [kph, setKph] = useState<number>(() => BOSSES.find(b => b.name === boss)?.killsPerHour ?? 20);
    const [drops, setDrops] = useState<ValuedDrop[] | null>(null);
    const [version, setVersion] = useState<string>('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        let cancelled = false;
        writeString(KEYS.lootBoss, boss);
        setLoading(true);
        setError(null);
        setDrops(null);
        loadLoot(boss)
            .then(r => {
                if (cancelled) return;
                setDrops(r.drops);
                const versions = dropVersions(r.drops);
                setVersion(versions[0] ?? '');
                if (!r.drops.length) setError(`The Wiki has no drop table for "${boss}". Raids and some minigames list their loot differently.`);
            })
            .catch(err => { if (!cancelled) setError(err?.message || 'Could not load drops.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [boss]);

    useEffect(() => {
        if (custom.trim().length < 2) { setSuggestions([]); return; }
        const t = setTimeout(() => searchWikiTitles(custom, 6).then(setSuggestions).catch(() => setSuggestions([])), 250);
        return () => clearTimeout(t);
    }, [custom]);

    const choose = (name: string) => {
        setBoss(name);
        const known = BOSSES.find(b => b.name === name);
        if (known) setKph(known.killsPerHour);
        setCustom('');
        setSuggestions([]);
        setShowAll(false);
    };

    const versions = useMemo(() => (drops ? dropVersions(drops) : []), [drops]);
    const lines = useMemo(() => {
        if (!drops) return [];
        const list = versions.length > 1 ? drops.filter(d => d.droppedFrom === version) : drops;
        return [...list].sort((a, b) => b.expected - a.expected);
    }, [drops, version, versions.length]);

    const perKill = lines.reduce((s, d) => s + d.expected, 0);
    const unpriced = lines.filter(d => d.unitPrice === 0 && d.item.toLowerCase() !== 'nothing').length;
    const commons = lines.filter(d => d.chance >= 1 / 50).reduce((s, d) => s + d.expected, 0);
    const shown = showAll ? lines : lines.slice(0, 25);

    return (
        <div>
            <PageHeader tool={toolForPath('/loot')!} />

            <div className="panel trim-gold mb-6 grid gap-4 p-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
                <div>
                    <label className="label" htmlFor="loot-boss">Boss</label>
                    <select id="loot-boss" className="input" value={BOSSES.some(b => b.name === boss) ? boss : ''} onChange={e => e.target.value && choose(e.target.value)}>
                        {!BOSSES.some(b => b.name === boss) && <option value="">{boss}</option>}
                        {[...BOSSES].sort((a, b) => a.name.localeCompare(b.name)).map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
                    </select>
                </div>
                <div className="relative">
                    <label className="label" htmlFor="loot-custom">Or any monster</label>
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                        <input id="loot-custom" className="input pl-9" placeholder="e.g. Abyssal demon" value={custom} autoComplete="off"
                            onChange={e => setCustom(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter' && custom.trim()) choose(suggestions[0] ?? custom.trim()); }} />
                    </div>
                    {suggestions.length > 0 && (
                        <ul className="panel absolute z-20 mt-1 w-full overflow-hidden py-1 shadow-xl">
                            {suggestions.map(s => <li key={s}><button className="w-full px-3 py-2 text-left text-sm hover:bg-osrs-raised" onClick={() => choose(s)}>{s}</button></li>)}
                        </ul>
                    )}
                </div>
                <div className="md:w-36">
                    <label className="label" htmlFor="loot-kph">Kills per hour</label>
                    <input id="loot-kph" type="number" min={1} max={500} className="input font-mono" value={kph} onChange={e => setKph(Math.max(1, Number(e.target.value) || 1))} />
                </div>
            </div>

            {versions.length > 1 && (
                <div className="mb-5 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-gray-500">Version</span>
                    {versions.map(v => <button key={v} className={`chip ${v === version ? 'is-active' : ''}`} onClick={() => setVersion(v)}>{versionLabel(v)}</button>)}
                </div>
            )}

            {error && <Notice tone="warning" className="mb-6">{error}</Notice>}
            {loading && <p className="py-16 text-center text-sm text-gray-500"><Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-osrs-gold" />Loading the drop table and prices…</p>}

            {!loading && lines.length > 0 && (
                <>
                    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <StatTile label="Per kill" value={formatCompact(perKill)} tone="gold" hint="expected value" />
                        <StatTile label="Per hour" value={formatCompact(perKill * kph)} tone="good" hint={`at ${kph} kills/h`} />
                        <StatTile label="From common drops" value={`${perKill > 0 ? Math.round((commons / perKill) * 100) : 0}%`} tone="blue" hint="rarer than 1/50 is luck" />
                        <StatTile label="Drop lines" value={lines.length} hint={unpriced ? `${unpriced} not tradeable, valued at 0` : 'all priced'} />
                    </div>

                    <section className="panel overflow-hidden">
                        <div className="flex items-center justify-between border-b border-osrs-border px-4 py-3">
                            <h2 className="section-title">What the value comes from</h2>
                            <a href={wikiUrl(boss)} target="_blank" rel="noopener noreferrer" className="text-xs text-osrs-gold hover:underline">Wiki drop table <ExternalLink className="inline h-3 w-3" /></a>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[600px] text-sm">
                                <thead className="text-left text-[11px] uppercase tracking-wider text-gray-500">
                                    <tr><th className="px-4 py-2">Item</th><th className="px-3 py-2 text-right">Quantity</th><th className="px-3 py-2 text-right">Rarity</th><th className="px-3 py-2 text-right">Price</th><th className="px-3 py-2 text-right">Per kill</th><th className="px-4 py-2">Share</th></tr>
                                </thead>
                                <tbody className="divide-y divide-osrs-border/60">
                                    {shown.map((d, i) => (
                                        <tr key={`${d.item}-${d.rarityText}-${i}`} className={d.expected === 0 ? 'text-gray-600' : ''}>
                                            <td className="px-4 py-2">
                                                <span className="flex items-center gap-2">
                                                    <ItemImg id={d.itemId} size={22} />
                                                    <span className="truncate">{d.item}</span>
                                                    {d.noted && <span className="badge bg-white/5 text-gray-500">noted</span>}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono text-gray-400">{d.quantityLow === d.quantityHigh ? d.quantityLow.toLocaleString() : `${d.quantityLow.toLocaleString()}–${d.quantityHigh.toLocaleString()}`}</td>
                                            <td className="px-3 py-2 text-right font-mono text-gray-400" title={d.rarityText}>{rarityLabel(d.chance)}</td>
                                            <td className="px-3 py-2 text-right font-mono text-gray-400">{d.unitPrice ? formatCompact(d.unitPrice) : '–'}</td>
                                            <td className="px-3 py-2 text-right font-mono font-semibold text-osrs-gold">{d.expected ? formatCompact(d.expected) : '0'}</td>
                                            <td className="px-4 py-2">
                                                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-osrs-bg">
                                                    <div className="h-full rounded-full bg-osrs-gold" style={{ width: `${perKill ? (d.expected / perKill) * 100 : 0}%` }} />
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {lines.length > 25 && (
                            <button className="w-full border-t border-osrs-border py-2.5 text-xs font-semibold text-osrs-gold hover:bg-osrs-raised/40" onClick={() => setShowAll(!showAll)}>
                                {showAll ? 'Show top 25' : `Show all ${lines.length} drops`}
                            </button>
                        )}
                    </section>
                    <p className="mt-4 text-xs text-gray-500">
                        Expected value = chance × average quantity × current mid price. Supplies, deaths and banking time aren't included, and the
                        kills per hour default is a rough figure for a well-geared player.
                    </p>
                </>
            )}

            {!loading && !error && drops && lines.length === 0 && <EmptyState icon={Coins} title="No drops found" />}
        </div>
    );
};

export default BossLootPage;
