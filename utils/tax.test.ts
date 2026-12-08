import { describe, expect, it } from 'vitest';
import { breakEvenSellPrice, calculateGeTax } from './tax';

describe('calculateGeTax', () => {
    it('exempts items sold under 50 gp', () => {
        expect(calculateGeTax(49)).toBe(0);
        expect(calculateGeTax(50)).toBe(1);
    });

    it('takes 2% rounded down', () => {
        expect(calculateGeTax(1000)).toBe(20);
        expect(calculateGeTax(1049)).toBe(20);
    });

    it('caps at 5M', () => {
        expect(calculateGeTax(250_000_000)).toBe(5_000_000);
        expect(calculateGeTax(2_000_000_000)).toBe(5_000_000);
    });
});

describe('breakEvenSellPrice', () => {
    it.each([1, 49, 50, 99, 100, 1234, 98_765, 10_000_000, 249_000_000, 1_000_000_000])(
        'is the lowest price that recovers %i after tax',
        purchase => {
            const price = breakEvenSellPrice(purchase);
            expect(price - calculateGeTax(price)).toBeGreaterThanOrEqual(purchase);
            expect(price - 1 - calculateGeTax(price - 1)).toBeLessThan(purchase);
        }
    );
});
