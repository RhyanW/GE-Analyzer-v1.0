import { describe, expect, it } from 'vitest';
import { dpsToParams, paramsToDps } from './dpsLink';

const DEFAULTS = { style: 'slash', levels: { attack: 99, strength: 99 }, slayerHelm: false, weaponSpeed: 4 };

describe('DPS share links', () => {
    it('round-trips a setup, monster and version', () => {
        const setup = { style: 'crush', levels: { attack: 75, strength: 80 }, slayerHelm: true, weaponSpeed: 5 };
        const back = paramsToDps(new URLSearchParams(dpsToParams(setup, 'Vorkath', 2).toString()), DEFAULTS);
        expect(back).toEqual({ setup, monster: 'Vorkath', version: 2 });
    });

    it('keeps only known fields of the right type', () => {
        const params = dpsToParams({ style: 7, levels: { attack: 'x', strength: 60 }, extra: 'nope', weaponSpeed: null }, null, 0);
        expect(paramsToDps(params, DEFAULTS)).toEqual({
            setup: { style: 'slash', levels: { attack: 99, strength: 60 }, slayerHelm: false, weaponSpeed: 4 },
            monster: null,
            version: 0,
        });
    });

    it('ignores URLs without a setup or with a broken one', () => {
        expect(paramsToDps(new URLSearchParams(''), DEFAULTS)).toBeNull();
        expect(paramsToDps(new URLSearchParams('setup=%%%'), DEFAULTS)).toBeNull();
    });
});
