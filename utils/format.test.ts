import { describe, expect, it } from 'vitest';
import { parseGP } from './format';

describe('parseGP', () => {
    it.each([
        ['10m', 10_000_000],
        ['1.5b', 1_500_000_000],
        ['100K', 100_000],
        ['1,234,567', 1_234_567],
        ['250', 250],
        ['', 0],
        ['abc', 0],
    ])('parses %s', (input, expected) => {
        expect(parseGP(input)).toBe(expected);
    });
});
