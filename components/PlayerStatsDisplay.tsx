import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { PlayerStats, SkillData } from '../types';
import { Trophy, Clock, Star, X, ExternalLink, Calculator, Lock, Calendar, ChevronRight, Settings, Search, ChevronDown } from 'lucide-react';
import { getNextLevelXp, getXpForLevel, XP_RATES } from '../services/osrs';
import { SKILL_ACTIONS, SKILL_UNLOCKS, SKILL_PRESETS, WEAPON_DATA, getCombatLevel, UnlockCategory, POPULAR_GOALS, Goal } from '../services/skillData';

interface PlayerStatsDisplayProps {
    stats: PlayerStats;
    username: string;
    prices?: Record<number, { low: number; high: number }>;
}

const SKILL_NAMES: (keyof PlayerStats)[] = [
    'attack', 'hitpoints', 'mining',
    'strength', 'agility', 'smithing',
    'defence', 'herblore', 'fishing',
    'ranged', 'thieving', 'cooking',
    'prayer', 'crafting', 'firemaking',
    'magic', 'fletching', 'woodcutting',
    'runecraft', 'slayer', 'farming',
    'construction', 'hunter', 'sailing'
];

const COMBAT_SKILLS = ['attack', 'strength', 'defence', 'ranged', 'magic', 'hitpoints'];

const PlayerStatsDisplay: React.FC<PlayerStatsDisplayProps> = ({ stats, username, prices }) => {
    const [activeTab, setActiveTab] = useState<'skills' | 'goals'>('skills');
    const [selectedSkill, setSelectedSkill] = useState<keyof PlayerStats | null>(null);
    const [calcXpRate, setCalcXpRate] = useState<number>(50000);
    const [targetLevel, setTargetLevel] = useState<number>(99);
    const [maxHit, setMaxHit] = useState<number>(0);
    const [attackSpeed, setAttackSpeed] = useState<number>(4); // Ticks (4 = 2.4s)

    // Searchable Dropdown States
    const [methodSearch, setMethodSearch] = useState('');
    const [isMethodDropdownOpen, setIsMethodDropdownOpen] = useState(false);
    const [weaponSearch, setWeaponSearch] = useState('');
    const [isWeaponDropdownOpen, setIsWeaponDropdownOpen] = useState(false);

    // Combat Simulation State
    const [isSimMode, setIsSimMode] = useState(false);
    const [simStats, setSimStats] = useState<PlayerStats>(stats);

    const methodDropdownRef = useRef<HTMLDivElement>(null);
    const weaponDropdownRef = useRef<HTMLDivElement>(null);

    // Sync stats when they change (unless already simulating)
    useEffect(() => {
        setSimStats(stats);
    }, [stats]);

    const activeStats = isSimMode ? simStats : stats;

    const calculateTotalLevel = (s: PlayerStats) => {
        return SKILL_NAMES.reduce((acc, skill) => {
            const level = s[skill]?.level || 0;
            return acc + level;
        }, 0);
    };

    const totalLevel = calculateTotalLevel(activeStats);
    const originalTotalLevel = calculateTotalLevel(stats);
    const combatLevel = getCombatLevel(activeStats);
    const originalCombatLevel = getCombatLevel(stats);

    const updateSimLevel = (skill: keyof PlayerStats, change: number) => {
        setSimStats(prev => {
            const currentData = prev[skill] as SkillData;
            const newLevel = Math.min(99, Math.max(1, currentData.level + change));

            return {
                ...prev,
                [skill]: {
                    ...currentData,
                    level: newLevel,
                    xp: getXpForLevel(newLevel) // Auto update XP to min for that level
                }
            };
        });
    };

    useEffect(() => {
        if (selectedSkill) {
            setCalcXpRate(XP_RATES[selectedSkill] || 50000);
            setTargetLevel(99);
            setMaxHit(0);
            setAttackSpeed(4);
            setMethodSearch('');
            setWeaponSearch('');
        }
    }, [selectedSkill]);

    // Close dropdowns when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (methodDropdownRef.current && !methodDropdownRef.current.contains(event.target as Node)) {
                setIsMethodDropdownOpen(false);
            }
            if (weaponDropdownRef.current && !weaponDropdownRef.current.contains(event.target as Node)) {
                setIsWeaponDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    // Auto-calculate XP rate when Max Hit changes for combat skills
    useEffect(() => {
        if (selectedSkill && COMBAT_SKILLS.includes(selectedSkill) && maxHit > 0) {
            // Formula: (Max Hit / 2) * 4 XP * (3600 / (Speed * 0.6)) * Accuracy(0.8)
            // Hitpoints is 1.33 XP per damage
            const xpPerDamage = selectedSkill === 'hitpoints' ? 1.33 : 4;
            const attacksPerHour = 3600 / (attackSpeed * 0.6);
            const estimatedXpRate = (maxHit / 2) * xpPerDamage * attacksPerHour * 0.8;
            setCalcXpRate(Math.floor(estimatedXpRate));
        }
    }, [maxHit, attackSpeed, selectedSkill]);

    const getSkillIconUrl = (skillName: string) => {
        const capitalized = skillName.charAt(0).toUpperCase() + skillName.slice(1);
        return `https://oldschool.runescape.wiki/images/${capitalized}_icon.png`;
    };

    const calculateProgress = (level: number, currentXp: number) => {
        if (level === 99) return 100;
        const startXp = getXpForLevel(level);
        const nextXp = getNextLevelXp(level);
        const diff = nextXp - startXp;
        const progress = currentXp - startXp;
        return Math.min(100, Math.max(0, (progress / diff) * 100));
    };

    const formatXp = (xp: number) => {
        if (xp >= 10000000) return (xp / 1000000).toFixed(1) + 'M';
        if (xp >= 1000000) return (xp / 1000000).toFixed(2) + 'M';
        if (xp >= 10000) return (xp / 1000).toFixed(1) + 'k';
        return xp.toLocaleString();
    };

    const getProgressStyle = (percent: number) => ({
        width: `${percent}%`,
        background: 'linear-gradient(90deg, rgb(var(--c-orange)), rgb(var(--c-gold)))',
    });

    const getTargetXp = (level: number) => {
        if (level > 126) return 200000000; // Cap at 200m
        return getXpForLevel(level);
    };

    const NON_COMBAT_MAGIC_METHODS = [
        'Splashing',
        'High Alchemy',
        'Plank Make',
        'String Jewellery',
        'Stun-Alch',
        'Enchant Bolts (Dragonstone)',
        'Enchant Bolts (Onyx)'
    ];

    const showCombatSettings = selectedSkill && COMBAT_SKILLS.includes(selectedSkill) &&
        !(selectedSkill === 'magic' && NON_COMBAT_MAGIC_METHODS.includes(methodSearch));

    const overallXp = (stats as any).overall?.xp as number | undefined;
    const maxedCount = SKILL_NAMES.filter(s => (activeStats[s] as SkillData)?.level >= 99).length;

    return (
        <div className="flex flex-col gap-5">
            {/* Player summary */}
            <div className="panel trim-gold flex flex-col gap-5 p-5 md:flex-row md:items-center md:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.15em] text-gray-500">Player</p>
                    <h2 className="font-fantasy text-3xl font-semibold tracking-wide text-osrs-text">{username}</h2>
                </div>
                <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
                    {[
                        { label: 'Combat', value: combatLevel, original: originalCombatLevel, cls: 'text-osrs-orange' },
                        { label: 'Total level', value: totalLevel, original: originalTotalLevel, cls: 'text-osrs-gold' },
                        { label: 'Total XP', value: overallXp ? formatXp(overallXp) : '–', cls: 'text-osrs-text' },
                        { label: 'Level 99s', value: maxedCount, cls: 'text-osrs-green' },
                    ].map(stat => {
                        const changed = isSimMode && stat.original !== undefined && stat.value !== stat.original;
                        return (
                            <div key={stat.label}>
                                <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{stat.label}</dt>
                                <dd className={`font-mono text-2xl font-semibold ${changed ? 'text-osrs-blue' : stat.cls}`}>
                                    {typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}
                                    {changed && <span className="ml-1.5 text-xs font-normal text-gray-500">was {stat.original}</span>}
                                </dd>
                            </div>
                        );
                    })}
                </dl>
            </div>

            {/* Tabs & simulation */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="segmented sm:w-64">
                    <button onClick={() => setActiveTab('skills')} className={activeTab === 'skills' ? 'is-active' : ''}>Skills</button>
                    <button onClick={() => setActiveTab('goals')} className={activeTab === 'goals' ? 'is-active' : ''}>Goals</button>
                </div>
                <button
                    onClick={() => setIsSimMode(!isSimMode)}
                    className={isSimMode ? 'btn border border-osrs-blue/60 bg-osrs-blue/15 text-osrs-blue hover:bg-osrs-blue/25' : 'btn-secondary'}
                    title="Try out combat level changes"
                >
                    <Calculator className="h-4 w-4" />
                    {isSimMode ? 'Exit simulation' : 'Simulate combat levels'}
                </button>
            </div>
            {isSimMode && (
                <p className="-mt-2 text-xs text-osrs-blue">Use + and − on the combat skills to see how your combat level changes.</p>
            )}

            {activeTab === 'skills' ? (
                <div className="grid grid-cols-3 gap-2 md:gap-3 animate-fade-in">
                    {SKILL_NAMES.map((skillKey) => {
                        const data = activeStats[skillKey] as SkillData;
                        const progress = calculateProgress(data.level, data.xp);
                        const isCombat = COMBAT_SKILLS.includes(skillKey as string);
                        const isMax = data.level >= 99;
                        const simChanged = isSimMode && data.level !== (stats[skillKey] as SkillData).level;

                        return (
                            <button
                                type="button"
                                key={skillKey}
                                onClick={() => setSelectedSkill(skillKey)}
                                title={skillKey.charAt(0).toUpperCase() + skillKey.slice(1)}
                                aria-label={`${skillKey} level ${data.level}`}
                                className={`card group relative overflow-hidden p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-osrs-gold/50 md:p-3.5
                                    ${isMax ? 'border-osrs-gold/30 bg-gradient-to-br from-osrs-gold/[0.07] to-transparent' : ''}
                                    ${isSimMode && isCombat ? 'ring-1 ring-osrs-blue/40' : ''}`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <img
                                            src={getSkillIconUrl(skillKey)}
                                            alt=""
                                            className="h-6 w-6 shrink-0 object-contain"
                                            onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }}
                                        />
                                        <span className="hidden truncate text-sm font-medium capitalize text-gray-300 sm:inline">{skillKey}</span>
                                    </div>
                                    <span className={`font-mono text-lg font-semibold leading-none md:text-xl ${simChanged ? 'text-osrs-blue' : isMax ? 'text-osrs-gold' : 'text-osrs-text'}`}>
                                        {data.level}
                                    </span>
                                </div>

                                <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-osrs-bg">
                                    <div
                                        className={`h-full rounded-full transition-all duration-500 ${isMax ? 'bg-osrs-gold shadow-[0_0_6px_rgb(var(--c-gold)/0.8)]' : 'bg-gradient-to-r from-osrs-orange to-osrs-gold'}`}
                                        style={{ width: `${progress}%` }}
                                    />
                                </div>

                                <div className="mt-1.5 hidden items-center justify-between text-[11px] text-gray-500 md:flex">
                                    <span className="font-mono">{formatXp(data.xp)} xp</span>
                                    {!isMax && <span>{Math.floor(progress)}%</span>}
                                    {isMax && <span className="text-osrs-gold">Max</span>}
                                </div>

                                {isSimMode && isCombat && (
                                    <div className="mt-2 flex gap-1" onClick={(e) => e.stopPropagation()}>
                                        <span
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => updateSimLevel(skillKey, -1)}
                                            className="grid h-6 flex-1 place-items-center rounded border border-osrs-border bg-osrs-bg text-sm text-gray-300 hover:border-osrs-red/60 hover:text-osrs-red"
                                            aria-label={`Lower ${skillKey}`}
                                        >−</span>
                                        <span
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => updateSimLevel(skillKey, 1)}
                                            className="grid h-6 flex-1 place-items-center rounded border border-osrs-border bg-osrs-bg text-sm text-gray-300 hover:border-osrs-green/60 hover:text-osrs-green"
                                            aria-label={`Raise ${skillKey}`}
                                        >+</span>
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 animate-fade-in">
                    {POPULAR_GOALS.map((goal, i) => {
                        const allMet = goal.requirements.every(req => activeStats[req.skill].level >= req.level);
                        return (
                            <div key={i} className={`card flex flex-col gap-3 p-4 ${allMet ? 'border-osrs-green/40' : ''}`}>
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <h4 className="flex items-center gap-2 font-fantasy text-lg font-semibold tracking-wide text-osrs-text">
                                            {goal.name}
                                            {allMet && <Trophy className="h-4 w-4 text-osrs-green" />}
                                        </h4>
                                        <p className="text-xs text-gray-500">{goal.description}</p>
                                    </div>
                                    <span className={`badge ${goal.type === 'Quest' ? 'bg-osrs-blue/10 text-osrs-blue' : 'bg-osrs-magic/10 text-osrs-magic'}`}>
                                        {goal.type}
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    {goal.requirements.map((req, r) => {
                                        const currentLevel = activeStats[req.skill].level;
                                        const isMet = currentLevel >= req.level;
                                        return (
                                            <div key={r} className="flex items-center gap-2 rounded-md bg-osrs-bg/50 px-2.5 py-2">
                                                <img src={getSkillIconUrl(req.skill)} className="h-4 w-4" alt="" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex justify-between text-[11px]">
                                                        <span className="truncate capitalize text-gray-400">{req.skill}</span>
                                                        <span className={`font-mono ${isMet ? 'text-osrs-green' : 'text-osrs-orange'}`}>
                                                            {currentLevel}/{req.level}
                                                        </span>
                                                    </div>
                                                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-osrs-bg">
                                                        <div
                                                            className={`h-full rounded-full transition-all duration-500 ${isMet ? 'bg-osrs-green' : 'bg-osrs-orange'}`}
                                                            style={{ width: `${Math.min(100, (currentLevel / req.level) * 100)}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Advanced Skill Detail Modal */}
            {selectedSkill && createPortal(
                <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/75 backdrop-blur-sm p-0 lg:p-4 animate-fade-in" onClick={() => setSelectedSkill(null)}>
                    <div className="bg-osrs-bg lg:border border-osrs-border-strong rounded-none lg:rounded-2xl p-5 md:p-6 lg:w-[min(1100px,92vw)] w-screen h-screen lg:h-auto shadow-2xl relative flex flex-col gap-6 pt-12 md:pt-6 lg:max-h-[90vh] overflow-y-auto animate-in" onClick={(e) => e.stopPropagation()}>

                        <button
                            onClick={() => setSelectedSkill(null)}
                            className="absolute top-4 right-4 z-20 rounded-lg p-2 text-gray-400 transition-colors hover:bg-white/5 hover:text-osrs-text"
                        >
                            <X size={20} />
                        </button>

                        {/* Header Row */}
                        <div className="relative z-10 flex items-center gap-4 border-b border-osrs-border pb-4">
                            <img
                                src={getSkillIconUrl(selectedSkill)}
                                alt={selectedSkill}
                                className="w-16 h-16 object-contain drop-shadow-lg"
                            />
                            <div>
                                <h3 className="text-3xl font-fantasy font-semibold tracking-wide text-osrs-text capitalize">{selectedSkill}</h3>
                                <div className="flex items-center gap-3 text-sm">
                                    <span className="badge bg-osrs-gold/10 text-osrs-gold !text-xs !normal-case">Level {(stats[selectedSkill] as SkillData).level}</span>
                                    <span className="text-gray-400">
                                        Rank: {(stats[selectedSkill] as SkillData).rank === -1 ? 'Unranked' : (stats[selectedSkill] as SkillData).rank.toLocaleString()}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Main Content Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">

                            {/* Section 1: Current Level & XP Heatmap */}
                            <div className="flex flex-col gap-4">
                                <div className="card p-4 h-full">
                                    <h4 className="section-title !text-base mb-4 flex items-center gap-2">
                                        <Star size={16} /> Level Progress
                                    </h4>

                                    {/* Stats Grid */}
                                    <div className="grid grid-cols-2 gap-4 mb-6">
                                        <div className="rounded-lg bg-osrs-bg/60 p-3">
                                            <div className="text-[11px] uppercase tracking-wider text-gray-500">Current XP</div>
                                            <div className="text-osrs-text font-mono text-lg">{(stats[selectedSkill] as SkillData).xp.toLocaleString()}</div>
                                        </div>
                                        <div className="rounded-lg bg-osrs-bg/60 p-3">
                                            <div className="text-[11px] uppercase tracking-wider text-gray-500">Next Level</div>
                                            <div className="text-osrs-text font-mono text-lg">
                                                {(stats[selectedSkill] as SkillData).level < 99
                                                    ? getNextLevelXp((stats[selectedSkill] as SkillData).level).toLocaleString()
                                                    : 'MAX'}
                                            </div>
                                        </div>
                                        <div className="rounded-lg bg-osrs-bg/60 p-3 col-span-2">
                                            <div className="flex justify-between items-end mb-1">
                                                <div className="text-[11px] uppercase tracking-wider text-gray-500">Remaining XP</div>
                                                <div className="text-osrs-yellow font-mono">
                                                    {(stats[selectedSkill] as SkillData).level < 99
                                                        ? (getNextLevelXp((stats[selectedSkill] as SkillData).level) - (stats[selectedSkill] as SkillData).xp).toLocaleString()
                                                        : '0'}
                                                </div>
                                            </div>
                                            <div className="w-full bg-osrs-bg h-1.5 rounded-full overflow-hidden">
                                                <div
                                                    className="h-full transition-all duration-500"
                                                    style={getProgressStyle(calculateProgress((stats[selectedSkill] as SkillData).level, (stats[selectedSkill] as SkillData).xp))}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                </div>
                            </div>

                            {/* Next Unlocks Section */}
                            <div className="card p-4">
                                <h4 className="section-title !text-base mb-3 flex items-center gap-2">
                                    <Lock size={16} /> Upcoming Unlocks
                                </h4>
                                <div className="flex flex-col gap-2">
                                    {(SKILL_UNLOCKS[selectedSkill] || [])
                                        .filter(u => u.level > (stats[selectedSkill] as SkillData).level)
                                        .sort((a, b) => a.level - b.level)
                                        .slice(0, 3)
                                        .map((unlock, idx) => (
                                            <div key={idx} className="flex items-center gap-3 rounded-lg bg-osrs-bg/60 p-2.5">
                                                <div className="grid place-items-center bg-osrs-raised border border-osrs-border w-10 h-10 rounded-lg shrink-0">
                                                    <span className="text-osrs-text font-semibold text-sm">{unlock.level}</span>
                                                </div>
                                                <div className="flex-1">
                                                    <p className="text-sm text-gray-200">{unlock.description}</p>
                                                    <span className="badge mt-1 bg-osrs-gold/10 text-osrs-gold">
                                                        {unlock.category}
                                                    </span>
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-[10px] text-gray-500 block">XP Left</span>
                                                    <span className="text-xs text-gray-400 font-mono">
                                                        {(getXpForLevel(unlock.level) - (stats[selectedSkill] as SkillData).xp).toLocaleString()}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    {!(SKILL_UNLOCKS[selectedSkill] || []).some(u => u.level > (stats[selectedSkill] as SkillData).level) && (
                                        <div className="text-gray-500 text-sm italic text-center py-4">No specific unlocks tracked for future levels.</div>
                                    )}
                                </div>
                            </div>

                            {/* Section 2: Time to 99 Calculator */}
                            <div className="flex flex-col gap-4">
                                <div className="card p-4 h-full">
                                    <h4 className="section-title !text-base mb-4 flex items-center gap-2">
                                        <Calculator size={16} /> Time to Level Calculator
                                    </h4>

                                    <div className="space-y-4">
                                        {/* Target Level Input */}
                                        <div className="flex gap-4">
                                            <div className="flex-1">
                                                <label className="label !mb-1.5">Target Level</label>
                                                <input
                                                    type="number"
                                                    min="1" max="126"
                                                    value={targetLevel}
                                                    onChange={(e) => setTargetLevel(Number(e.target.value))}
                                                    className="input py-2 font-mono"
                                                />
                                            </div>
                                            {SKILL_PRESETS[selectedSkill] && (
                                                <div className="flex-1 relative" ref={methodDropdownRef}>
                                                    <label className="label !mb-1.5">Method Preset</label>
                                                    <div
                                                        className="relative"
                                                        onClick={() => setIsMethodDropdownOpen(!isMethodDropdownOpen)}
                                                    >
                                                        <input
                                                            type="text"
                                                            value={methodSearch}
                                                            onChange={(e) => {
                                                                setMethodSearch(e.target.value);
                                                                setIsMethodDropdownOpen(true);
                                                            }}
                                                            placeholder="Search method..."
                                                            className="input py-2 text-sm pr-8"
                                                        />
                                                        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={14} />
                                                    </div>

                                                    {isMethodDropdownOpen && (
                                                        <div className="absolute top-full left-0 right-0 mt-1 bg-osrs-card border border-osrs-border-strong rounded-lg shadow-2xl z-50 max-h-56 overflow-y-auto py-1">
                                                            {SKILL_PRESETS[selectedSkill]!
                                                                .filter(preset => preset.name.toLowerCase().includes(methodSearch.toLowerCase()))
                                                                .map((preset, i) => (
                                                                    <div
                                                                        key={i}
                                                                        onClick={() => {
                                                                            setCalcXpRate(preset.xpRate);
                                                                            setMethodSearch(preset.name);
                                                                            setIsMethodDropdownOpen(false);
                                                                        }}
                                                                        className="px-3 py-2 hover:bg-osrs-gold/10 cursor-pointer text-sm text-gray-300 hover:text-osrs-text"
                                                                    >
                                                                        <div className="font-bold">{preset.name}</div>
                                                                        <div className="text-xs text-osrs-gold">{preset.xpRate.toLocaleString()} XP/hr</div>
                                                                    </div>
                                                                ))
                                                            }
                                                            {SKILL_PRESETS[selectedSkill]!.filter(preset => preset.name.toLowerCase().includes(methodSearch.toLowerCase())).length === 0 && (
                                                                <div className="px-3 py-2 text-xs text-gray-500 italic">No methods found</div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Combat Stats Input */}
                                        {showCombatSettings && (
                                            <div className="rounded-lg border border-osrs-border bg-osrs-bg/40 p-3 space-y-3">
                                                <div className="flex items-center gap-2 text-xs text-osrs-yellow font-semibold">
                                                    <Settings size={12} /> Combat Settings
                                                </div>
                                                <div className="flex gap-4">
                                                    <div className="flex-1">
                                                        <label className="label !mb-1.5">Max Hit</label>
                                                        <input
                                                            type="number"
                                                            value={maxHit}
                                                            onChange={(e) => setMaxHit(Number(e.target.value))}
                                                            placeholder="0"
                                                            className="input py-2 font-mono"
                                                        />
                                                    </div>
                                                    <div className="flex-1 relative" ref={weaponDropdownRef}>
                                                        <label className="label !mb-1.5">Weapon</label>
                                                        <div
                                                            className="relative"
                                                            onClick={() => setIsWeaponDropdownOpen(!isWeaponDropdownOpen)}
                                                        >
                                                            <input
                                                                type="text"
                                                                value={weaponSearch}
                                                                onChange={(e) => {
                                                                    setWeaponSearch(e.target.value);
                                                                    setIsWeaponDropdownOpen(true);
                                                                }}
                                                                placeholder="Search weapon..."
                                                                className="input py-2 text-sm pr-8"
                                                            />
                                                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={14} />
                                                        </div>

                                                        {isWeaponDropdownOpen && (
                                                            <div className="absolute top-full left-0 right-0 mt-1 bg-osrs-card border border-osrs-border-strong rounded-lg shadow-2xl z-50 max-h-56 overflow-y-auto py-1">
                                                                {WEAPON_DATA
                                                                    .filter(w => {
                                                                        const matchesSearch = w.name.toLowerCase().includes(weaponSearch.toLowerCase());
                                                                        let matchesCategory = true;
                                                                        if (selectedSkill === 'ranged') matchesCategory = w.category === 'Ranged';
                                                                        else if (selectedSkill === 'magic') matchesCategory = w.category === 'Magic';
                                                                        else if (['attack', 'strength', 'defence'].includes(selectedSkill as string)) matchesCategory = w.category === 'Melee';
                                                                        return matchesSearch && matchesCategory;
                                                                    })
                                                                    .map((w, i) => (
                                                                        <div
                                                                            key={i}
                                                                            onClick={() => {
                                                                                setAttackSpeed(w.speed);
                                                                                setWeaponSearch(w.name);
                                                                                setIsWeaponDropdownOpen(false);
                                                                            }}
                                                                            className="px-3 py-2 hover:bg-osrs-gold/10 cursor-pointer text-sm text-gray-300 hover:text-osrs-text flex justify-between items-center"
                                                                        >
                                                                            <span>{w.name}</span>
                                                                            <span className="badge bg-osrs-gold/10 text-osrs-gold">{w.speed} ticks</span>
                                                                        </div>
                                                                    ))
                                                                }
                                                                {WEAPON_DATA.filter(w => {
                                                                    const matchesSearch = w.name.toLowerCase().includes(weaponSearch.toLowerCase());
                                                                    let matchesCategory = true;
                                                                    if (selectedSkill === 'ranged') matchesCategory = w.category === 'Ranged';
                                                                    else if (selectedSkill === 'magic') matchesCategory = w.category === 'Magic';
                                                                    else if (['attack', 'strength', 'defence'].includes(selectedSkill as string)) matchesCategory = w.category === 'Melee';
                                                                    return matchesSearch && matchesCategory;
                                                                }).length === 0 && (
                                                                        <div className="px-3 py-2 text-xs text-gray-500 italic">No weapons found</div>
                                                                    )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="text-[10px] text-gray-500 italic flex justify-between">
                                                    <span>*Estimates XP/hr based on continuous combat.</span>
                                                    {attackSpeed > 0 && <span className="text-osrs-yellow">Speed: {attackSpeed} ticks ({attackSpeed * 0.6}s)</span>}
                                                </div>
                                            </div>
                                        )}

                                        {/* XP Rate Input */}
                                        <div>
                                            <label className="label !mb-1.5">XP Rate (XP/hr)</label>
                                            <input
                                                type="number"
                                                value={calcXpRate}
                                                onChange={(e) => setCalcXpRate(Number(e.target.value))}
                                                className="input py-2 font-mono"
                                            />
                                        </div>

                                        {/* Results */}
                                        <div className="rounded-lg border border-osrs-gold/25 bg-osrs-gold/[0.04] p-3.5 space-y-2">
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-gray-300">XP Needed:</span>
                                                <span className="text-osrs-text font-mono font-bold">
                                                    {(getTargetXp(targetLevel) - (stats[selectedSkill] as SkillData).xp > 0
                                                        ? getTargetXp(targetLevel) - (stats[selectedSkill] as SkillData).xp
                                                        : 0).toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
                                                <span className="text-gray-300">Time to Goal:</span>
                                                <span className="text-osrs-gold font-mono font-bold">
                                                    {calcXpRate > 0
                                                        ? Math.max(0, (getTargetXp(targetLevel) - (stats[selectedSkill] as SkillData).xp) / calcXpRate).toFixed(1)
                                                        : '∞'} hours
                                                </span>
                                            </div>

                                            {/* Real-time Cost Calculation */}
                                            {(() => {
                                                const currentMethod = SKILL_PRESETS[selectedSkill!]?.find(p => p.name === methodSearch);

                                                // Common metrics
                                                const xpNeeded = Math.max(0, getTargetXp(targetLevel) - (stats[selectedSkill!] as SkillData).xp);

                                                if (currentMethod?.requirements) {
                                                    if (!prices) {
                                                        return (
                                                            <div className="flex items-center gap-2 justify-center py-2 text-xs text-gray-500 animate-pulse">
                                                                <Clock size={12} /> Loading live prices...
                                                            </div>
                                                        );
                                                    }

                                                    let costPerAction = 0;
                                                    let missingData = false;

                                                    currentMethod.requirements.forEach(req => {
                                                        const p = prices[req.id];
                                                        if (!p) {
                                                            missingData = true;
                                                            return;
                                                        }
                                                        const buyPrice = p.high || p.low || 0;
                                                        const sellPrice = p.low || p.high || 0;
                                                        if (req.type === 'input') costPerAction += buyPrice * req.qty;
                                                        else costPerAction -= sellPrice * req.qty;
                                                    });

                                                    if (missingData) {
                                                        return (
                                                            <div className="text-xs text-osrs-red text-center py-1">
                                                                Price data unavailable for this method.
                                                            </div>
                                                        );
                                                    }

                                                    const gpPerXp = currentMethod.xpPerAction ? costPerAction / currentMethod.xpPerAction : 0;
                                                    const totalCost = (gpPerXp * xpNeeded);

                                                    return (
                                                        <div className="space-y-2 pt-1">
                                                            <div className="flex justify-between items-center text-sm">
                                                                <span className="text-gray-300">GP / XP:</span>
                                                                <span className={`font-mono font-bold ${gpPerXp > 0 ? 'text-osrs-red' : 'text-osrs-green'}`}>
                                                                    {gpPerXp > 0 ? '+' : ''}{gpPerXp.toFixed(2)} gp
                                                                </span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-sm">
                                                                <span className="text-gray-300">Total Cost:</span>
                                                                <span className={`font-mono font-bold ${totalCost > 0 ? 'text-osrs-red' : 'text-osrs-green'}`}>
                                                                    {totalCost > 0 ? '+' : ''}{Math.abs(totalCost) >= 1000000
                                                                        ? (totalCost / 1000000).toFixed(2) + 'M'
                                                                        : Math.floor(totalCost).toLocaleString()} gp
                                                                </span>
                                                            </div>
                                                        </div>
                                                    );
                                                } else if (currentMethod?.xpPerAction) {
                                                    return (
                                                        <div className="flex justify-between items-center text-xs pt-1 text-gray-400">
                                                            <span>Actions Required:</span>
                                                            <span className="text-osrs-text font-mono">{Math.ceil(xpNeeded / currentMethod.xpPerAction).toLocaleString()}</span>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            })()}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Wiki Link Footer */}
                        <div className="relative z-10 flex justify-end">
                            <a
                                href={`https://oldschool.runescape.wiki/w/Pay-to-play_${selectedSkill}_training`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-ghost !px-3 text-osrs-orange"
                            >
                                View full guide on OSRS Wiki <ExternalLink size={12} />
                            </a>
                        </div>
                    </div>
                </div>
                , document.body)}
        </div>
    );
};

export default PlayerStatsDisplay;
