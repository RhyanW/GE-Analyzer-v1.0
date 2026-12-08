import { bucketQuery, bucketString } from './wiki';

/**
 * Damage-per-second maths following the OSRS Wiki's combat formulas:
 * effective level -> max hit and attack roll, monster defence roll = (level + 9) × (bonus + 64),
 * then hit chance from the two rolls. Special weapon effects and set bonuses are not modelled,
 * apart from the slayer helmet and salve amulet multipliers.
 */

export type Style = 'stab' | 'slash' | 'crush' | 'ranged' | 'magic';
export type MeleeStance = 'accurate' | 'aggressive' | 'controlled' | 'defensive';
export type RangedStance = 'accurate' | 'rapid' | 'longrange';
export type AmmoClass = 'light' | 'standard' | 'heavy';

export interface Boost { id: string; label: string; apply: (level: number) => number }
export interface PrayerOption { id: string; label: string; accuracy: number; damage: number }

export const MELEE_POTIONS: Boost[] = [
    { id: 'none', label: 'None', apply: l => l },
    { id: 'super', label: 'Super combat', apply: l => l + 5 + Math.floor(l * 0.15) },
    { id: 'regular', label: 'Combat potion', apply: l => l + 3 + Math.floor(l * 0.1) },
];
export const RANGED_POTIONS: Boost[] = [
    { id: 'none', label: 'None', apply: l => l },
    { id: 'ranging', label: 'Ranging potion', apply: l => l + 4 + Math.floor(l * 0.1) },
];
export const MAGIC_POTIONS: Boost[] = [
    { id: 'none', label: 'None', apply: l => l },
    { id: 'magic', label: 'Magic potion', apply: l => l + 4 },
    { id: 'imbued', label: 'Imbued heart', apply: l => l + 1 + Math.floor(l * 0.1) },
    { id: 'saturated', label: 'Saturated heart', apply: l => l + 4 + Math.floor(l * 0.1) },
];

export const MELEE_PRAYERS: PrayerOption[] = [
    { id: 'none', label: 'None', accuracy: 1, damage: 1 },
    { id: 'piety', label: 'Piety', accuracy: 1.2, damage: 1.23 },
    { id: 'chivalry', label: 'Chivalry', accuracy: 1.15, damage: 1.18 },
    { id: 'ultimate', label: 'Ultimate Strength + Incredible Reflexes', accuracy: 1.15, damage: 1.15 },
];
export const RANGED_PRAYERS: PrayerOption[] = [
    { id: 'none', label: 'None', accuracy: 1, damage: 1 },
    { id: 'rigour', label: 'Rigour', accuracy: 1.2, damage: 1.23 },
    { id: 'eagle', label: 'Eagle Eye', accuracy: 1.15, damage: 1.15 },
];
export const MAGIC_PRAYERS: PrayerOption[] = [
    { id: 'none', label: 'None', accuracy: 1, damage: 1 },
    { id: 'augury', label: 'Augury', accuracy: 1.25, damage: 1 },
    { id: 'mystic', label: 'Mystic Might', accuracy: 1.15, damage: 1 },
];

export interface Spell { id: string; label: string; speed: number; maxHit: (magicLevel: number) => number; poweredStaff?: boolean }
export const SPELLS: Spell[] = [
    { id: 'fire-surge', label: 'Fire Surge', speed: 5, maxHit: () => 24 },
    { id: 'fire-wave', label: 'Fire Wave', speed: 5, maxHit: () => 20 },
    { id: 'fire-blast', label: 'Fire Blast', speed: 5, maxHit: () => 16 },
    { id: 'fire-bolt', label: 'Fire Bolt', speed: 5, maxHit: () => 12 },
    { id: 'ice-barrage', label: 'Ice Barrage', speed: 5, maxHit: () => 30 },
    { id: 'blood-barrage', label: 'Blood Barrage', speed: 5, maxHit: () => 29 },
    { id: 'ice-blitz', label: 'Ice Blitz', speed: 5, maxHit: () => 26 },
    { id: 'trident-seas', label: 'Trident of the seas', speed: 4, poweredStaff: true, maxHit: l => Math.max(1, Math.floor(l / 3) - 5) },
    { id: 'trident-swamp', label: 'Trident of the swamp', speed: 4, poweredStaff: true, maxHit: l => Math.max(1, Math.floor(l / 3) - 2) },
    { id: 'sanguinesti', label: 'Sanguinesti staff', speed: 4, poweredStaff: true, maxHit: l => Math.max(1, Math.floor(l / 3) - 1) },
    { id: 'shadow', label: "Tumeken's shadow", speed: 5, poweredStaff: true, maxHit: l => Math.max(1, Math.floor(l / 3) + 1) },
];

export interface Monster {
    name: string;
    version: string;
    combatLevel: number;
    hitpoints: number;
    defenceLevel: number;
    magicLevel: number;
    defence: { stab: number; slash: number; crush: number; magic: number; ranged: number; light: number | null; standard: number | null; heavy: number | null };
    attributes: string[];
    size: number;
}

export interface DpsInput {
    style: Style;
    levels: { attack: number; strength: number; ranged: number; magic: number };
    potion: Boost;
    prayer: PrayerOption;
    meleeStance: MeleeStance;
    rangedStance: RangedStance;
    ammo: AmmoClass;
    /** Equipment attack bonus for the chosen style */
    attackBonus: number;
    /** Melee strength or ranged strength bonus */
    strengthBonus: number;
    /** Magic damage bonus, percent */
    magicDamage: number;
    /** Weapon attack speed in ticks (melee and ranged) */
    weaponSpeed: number;
    spell: Spell;
    slayerHelm: boolean;
    salve: boolean;
}

export interface DpsResult {
    maxHit: number;
    attackRoll: number;
    defenceRoll: number;
    hitChance: number;
    speedTicks: number;
    dps: number;
    /** Seconds to kill, ignoring overkill and regeneration */
    timeToKill: number;
    effectiveLevels: { accuracy: number; strength: number };
}

/** Chance that an attack roll beats a defence roll. */
export const hitChance = (attack: number, defence: number) =>
    attack > defence ? 1 - (defence + 2) / (2 * (attack + 1)) : attack / (2 * (defence + 1));

export const monsterDefenceRoll = (m: Monster, style: Style, ammo: AmmoClass) => {
    if (style === 'magic') return (m.magicLevel + 9) * (m.defence.magic + 64);
    const bonus = style === 'ranged' ? (m.defence[ammo] ?? m.defence.ranged) : m.defence[style];
    return (m.defenceLevel + 9) * (bonus + 64);
};

const undead = (m: Monster) => m.attributes.some(a => /undead/i.test(a));

/** Slayer helmet and salve don't stack; salve wins against undead. */
const gearMultiplier = (input: DpsInput, m: Monster) => {
    if (input.salve && undead(m)) return { accuracy: 1.2, damage: 1.2 };
    if (input.slayerHelm) return input.style === 'ranged' || input.style === 'magic' ? { accuracy: 1.15, damage: 1.15 } : { accuracy: 7 / 6, damage: 7 / 6 };
    return { accuracy: 1, damage: 1 };
};

export const calculateDps = (input: DpsInput, m: Monster): DpsResult => {
    const gear = gearMultiplier(input, m);
    let accuracyLevel: number;
    let strengthLevel = 0;
    let maxHit: number;
    let attackRoll: number;
    let speed: number;

    if (input.style === 'magic') {
        const magic = input.potion.apply(input.levels.magic);
        accuracyLevel = Math.floor(magic * input.prayer.accuracy) + 9;
        const shadow = input.spell.id === 'shadow';
        const bonus = shadow ? input.attackBonus * 3 : input.attackBonus;
        const damagePct = shadow ? input.magicDamage * 3 : input.magicDamage;
        attackRoll = Math.floor(accuracyLevel * (bonus + 64) * gear.accuracy);
        const base = input.spell.maxHit(magic);
        maxHit = Math.floor(Math.floor(base * (1 + damagePct / 100)) * gear.damage);
        speed = input.spell.speed;
    } else if (input.style === 'ranged') {
        const ranged = input.potion.apply(input.levels.ranged);
        const stance = input.rangedStance === 'accurate' ? 3 : 0;
        accuracyLevel = Math.floor(ranged * input.prayer.accuracy) + stance + 8;
        strengthLevel = Math.floor(ranged * input.prayer.damage) + stance + 8;
        attackRoll = Math.floor(accuracyLevel * (input.attackBonus + 64) * gear.accuracy);
        maxHit = Math.floor(Math.floor(0.5 + (strengthLevel * (input.strengthBonus + 64)) / 640) * gear.damage);
        speed = input.rangedStance === 'rapid' ? Math.max(1, input.weaponSpeed - 1) : input.weaponSpeed;
    } else {
        const attack = input.potion.apply(input.levels.attack);
        const strength = input.potion.apply(input.levels.strength);
        const s = input.meleeStance;
        accuracyLevel = Math.floor(attack * input.prayer.accuracy) + (s === 'accurate' ? 3 : s === 'controlled' ? 1 : 0) + 8;
        strengthLevel = Math.floor(strength * input.prayer.damage) + (s === 'aggressive' ? 3 : s === 'controlled' ? 1 : 0) + 8;
        attackRoll = Math.floor(accuracyLevel * (input.attackBonus + 64) * gear.accuracy);
        maxHit = Math.floor(Math.floor((strengthLevel * (input.strengthBonus + 64) + 320) / 640) * gear.damage);
        speed = input.weaponSpeed;
    }

    const defenceRoll = monsterDefenceRoll(m, input.style, input.ammo);
    const chance = hitChance(attackRoll, defenceRoll);
    // A successful hit deals 0..max evenly
    const dps = (chance * (maxHit / 2)) / (speed * 0.6);
    return {
        maxHit, attackRoll, defenceRoll, hitChance: chance, speedTicks: speed, dps,
        timeToKill: dps > 0 ? m.hitpoints / dps : Infinity,
        effectiveLevels: { accuracy: accuracyLevel, strength: strengthLevel },
    };
};

const FIELDS = [
    'page_name', 'version_anchor', 'combat_level', 'hitpoints', 'defence_level', 'magic_level',
    'stab_defence_bonus', 'slash_defence_bonus', 'crush_defence_bonus', 'magic_defence_bonus', 'range_defence_bonus',
    'light_range_defence_bonus', 'standard_range_defence_bonus', 'heavy_range_defence_bonus', 'attribute', 'size',
];

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const optNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export const parseMonster = (r: Record<string, any>): Monster => ({
    name: r.page_name,
    version: r.version_anchor || '',
    combatLevel: num(r.combat_level),
    hitpoints: num(r.hitpoints, 1),
    defenceLevel: num(r.defence_level, 1),
    magicLevel: num(r.magic_level, 1),
    defence: {
        stab: num(r.stab_defence_bonus), slash: num(r.slash_defence_bonus), crush: num(r.crush_defence_bonus),
        magic: num(r.magic_defence_bonus), ranged: num(r.range_defence_bonus),
        light: optNum(r.light_range_defence_bonus), standard: optNum(r.standard_range_defence_bonus), heavy: optNum(r.heavy_range_defence_bonus),
    },
    attributes: Array.isArray(r.attribute) ? r.attribute : r.attribute ? [r.attribute] : [],
    size: num(r.size, 1),
});

/** All versions of a monster page (e.g. Vorkath has a quest and a post-quest version). */
export const fetchMonster = async (page: string): Promise<Monster[]> => {
    const rows = await bucketQuery<Record<string, any>>(
        `bucket('infobox_monster').select(${FIELDS.map(f => `'${f}'`).join(',')}).where('page_name',${bucketString(page)}).run()`
    );
    return rows.map(parseMonster).filter(m => m.hitpoints > 0);
};
