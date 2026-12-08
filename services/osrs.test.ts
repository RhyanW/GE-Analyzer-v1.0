import { describe, expect, it } from 'vitest';
import { calculateCombatLevel, parseJagexHiscores, parseWiseOldMan } from './osrs';

describe('calculateCombatLevel', () => {
    it('is 126 for maxed combat stats', () => {
        const maxed = Object.fromEntries(
            ['attack', 'strength', 'defence', 'hitpoints', 'prayer', 'ranged', 'magic'].map(s => [s, { level: 99 }])
        );
        expect(calculateCombatLevel(maxed)).toBe(126);
    });

    it('is 3 for a new account', () => {
        expect(calculateCombatLevel({ hitpoints: { level: 10 } })).toBe(3);
    });
});

describe('parseJagexHiscores', () => {
    it('maps skills by name and treats unranked as level 1', () => {
        const stats: any = parseJagexHiscores({
            skills: [
                { name: 'Overall', rank: 1, level: 2277, xp: 4_600_000_000 },
                { name: 'Hitpoints', rank: 5, level: 99, xp: 200_000_000 },
                { name: 'Runecraft', rank: 9, level: 90, xp: 5_346_332 },
                { name: 'Sailing', rank: -1, level: -1, xp: -1 },
            ],
        });
        expect(stats.runecraft.level).toBe(90);
        expect(stats.sailing).toEqual({ rank: -1, level: 1, xp: 0 });
        expect(stats.combat.level).toBeGreaterThan(0);
    });

    it('rejects a response without skills', () => {
        expect(() => parseJagexHiscores({})).toThrow();
    });
});

describe('parseWiseOldMan', () => {
    it('renames runecrafting to runecraft', () => {
        const stats: any = parseWiseOldMan({
            latestSnapshot: {
                data: {
                    skills: {
                        magic: { rank: 3, level: 99, experience: 13_034_431 },
                        runecrafting: { rank: 4, level: 77, experience: 1_475_581 },
                    },
                },
            },
        });
        expect(stats.magic).toEqual({ rank: 3, level: 99, xp: 13_034_431 });
        expect(stats.runecraft.level).toBe(77);
    });

    it('rejects a player with no snapshot', () => {
        expect(() => parseWiseOldMan({ latestSnapshot: null })).toThrow();
    });
});
