import { describe, expect, it } from 'vitest';
import { parseDropRow, parseRarity, valueDrops } from './loot';
import { parseRequirements, checkQuest, QuestInfo } from './quests';
import { calculateDps, hitChance, MAGIC_POTIONS, MAGIC_PRAYERS, MELEE_POTIONS, MELEE_PRAYERS, Monster, RANGED_POTIONS, RANGED_PRAYERS, SPELLS, DpsInput } from './dps';
import { flipProfit, summarizeLedger, ledgerToCsv } from './ledger';
import { computeMovers } from './movers';
import { buildPlan } from './goals';
import { scoreInvestment } from './investments';
import { MembershipStatus, CompletedFlip, PlayerStats } from '../types';

describe('loot', () => {
    it('parses Wiki rarities', () => {
        expect(parseRarity('Always')).toBe(1);
        expect(parseRarity('1/128')).toBeCloseTo(1 / 128);
        expect(parseRarity('25/2,730')).toBeCloseTo(25 / 2730);
        expect(parseRarity('1/1,136.4')).toBeCloseTo(1 / 1136.4);
        expect(parseRarity('2 × 1/40')).toBeCloseTo(2 / 40);
        expect(parseRarity('Varies')).toBeNull();
        expect(parseRarity(undefined)).toBeNull();
    });

    it('values a drop line at the mid price, coins at 1 gp', () => {
        const row = (item: string, rarity: string, low: number, high: number) => parseDropRow({
            drop_json: JSON.stringify({ 'Dropped item': item, Rarity: rarity, 'Quantity Low': low, 'Quantity High': high, Rolls: 1, 'Drop Quantity': `${low}–${high}`, 'Dropped from': 'Boss' }),
        })!;
        const drops = valueDrops(
            [row('Coins', 'Always', 1000, 3000), row('Dragon bones', '1/2', 2, 2), row('Pet rock', '1/100', 1, 1)],
            [{ id: 536, name: 'Dragon bones' } as any],
            { 536: { high: 3000, low: 2000, highTime: 0, lowTime: 0 } }
        );
        expect(drops[0].expected).toBe(2000);
        expect(drops[1].expected).toBe(0.5 * 2 * 2500);
        expect(drops[2].expected).toBe(0); // untradeable, no price
    });
});

describe('quests', () => {
    const known = new Map([['dragon slayer i', 'Dragon Slayer I'], ['monkey madness i', 'Monkey Madness I'], ['the grand tree', 'The Grand Tree'], ['monkey madness ii', 'Monkey Madness II']]);
    const markup = [
        '*Completion of the following quests:',
        '**[[Monkey Madness I]]',
        '***[[The Grand Tree]]',
        '***[[Balloon transport system#Grand Tree|Balloon]] unlocked',
        '*<span class="scp" data-skill="Slayer" data-level="69">69 [[Slayer]]</span> [not boostable]',
        '*<span class="scp" data-skill="Crafting" data-level="70">70 [[Crafting]]</span>',
        '*<span class="scp" data-skill="Quest points" data-level="32">32 [[Quest points]]</span>',
    ].join('\n');

    it('reads skills, quest points and prerequisite quests', () => {
        const r = parseRequirements(markup, 'Monkey Madness II', known);
        expect(r.skills).toEqual([
            { skill: 'slayer', level: 69, boostable: false },
            { skill: 'crafting', level: 70, boostable: true },
        ]);
        expect(r.questPointsRequired).toBe(32);
        expect(r.quests.sort()).toEqual(['Monkey Madness I', 'The Grand Tree']);
    });

    it('checks a quest against a player', () => {
        const quest: QuestInfo = { name: 'Monkey Madness II', difficulty: 'Grandmaster', length: '', questPoints: 4, ...parseRequirements(markup, 'Monkey Madness II', known) };
        const stats = { slayer: { level: 70 }, crafting: { level: 60 } } as unknown as PlayerStats;
        const c = checkQuest(quest, stats, new Set(['Monkey Madness I']), 40);
        expect(c.status).toBe('blocked');
        expect(c.missingSkills.map(s => s.skill)).toEqual(['crafting']);
        expect(c.missingQuests).toEqual(['The Grand Tree']);
        expect(checkQuest(quest, stats, new Set(['Monkey Madness II']), 0).status).toBe('done');
    });
});

describe('dps', () => {
    const monster: Monster = {
        name: 'Dummy', version: '', combatLevel: 100, hitpoints: 100, defenceLevel: 50, magicLevel: 50,
        defence: { stab: 0, slash: 0, crush: 0, magic: 0, ranged: 0, light: null, standard: null, heavy: null },
        attributes: [], size: 1,
    };
    const base: DpsInput = {
        style: 'slash', levels: { attack: 99, strength: 99, ranged: 99, magic: 99 },
        potion: MELEE_POTIONS[0], prayer: MELEE_PRAYERS[0], meleeStance: 'aggressive', rangedStance: 'accurate', ammo: 'standard',
        attackBonus: 82, strengthBonus: 82, magicDamage: 0, weaponSpeed: 4, spell: SPELLS[0], slayerHelm: false, salve: false,
    };

    it('computes hit chance from rolls', () => {
        expect(hitChance(100, 50)).toBeCloseTo(1 - 52 / 202);
        expect(hitChance(50, 100)).toBeCloseTo(50 / 202);
    });

    it('melee max hit and accuracy', () => {
        const r = calculateDps(base, monster);
        expect(r.effectiveLevels.strength).toBe(110);
        expect(r.maxHit).toBe(25);
        expect(r.attackRoll).toBe((99 + 8) * (82 + 64));
        expect(r.defenceRoll).toBe((50 + 9) * 64);
        expect(r.dps).toBeCloseTo((r.hitChance * 12.5) / 2.4);
    });

    it('ranged with Rigour and a ranging potion', () => {
        const r = calculateDps({ ...base, style: 'ranged', potion: RANGED_POTIONS[1], prayer: RANGED_PRAYERS[1], attackBonus: 100, strengthBonus: 100 }, monster);
        // 99 + 4 + 9 = 112 boosted; floor(112 × 1.23) + 3 + 8 = 148
        expect(r.effectiveLevels.strength).toBe(148);
        expect(r.maxHit).toBe(Math.floor(0.5 + (148 * 164) / 640));
    });

    it('rapid is one tick faster', () => {
        expect(calculateDps({ ...base, style: 'ranged', rangedStance: 'rapid', weaponSpeed: 5 }, monster).speedTicks).toBe(4);
    });

    it('powered staves scale with the boosted magic level', () => {
        const swamp = SPELLS.find(s => s.id === 'trident-swamp')!;
        const r = calculateDps({ ...base, style: 'magic', spell: swamp, potion: MAGIC_POTIONS[1], prayer: MAGIC_PRAYERS[1], attackBonus: 0, magicDamage: 10 }, monster);
        // 103 magic: floor(103 / 3) - 2 = 32, +10% -> 35
        expect(r.maxHit).toBe(35);
        expect(r.speedTicks).toBe(4);
    });

    it('salve beats slayer helm on undead, and neither stacks', () => {
        const undead = { ...monster, attributes: ['undead'] };
        const plain = calculateDps(base, undead).maxHit;
        const both = calculateDps({ ...base, slayerHelm: true, salve: true }, undead).maxHit;
        expect(both).toBe(Math.floor(plain * 1.2));
    });
});

describe('ledger', () => {
    const flip = (id: number, buy: number, sell: number, qty: number, daysAgo: number, now: number): CompletedFlip => ({
        id, name: `Item ${id}`, purchasePrice: buy, sellPrice: sell, quantity: qty,
        profit: flipProfit(buy, sell, qty), roi: ((sell - Math.floor(sell * 0.02) - buy) / buy) * 100, timestamp: now - daysAgo * 86400000,
    });
    const now = new Date(2026, 11, 8, 12).getTime();
    const history = [flip(1, 1000, 1100, 10, 0, now), flip(1, 1000, 990, 5, 1, now), flip(2, 5000, 5200, 2, 40, now)];

    it('profit includes 2% tax', () => {
        expect(flipProfit(1000, 1100, 10)).toBe((1100 - 22 - 1000) * 10);
    });

    it('summarises totals, items and a daily series', () => {
        const s = summarizeLedger(history, 30, now);
        expect(s.flips).toBe(3);
        expect(s.profit).toBe(history.reduce((a, f) => a + f.profit, 0));
        expect(s.winRate).toBeCloseTo(2 / 3);
        expect(s.items[0].id).toBe(1);
        expect(s.items[0].flips).toBe(2);
        expect(s.daily).toHaveLength(30);
        expect(s.daily[29].profit).toBe(history[0].profit);
        // the 40-day-old flip counts toward the running total but not toward any day shown
        expect(s.daily[29].cumulative).toBe(s.profit);
    });

    it('exports CSV with escaping', () => {
        const csv = ledgerToCsv([{ ...history[0], name: 'Rune "plate", body' }]);
        expect(csv.split('\n')).toHaveLength(2);
        expect(csv).toContain('"Rune ""plate"", body"');
    });
});

describe('movers', () => {
    it('compares the last hour with the 24h average and needs real volume', () => {
        const mapping = [
            { id: 1, name: 'Crashing', members: false, limit: 100 },
            { id: 2, name: 'Quiet', members: false, limit: 100 },
        ] as any;
        const day = {
            1: { avgHighPrice: 1010, avgLowPrice: 990, highPriceVolume: 2400, lowPriceVolume: 2400 },
            2: { avgHighPrice: 1010, avgLowPrice: 990, highPriceVolume: 2400, lowPriceVolume: 2400 },
        };
        const hour = {
            1: { avgHighPrice: 808, avgLowPrice: 792, highPriceVolume: 300, lowPriceVolume: 300 },
            2: { avgHighPrice: 2000, avgLowPrice: 2000, highPriceVolume: 1, lowPriceVolume: 1 },
        };
        const m = computeMovers(mapping, {}, day, hour, { membership: MembershipStatus.P2P, minPrice: 100, minHourlyTrades: 20 });
        expect(m).toHaveLength(1);
        expect(m[0].change).toBeCloseTo(-0.2);
        expect(m[0].volumeRatio).toBeCloseTo(600 / 200);
    });
});

describe('goals', () => {
    const quests: QuestInfo[] = [
        { name: 'A', difficulty: 'Novice', length: '', questPoints: 1, questPointsRequired: 0, quests: [], skills: [{ skill: 'cooking', level: 10, boostable: true }] },
        { name: 'B', difficulty: 'Master', length: '', questPoints: 2, questPointsRequired: 0, quests: ['A'], skills: [{ skill: 'cooking', level: 40, boostable: true }, { skill: 'mining', level: 30, boostable: true }] },
    ];
    const stats = { cooking: { level: 20, xp: 4470 }, mining: { level: 50, xp: 101333 } } as unknown as PlayerStats;

    it('merges quest chains and skill goals, keeping the highest level', () => {
        const plan = buildPlan([{ kind: 'quest', name: 'B' }, { kind: 'skill', skill: 'cooking', level: 30 }], quests, stats, new Set(), { cooking: 100000 });
        expect(plan.quests).toEqual(['A', 'B']);
        expect(plan.skills).toHaveLength(1);
        expect(plan.skills[0]).toMatchObject({ skill: 'cooking', target: 40, currentLevel: 20 });
        expect(plan.skills[0].xpNeeded).toBe(37224 - 4470);
        expect(plan.totalHours).toBeCloseTo((37224 - 4470) / 100000);
    });

    it('skips completed quests', () => {
        const plan = buildPlan([{ kind: 'quest', name: 'B' }], quests, stats, new Set(['A', 'B']));
        expect(plan.complete).toBe(true);
    });
});

describe('investments', () => {
    const history = {
        current: 900, low12m: 800, high12m: 1400, avg12m: 1100, avg90d: 1150, yearTrend: -0.05, position: 0.2,
        change30d: -0.05, change90d: -0.1, seasonalNext30d: 0.1, monthly: [], weekly: [], days: 365,
    };
    const candidate = { id: 1, name: 'X', members: true, limit: 100, price: 900, marketLow: 890, marketHigh: 910, dailyVolume: 10000, dailyTurnover: 9e6 };

    it('scores an item below its average', () => {
        const idea = scoreInvestment(candidate, history, 1_000_000)!;
        expect(idea.upsideToAverage).toBeCloseTo(1100 / 900 - 1);
        expect(idea.units).toBe(600); // a day of buy limits caps the 1,111 the budget allows
        expect(idea.profitAtAverage).toBe(600 * (1100 - 22 - 900));
        expect(idea.signal).toBeCloseTo(0.5 * (1100 / 900 - 1) + 0.5 * 0.1 - 0.02);
    });

    it('targets the lower of the 12-month and 90-day averages', () => {
        const idea = scoreInvestment(candidate, { ...history, avg90d: 1000 }, 1e6)!;
        expect(idea.target).toBe(1000);
        expect(scoreInvestment({ ...candidate, price: 1050 }, { ...history, avg90d: 1000 }, 1e6)).toBeNull();
    });

    it('flags a year-long decline', () => {
        expect(scoreInvestment(candidate, { ...history, yearTrend: -0.4 }, 1e6)!.warnings.join()).toMatch(/lasting decline/);
    });

    it('ignores items at or above their average and flags falling knives', () => {
        expect(scoreInvestment({ ...candidate, price: 1200 }, history, 1e6)).toBeNull();
        expect(scoreInvestment(candidate, { ...history, change30d: -0.3 }, 1e6)!.warnings[0]).toMatch(/Falling fast/);
    });
});

import { axisFormatter } from '../utils/format';
describe('axisFormatter', () => {
    it('adds precision when values barely change', () => {
        const f = axisFormatter([4_612_000_000, 4_613_500_000]);
        expect(f(4_612_000_000)).not.toBe(f(4_613_000_000));
    });
    it('stays compact for wide ranges', () => {
        expect(axisFormatter([0, 5_000_000])(2_500_000)).toBe('2.5M');
    });
});
