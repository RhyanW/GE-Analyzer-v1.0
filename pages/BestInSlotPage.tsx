import React, { useEffect, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { Shield, Calculator, Loader2, Coins, User } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { toolForPath } from '../config/tools';
import { CombatStyle, BisResult, SlotType, EquipableItem, AttackType, CombatFocus } from '../types';
import { getPlayerStats, PlayerStats } from '../services/osrs';
import { calculateBestInSlot } from '../services/bis';
import { parseGP } from '../utils/format';
import { UNLOCKS } from '../services/unlocks';
import ItemSelectorModal from '../components/ItemSelectorModal';
import { calculateSetStats } from '../services/bis';

const SlotDisplay = ({
    slot,
    item,
    icon,
    combatStyle,
    attackType,
    focus,
    onClick
}: {
    slot: string,
    item: EquipableItem | null,
    icon: string,
    combatStyle?: CombatStyle,
    attackType?: AttackType,
    focus?: CombatFocus,
    onClick?: () => void
}) => {
    // Helper to determine if a stat is relevant
    const isRelevant = (statKey: string) => {
        if (!combatStyle) return true; // Show all if no context
        if (statKey === 'prayer') return true;

        if (focus === CombatFocus.DEFENCE) {
            return statKey.startsWith('defence_');
        }

        switch (combatStyle) {
            case CombatStyle.MELEE:
                return statKey === 'melee_strength' || (attackType && statKey === `attack_${attackType.toLowerCase()}`);
            case CombatStyle.RANGED:
                return statKey === 'ranged_strength' || statKey === 'attack_ranged';
            case CombatStyle.MAGIC:
                return statKey === 'magic_damage' || statKey === 'attack_magic';
            default:
                return false;
        }
    };

    return (
        <div className="flex flex-col items-center group relative">
            <div
                onClick={onClick}
                className={`w-[3.75rem] h-[3.75rem] rounded-xl border flex items-center justify-center mb-0.5 transition-all relative overflow-hidden cursor-pointer hover:brightness-110 active:scale-95 ${item
                    ? 'bg-osrs-raised border-osrs-gold/70 shadow-glow'
                    : 'bg-osrs-bg/60 border-osrs-border'
                    }`}>
                {item ? (
                    <div className="w-full h-full p-0.5 flex items-center justify-center overflow-hidden">
                        {item.icon ? (
                            <img src={item.icon} alt={item.name} className="w-full h-full object-contain object-center drop-shadow-md" />
                        ) : (
                            <div className="text-xl">{icon}</div>
                        )}
                    </div>
                ) : (
                    <span className="text-xl opacity-20 grayscale">{icon}</span>
                )}
            </div>

            <span className={`text-[10px] font-bold text-center max-w-[100px] truncate px-1 py-0 rounded ${item ? 'text-gray-300' : 'text-transparent'}`}>
                {item ? item.name : 'Empty'}
            </span>
            {item && (
                <span className="text-[10px] text-osrs-gold font-mono mt-0.5">
                    {item.wiki_price?.toLocaleString()} gp
                </span>
            )}

            {/* HOVER TOOLTIP */}
            {item && (
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 bg-osrs-card border border-osrs-border-strong rounded-lg p-2.5 z-[100] hidden group-hover:block pointer-events-none shadow-xl">
                    <h4 className="text-osrs-gold text-xs font-semibold border-b border-osrs-border pb-1 mb-1">{item.name}</h4>
                    <div className="space-y-0.5 text-[10px]">
                        {Object.entries(item.stats).map(([key, val]) => {
                            // Ensure 'val' is a number and not 0 to prevent React errors and hide empty stats
                            if (typeof val !== 'number' || val === 0) return null;

                            const relevant = isRelevant(key);
                            // Format key for display (e.g. melee_strength -> Melee Str)
                            const label = key.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())
                                .replace('Melee Strength', 'Str Bonus')
                                .replace('Ranged Strength', 'Ranged Str')
                                .replace('Magic Damage', 'Magic Dmg')
                                .replace('Attack ', 'Att: ')
                                .replace('Defence ', 'Def: ');

                            return (
                                <div key={key} className={`flex justify-between ${relevant ? 'text-osrs-text font-semibold' : 'text-gray-500'}`}>
                                    <span>{label}</span>
                                    <span className={val > 0 ? 'text-osrs-green' : 'text-osrs-red'}>{val > 0 ? '+' : ''}{val}</span>
                                </div>
                            );
                        })}
                    </div>
                    <div className="mt-1 pt-1 border-t border-osrs-border text-[10px] text-osrs-gold text-right">
                        {item.wiki_price === 0 ? 'Unlocked (Free)' : `Price: ${item.wiki_price?.toLocaleString()} gp`}
                    </div>
                </div>
            )}
        </div>
    );
};

const StatRow = ({ label, value, highlight = false }: { label: string, value: string | number, highlight?: boolean }) => (
    <div className="flex justify-between items-center">
        <span className={`${highlight ? 'text-osrs-text font-semibold' : 'text-gray-400'}`}>{label}</span>
        <span className={`font-mono ${highlight ? 'text-osrs-gold font-semibold' : 'text-gray-200'}`}>{value}</span>
    </div>
);

const BestInSlotPage: React.FC = () => {
    const [combatStyle, setCombatStyle] = useState<CombatStyle>(CombatStyle.MELEE);
    const [attackType, setAttackType] = useState<AttackType>(AttackType.SLASH);
    const [focus, setFocus] = useState<CombatFocus>(CombatFocus.OFFENSE);
    const [budget, setBudget] = useState<number>(10000000); // 10M default
    const [budgetInput, setBudgetInput] = useState<string>('10,000,000');
    const { player, setPlayer } = usePlayer();
    const [username, setUsername] = useState<string>(player);
    useEffect(() => { setUsername(player); }, [player]);

    // New Filters
    const [isMembers, setIsMembers] = useState<boolean>(true);
    const [unlockedItems, setUnlockedItems] = useState<number[]>([]);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<BisResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [stats, setStats] = useState<PlayerStats | null>(null);

    // Auto-update attack type when style changes
    React.useEffect(() => {
        if (combatStyle === CombatStyle.RANGED) setAttackType(AttackType.RANGED);
        if (combatStyle === CombatStyle.MAGIC) setAttackType(AttackType.MAGIC);
        if (combatStyle === CombatStyle.MELEE && (attackType === AttackType.RANGED || attackType === AttackType.MAGIC)) {
            setAttackType(AttackType.SLASH); // Reset to slash for melee default
        }
    }, [combatStyle]);

    // Parse budget input when it changes
    React.useEffect(() => {
        const val = parseGP(budgetInput);
        // Only update if valid and different to prevent loops/resets
        if (val !== budget) {
            setBudget(val);
        }
    }, [budgetInput]);

    // Manual Swap State
    const [isSwapModalOpen, setIsSwapModalOpen] = useState(false);
    const [swapSlot, setSwapSlot] = useState<string>('');

    const handleSlotClick = (slot: string) => {
        if (!result) return;
        setSwapSlot(slot);
        setIsSwapModalOpen(true);
    };

    const handleItemSelect = (item: EquipableItem) => {
        if (!result) return;

        // 1. Update items
        const newItems = { ...result.items, [swapSlot]: item };

        // 2. Handle 2H logic
        const isNewItem2h = item.is2h || item.slot === '2h';

        if (isNewItem2h && swapSlot === SlotType.WEAPON) {
            // If equipping 2h weapon, remove shield
            newItems[SlotType.SHIELD] = null;
        }

        if (swapSlot === SlotType.SHIELD) {
            // If equipping shield, ensure we don't have a 2h weapon
            const weapon = newItems[SlotType.WEAPON];
            if (weapon && (weapon.is2h || weapon.slot === '2h')) {
                newItems[SlotType.WEAPON] = null;
            }
        }

        // 3. Recalculate stats
        const newResult = calculateSetStats(
            newItems,
            combatStyle,
            attackType,
            stats,
            0
        );

        // Update result preserving original budget if needed, but here we just update totals
        // For remaining budget, we can stick to the original logic:
        const newRemaining = budget - newResult.totalCost;

        setResult({
            ...newResult,
            remainingBudget: newRemaining
        });

        setIsSwapModalOpen(false);
    };

    const handleCalculate = async () => {
        setLoading(true);
        setError(null);
        setStats(null);

        if (!username.trim()) {
            setError("Username is required");
            setLoading(false);
            return;
        }

        try {
            let playerStats: PlayerStats | undefined;
            try {
                playerStats = await getPlayerStats(username);
                setStats(playerStats);
                setPlayer(username);
            } catch (e) {
                setError(`Could not find stats for user "${username}". Please check the spelling.`);
                setLoading(false);
                return;
            }

            const res = await calculateBestInSlot(combatStyle, budget, playerStats, attackType, focus, isMembers, unlockedItems);
            setResult(res);
        } catch (err) {
            console.error(err);
            setError("Failed to calculate Best in Slot. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const formatNumber = (num: number) => {
        if (num >= 1000000000) return (num / 1000000000).toFixed(2) + 'B';
        if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num.toLocaleString();
    };

    const getSlotIcon = (slot: string) => {
        // Simple placeholders
        switch (slot) {
            case SlotType.HEAD: return '🧢';
            case SlotType.CAPE: return '🧣';
            case SlotType.NECK: return '📿';
            case SlotType.AMMO: return '🏹';
            case SlotType.WEAPON: return '⚔️';
            case SlotType.BODY: return '👕';
            case SlotType.SHIELD: return '🛡️';
            case SlotType.LEGS: return '👖';
            case SlotType.HANDS: return '🧤';
            case SlotType.FEET: return '👢';
            case SlotType.RING: return '💍';
            default: return '❓';
        }
    };

    return (
        <div className="flex flex-col">
            {/* Header */}
            <PageHeader tool={toolForPath('/bis')!} />

            <div className="flex flex-col lg:flex-row gap-5 flex-1 min-h-0">
                {/* Sidebar - Configuration */}
                <div className="panel trim-gold w-full lg:w-80 p-5 flex flex-col gap-5 shrink-0 h-fit">
                    <div>
                        <h2 className="section-title mb-3">Configuration</h2>

                        {/* Game Mode */}
                        <div className="segmented mb-5">
                            <button
                                onClick={() => setIsMembers(false)}
                                className={!isMembers ? 'is-active' : ''}
                            >
                                F2P
                            </button>
                            <button
                                onClick={() => setIsMembers(true)}
                                className={isMembers ? 'is-active' : ''}
                            >
                                Members
                            </button>
                        </div>

                        

                        <p className="label">Combat style</p>


                        {/* ATTACK */}
                        <div className="mb-4">
                            <h3 className="text-xs font-medium text-gray-400 mb-1.5">Attack</h3>
                            <div className="flex gap-2">
                                {/* Melee Attack Types */}
                                {[
                                    { type: AttackType.STAB, icon: 'https://static.runelite.net/cache/item/icon/1207.png', label: 'Stab (Dagger)' },
                                    { type: AttackType.SLASH, icon: 'https://static.runelite.net/cache/item/icon/1325.png', label: 'Slash (Scimitar)' },
                                    { type: AttackType.CRUSH, icon: 'https://static.runelite.net/cache/item/icon/1339.png', label: 'Crush (Warhammer)' }
                                ].map((opt) => (
                                    <button
                                        key={opt.type}
                                        onClick={() => {
                                            setCombatStyle(CombatStyle.MELEE);
                                            setAttackType(opt.type);
                                            setFocus(CombatFocus.OFFENSE);
                                        }}
                                        className={`w-11 h-11 rounded-lg border transition-all p-1.5 ${combatStyle === CombatStyle.MELEE && attackType === opt.type && focus === CombatFocus.OFFENSE
                                            ? 'bg-osrs-gold/20 border-osrs-gold shadow-glow'
                                            : 'bg-osrs-card border-osrs-border hover:border-osrs-border-strong hover:bg-osrs-raised'
                                            }`}
                                        title={`Attack: ${opt.label}`}
                                    >
                                        <img src={opt.icon} alt={opt.label} className="w-full h-full object-contain" />
                                    </button>
                                ))}

                                {/* Ranged & Magic Attack */}
                                <button
                                    onClick={() => { setCombatStyle(CombatStyle.RANGED); setAttackType(AttackType.RANGED); setFocus(CombatFocus.OFFENSE); }}
                                    className={`w-11 h-11 rounded-lg border transition-all p-1.5 ${combatStyle === CombatStyle.RANGED && focus === CombatFocus.OFFENSE
                                        ? 'bg-osrs-gold/20 border-osrs-gold shadow-glow'
                                        : 'bg-osrs-card border-osrs-border hover:border-osrs-border-strong hover:bg-osrs-raised'
                                        }`}
                                    title="Ranged Attack (Bow)"
                                >
                                    <img src="https://static.runelite.net/cache/item/icon/861.png" alt="Ranged" className="w-full h-full object-contain" />
                                </button>
                                <button
                                    onClick={() => { setCombatStyle(CombatStyle.MAGIC); setAttackType(AttackType.MAGIC); setFocus(CombatFocus.OFFENSE); }}
                                    className={`w-11 h-11 rounded-lg border transition-all p-1.5 ${combatStyle === CombatStyle.MAGIC && focus === CombatFocus.OFFENSE
                                        ? 'bg-osrs-gold/20 border-osrs-gold shadow-glow'
                                        : 'bg-osrs-card border-osrs-border hover:border-osrs-border-strong hover:bg-osrs-raised'
                                        }`}
                                    title="Magic Attack (Staff)"
                                >
                                    <img src="https://static.runelite.net/cache/item/icon/1381.png" alt="Magic" className="w-full h-full object-contain" />
                                </button>
                            </div>
                        </div>

                        {/* DEFENCE */}
                        <div className="mb-4">
                            <h3 className="text-xs font-medium text-gray-400 mb-1.5">Defence</h3>
                            <div className="flex gap-2">
                                {[
                                    { type: AttackType.STAB, icon: 'https://static.runelite.net/cache/item/icon/1207.png', label: 'Stab Defence' },
                                    { type: AttackType.SLASH, icon: 'https://static.runelite.net/cache/item/icon/1325.png', label: 'Slash Defence' },
                                    { type: AttackType.CRUSH, icon: 'https://static.runelite.net/cache/item/icon/1339.png', label: 'Crush Defence' }
                                ].map((opt) => (
                                    <button
                                        key={opt.type}
                                        onClick={() => {
                                            // For Defence, we just set Focus to Defence and Attack Type to what we want to defend against
                                            setFocus(CombatFocus.DEFENCE);
                                            setAttackType(opt.type);
                                            // Combat style matters less for defence calculation unless restricting items, default to melee for generic tank
                                            setCombatStyle(CombatStyle.MELEE);
                                        }}
                                        className={`w-11 h-11 rounded-lg border transition-all p-1.5 ${focus === CombatFocus.DEFENCE && attackType === opt.type
                                            ? 'bg-osrs-gold/20 border-osrs-gold shadow-glow'
                                            : 'bg-osrs-card border-osrs-border hover:border-osrs-border-strong hover:bg-osrs-raised'
                                            }`}
                                        title={opt.label}
                                    >
                                        <img src={opt.icon} alt={opt.label} className="w-full h-full object-contain" />
                                    </button>
                                ))}

                                <button
                                    onClick={() => { setFocus(CombatFocus.DEFENCE); setAttackType(AttackType.RANGED); setCombatStyle(CombatStyle.RANGED); }}
                                    className={`w-11 h-11 rounded-lg border transition-all p-1.5 ${focus === CombatFocus.DEFENCE && attackType === AttackType.RANGED
                                        ? 'bg-osrs-gold/20 border-osrs-gold shadow-glow'
                                        : 'bg-osrs-card border-osrs-border hover:border-osrs-border-strong hover:bg-osrs-raised'
                                        }`}
                                    title="Ranged Defence"
                                >
                                    <img src="https://static.runelite.net/cache/item/icon/861.png" alt="Ranged Defence" className="w-full h-full object-contain" />
                                </button>

                                <button
                                    onClick={() => { setFocus(CombatFocus.DEFENCE); setAttackType(AttackType.MAGIC); setCombatStyle(CombatStyle.MAGIC); }}
                                    className={`w-11 h-11 rounded-lg border transition-all p-1.5 ${focus === CombatFocus.DEFENCE && attackType === AttackType.MAGIC
                                        ? 'bg-osrs-gold/20 border-osrs-gold shadow-glow'
                                        : 'bg-osrs-card border-osrs-border hover:border-osrs-border-strong hover:bg-osrs-raised'
                                        }`}
                                    title="Magic Defence"
                                >
                                    <img src="https://static.runelite.net/cache/item/icon/1381.png" alt="Magic Defence" className="w-full h-full object-contain" />
                                </button>
                            </div>
                        </div>





                    </div>

                    {/* Budget */}
                    <div>
                        <label className="label" htmlFor="bis-budget">
                            Budget (GP)
                        </label>
                        <div className="relative">
                            <Coins className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-osrs-gold" />
                            <input
                                id="bis-budget"
                                type="text"
                                value={budgetInput}
                                onChange={(e) => setBudgetInput(e.target.value)}
                                placeholder="e.g. 10m, 500k"
                                className="input pl-10 font-mono"
                            />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {[1000000, 10000000, 100000000, 1000000000].map((amt) => (
                                <button
                                    key={amt}
                                    onClick={() => {
                                        setBudget(amt);
                                        setBudgetInput(amt.toLocaleString());
                                    }}
                                    className={`chip ${budget === amt ? 'border-osrs-gold/60 bg-osrs-gold/15 text-osrs-gold' : ''}`}
                                >
                                    {amt >= 1000000000 ? '1B' : amt >= 1000000 ? `${amt / 1000000}M` : amt}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Unlocks */}
                    <div>
                        <label className="label">
                            Unlocks
                        </label>
                        <div className="grid grid-cols-4 gap-2">
                            {UNLOCKS.map((item) => {
                                const isUnlocked = unlockedItems.includes(item.id);
                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => {
                                            if (isUnlocked) {
                                                setUnlockedItems(prev => prev.filter(id => id !== item.id));
                                            } else {
                                                setUnlockedItems(prev => [...prev, item.id]);
                                            }
                                        }}
                                        className={`aspect-square p-1.5 rounded-lg border transition-all relative group
                                            ${isUnlocked
                                                ? 'bg-osrs-gold/15 border-osrs-gold/70'
                                                : 'bg-osrs-card border-osrs-border opacity-50 grayscale hover:opacity-100 hover:grayscale-0'
                                            }`}
                                        title={item.name}
                                    >
                                        <img src={item.icon} alt={item.name} className="w-full h-full object-contain" />
                                        {isUnlocked && (
                                            <div className="absolute -top-1 -right-1 w-3 h-3 bg-osrs-green rounded-full border-2 border-osrs-panel"></div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Username */}
                    <div>
                        <label className="label" htmlFor="bis-username">
                            Username <span className="text-osrs-red">*</span>
                        </label>
                        <div className="relative">
                            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                            <input
                                id="bis-username"
                                type="text"
                                value={username}
                                onChange={(e) => {
                                    setUsername(e.target.value);
                                    if (error === "Username is required") setError(null);
                                }}
                                placeholder="SourCitrix"
                                className={`input pl-10 ${error === "Username is required" ? "!border-osrs-red" : ""}`}
                            />
                        </div>
                    </div>

                    <div className="pt-1">
                        <button
                            onClick={handleCalculate}
                            disabled={loading}
                            className="btn-primary w-full py-3"
                        >
                            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calculator className="h-4 w-4" />}
                            {loading ? 'Optimizing…' : 'Find best gear'}
                        </button>
                    </div>

                    {/* Error Message */}
                    {
                        error && (
                            <div className="rounded-lg border border-osrs-red/40 bg-osrs-red/10 p-3 text-center text-xs text-osrs-red">
                                {error}
                            </div>
                        )
                    }
                </div >

                {/* Middle & Right Content */}
                {
                    !result ? (
                        /* Empty State */
                        <div className="flex-1 rounded-2xl border border-dashed border-osrs-border-strong bg-osrs-panel/40 p-6 relative flex flex-col items-center justify-center min-h-[420px]">
                            <div className="text-center space-y-3">
                                <Shield size={48} className="mx-auto text-osrs-red/70" />
                                <h3 className="font-fantasy text-xl font-semibold tracking-wide text-osrs-text">Ready to optimize</h3>
                                <p className="max-w-md mx-auto text-sm text-gray-500">
                                    Configure your combat style and budget on the left, then click Calculate to see the best possible gear setup.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Middle: Recommended Setup */}
                            <div className="panel flex-1 p-5 flex flex-col animate-fade-in-up min-w-0 lg:min-w-[320px]">
                                <h2 className="section-title border-b border-osrs-border pb-3 mb-4 text-center">
                                    Recommended Setup
                                </h2>
                                <div className="flex-1 flex items-center justify-center">
                                    <div className="grid grid-cols-3 gap-2 max-w-[320px] mx-auto relative cursor-default">
                                        {/* Row 1: Head */}
                                        <div className="col-start-2">
                                            <SlotDisplay slot={SlotType.HEAD} item={result.items[SlotType.HEAD]} icon={getSlotIcon(SlotType.HEAD)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.HEAD)} />
                                        </div>

                                        {/* Row 2: Cape, Neck, Ammo */}
                                        <div className="col-start-1 text-right"><SlotDisplay slot={SlotType.CAPE} item={result.items[SlotType.CAPE]} icon={getSlotIcon(SlotType.CAPE)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.CAPE)} /></div>
                                        <div className="col-start-2"><SlotDisplay slot={SlotType.NECK} item={result.items[SlotType.NECK]} icon={getSlotIcon(SlotType.NECK)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.NECK)} /></div>
                                        <div className="col-start-3"><SlotDisplay slot={SlotType.AMMO} item={result.items[SlotType.AMMO]} icon={getSlotIcon(SlotType.AMMO)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.AMMO)} /></div>

                                        {/* Row 3: Weapon, Body, Shield */}
                                        <div className="col-start-1"><SlotDisplay slot={SlotType.WEAPON} item={result.items[SlotType.WEAPON]} icon={getSlotIcon(SlotType.WEAPON)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.WEAPON)} /></div>
                                        <div className="col-start-2"><SlotDisplay slot={SlotType.BODY} item={result.items[SlotType.BODY]} icon={getSlotIcon(SlotType.BODY)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.BODY)} /></div>
                                        <div className="col-start-3"><SlotDisplay slot={SlotType.SHIELD} item={result.items[SlotType.SHIELD]} icon={getSlotIcon(SlotType.SHIELD)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.SHIELD)} /></div>

                                        {/* Row 4: Legs */}
                                        <div className="col-start-2"><SlotDisplay slot={SlotType.LEGS} item={result.items[SlotType.LEGS]} icon={getSlotIcon(SlotType.LEGS)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.LEGS)} /></div>

                                        {/* Row 5: Hands, Feet, Ring */}
                                        <div className="col-start-1"><SlotDisplay slot={SlotType.HANDS} item={result.items[SlotType.HANDS]} icon={getSlotIcon(SlotType.HANDS)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.HANDS)} /></div>
                                        <div className="col-start-2"><SlotDisplay slot={SlotType.FEET} item={result.items[SlotType.FEET]} icon={getSlotIcon(SlotType.FEET)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.FEET)} /></div>
                                        <div className="col-start-3"><SlotDisplay slot={SlotType.RING} item={result.items[SlotType.RING]} icon={getSlotIcon(SlotType.RING)} combatStyle={combatStyle} attackType={attackType} focus={focus} onClick={() => handleSlotClick(SlotType.RING)} /></div>
                                    </div>
                                </div>
                            </div>

                            {/* Right: Stats & Breakdown */}
                            <div className="w-full lg:w-80 space-y-4 shrink-0 animate-fade-in-right">
                                {/* Cost Summary */}
                                <div className="panel p-5">
                                    <h3 className="label !mb-4 border-b border-osrs-border pb-2 flex items-center justify-between">
                                        <span>Investment</span>
                                        <span className="text-osrs-green normal-case tracking-normal">{((result.totalCost / (result.totalCost + result.remainingBudget)) * 100).toFixed(0)}% Utilized</span>
                                    </h3>
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center">
                                            <span className="text-gray-400 text-sm">Spent</span>
                                            <span className="text-lg text-osrs-gold font-mono font-semibold">
                                                {formatNumber(result.totalCost)}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="text-gray-400 text-sm">Remaining</span>
                                            <span className="text-osrs-green font-mono">
                                                {formatNumber(result.remainingBudget)}
                                            </span>
                                        </div>
                                        <div className="h-1.5 bg-osrs-bg rounded-full overflow-hidden mt-2">
                                            <div
                                                className="h-full bg-gradient-to-r from-osrs-orange to-osrs-gold transition-all duration-1000"
                                                style={{ width: `${Math.min(100, (result.totalCost / (result.totalCost + result.remainingBudget)) * 100)}%` }}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Stats Summary */}
                                <div className="panel p-5 flex flex-col gap-4">
                                    {/* Header */}
                                    <h3 className="label !mb-0 border-b border-osrs-border pb-2 flex justify-between items-center">
                                        <span>Combat Stats</span>
                                        {result.maxHit > 0 && (
                                            <span className="badge bg-osrs-orange/10 text-osrs-orange font-mono">
                                                Max Hit: {result.maxHit}
                                            </span>
                                        )}
                                    </h3>

                                    {/* Attack Bonuses */}
                                    <div>
                                        <h4 className="text-[11px] font-medium text-gray-500 mb-1.5">Attack Bonuses</h4>
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                                            <StatRow label="Stab" value={result.totalStats.attack_stab} highlight={attackType === AttackType.STAB} />
                                            <StatRow label="Slash" value={result.totalStats.attack_slash} highlight={attackType === AttackType.SLASH} />
                                            <StatRow label="Crush" value={result.totalStats.attack_crush} highlight={attackType === AttackType.CRUSH} />
                                            <StatRow label="Magic" value={result.totalStats.attack_magic} highlight={attackType === AttackType.MAGIC} />
                                            <StatRow label="Ranged" value={result.totalStats.attack_ranged} highlight={attackType === AttackType.RANGED} />
                                        </div>
                                    </div>

                                    {/* Defence Bonuses */}
                                    <div>
                                        <h4 className="text-[11px] font-medium text-gray-500 mb-1.5">Defence Bonuses</h4>
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                                            <StatRow label="Stab" value={result.totalStats.defence_stab} highlight={focus === CombatFocus.DEFENCE} />
                                            <StatRow label="Slash" value={result.totalStats.defence_slash} highlight={focus === CombatFocus.DEFENCE} />
                                            <StatRow label="Crush" value={result.totalStats.defence_crush} highlight={focus === CombatFocus.DEFENCE} />
                                            <StatRow label="Magic" value={result.totalStats.defence_magic} highlight={focus === CombatFocus.DEFENCE} />
                                            <StatRow label="Ranged" value={result.totalStats.defence_ranged} highlight={focus === CombatFocus.DEFENCE} />
                                        </div>
                                    </div>

                                    {/* Other Bonuses */}
                                    <div>
                                        <h4 className="text-[11px] font-medium text-gray-500 mb-1.5">Other Bonuses</h4>
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                                            <StatRow label="Melee Str" value={result.totalStats.melee_strength} highlight={combatStyle === CombatStyle.MELEE} />
                                            <StatRow label="Ranged Str" value={result.totalStats.ranged_strength} highlight={combatStyle === CombatStyle.RANGED} />
                                            <StatRow label="Magic Dmg" value={`${result.totalStats.magic_damage}%`} highlight={combatStyle === CombatStyle.MAGIC} />
                                            <StatRow label="Prayer" value={result.totalStats.prayer} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </>
                    )
                }
            </div >

            <ItemSelectorModal
                isOpen={isSwapModalOpen}
                onClose={() => setIsSwapModalOpen(false)}
                slot={swapSlot}
                onSelect={handleItemSelect}
                playerStats={stats}
                isMembers={isMembers}
                unlockedItems={unlockedItems}
            />
        </div >
    );
};



export default BestInSlotPage;
