import { describe, expect, it } from 'vitest';
import { calculateMaxHit } from './combat';
import { calculateSetStats } from './bis';
import { AttackType, CombatStyle, EquipableItem, EquipmentStats } from '../types';

const NO_STATS: EquipmentStats = {
    attack_stab: 0, attack_slash: 0, attack_crush: 0, attack_magic: 0, attack_ranged: 0,
    defence_stab: 0, defence_slash: 0, defence_crush: 0, defence_magic: 0, defence_ranged: 0,
    melee_strength: 0, ranged_strength: 0, magic_damage: 0, prayer: 0,
};
const stats = (over: Partial<EquipmentStats>) => ({ ...NO_STATS, ...over });
const item = (id: number, slot: string, over: Partial<EquipmentStats>, price: number): EquipableItem => ({
    id, name: `Item ${id}`, slot, stats: stats(over), wiki_price: price, members: true, tradeable: true, equipable_by_player: true,
});

describe('calculateMaxHit', () => {
    it('matches the Wiki melee formula at 99 Strength, aggressive, unboosted', () => {
        expect(calculateMaxHit(stats({}), CombatStyle.MELEE, AttackType.SLASH)).toBe(11);
        expect(calculateMaxHit(stats({ melee_strength: 100 }), CombatStyle.MELEE, AttackType.SLASH)).toBe(28);
    });

    it('uses the player level when given', () => {
        const player = { strength: { level: 70 } };
        // (70 + 3 + 8) * (82 + 64) / 640 + 0.5 = 18.98
        expect(calculateMaxHit(stats({ melee_strength: 82 }), CombatStyle.MELEE, AttackType.SLASH, player)).toBe(18);
    });

    it('works out ranged the same way and magic from Fire Surge', () => {
        expect(calculateMaxHit(stats({ ranged_strength: 100 }), CombatStyle.RANGED, AttackType.RANGED)).toBe(28);
        expect(calculateMaxHit(stats({ magic_damage: 20 }), CombatStyle.MAGIC, AttackType.MAGIC)).toBe(28);
    });
});

describe('calculateSetStats', () => {
    it('adds up stats and cost across slots, skipping empty ones', () => {
        const result = calculateSetStats(
            { weapon: item(1, 'weapon', { attack_slash: 82, melee_strength: 82 }, 1_500_000), head: item(2, 'head', { melee_strength: 3, defence_slash: 20 }, 100_000), shield: null },
            CombatStyle.MELEE, AttackType.SLASH, undefined, 500,
        );
        expect(result.totalStats).toMatchObject({ attack_slash: 82, melee_strength: 85, defence_slash: 20 });
        expect(result.totalCost).toBe(1_600_000);
        expect(result.remainingBudget).toBe(500);
        expect(result.maxHit).toBe(calculateMaxHit(result.totalStats, CombatStyle.MELEE, AttackType.SLASH));
    });
});
