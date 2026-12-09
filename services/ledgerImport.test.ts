import { describe, expect, it } from 'vitest';
import { ledgerToCsv, parseCsv, parseLedgerCsv } from './ledger';
import { CompletedFlip } from '../types';

const ITEMS = [{ id: 4151, name: 'Abyssal whip' }, { id: 11802, name: 'Armadyl godsword' }];

describe('parseCsv', () => {
    it('handles quotes, escaped quotes, commas and CRLF', () => {
        const rows = parseCsv('\uFEFFa,b,c\r\n"x, y","say ""hi""",3\n\n"multi\nline",,\n');
        expect(rows).toEqual([['a', 'b', 'c'], ['x, y', 'say "hi"', '3'], ['multi\nline', '', '']]);
    });
});

describe('parseLedgerCsv', () => {
    it("reads this app's own export back unchanged", () => {
        const flips: CompletedFlip[] = [
            { id: 4151, name: 'Abyssal whip', purchasePrice: 1_500_000, sellPrice: 1_600_000, quantity: 2, profit: 136_000, roi: 4.53, timestamp: Date.UTC(2026, 0, 5) },
            { id: 11802, name: 'Armadyl godsword', purchasePrice: 10_000_000, sellPrice: 9_000_000, quantity: 1, profit: -1_180_000, roi: -11.8, timestamp: Date.UTC(2026, 0, 6) },
        ];
        const { flips: back, skipped } = parseLedgerCsv(ledgerToCsv(flips), ITEMS);
        expect(skipped).toEqual([]);
        expect(back.map(({ roi: _r, ...f }) => f)).toEqual(flips.map(({ roi: _r, ...f }) => f));
        expect(back[1].profit).toBeLessThan(0);
    });

    it('accepts other header names, item names only, k/m prices and epoch seconds', () => {
        const csv = 'Item Name,Qty,Avg Buy Price,Avg Sell Price,Sell Time\nabyssal whip,3,1.5m,1.6m,1767225600\n';
        const { flips } = parseLedgerCsv(csv, ITEMS);
        expect(flips).toHaveLength(1);
        expect(flips[0]).toMatchObject({ id: 4151, name: 'Abyssal whip', quantity: 3, purchasePrice: 1_500_000, sellPrice: 1_600_000, timestamp: 1767225600 * 1000 });
        // No profit column: worked out after 2% tax (32k per item)
        expect(flips[0].profit).toBe((1_600_000 - 32_000 - 1_500_000) * 3);
    });

    it('reports rows it cannot read', () => {
        const csv = 'Item,Quantity,Buy price,Sell price\nAbyssal whip,1,100,200\nNot an item,1,100,200\nAbyssal whip,0,100,200\n';
        const { flips, skipped } = parseLedgerCsv(csv, ITEMS);
        expect(flips).toHaveLength(1);
        expect(skipped).toEqual([{ row: 2, reason: 'unknown item "Not an item"' }, { row: 3, reason: 'missing quantity or price' }]);
    });

    it('explains a file with the wrong columns', () => {
        expect(() => parseLedgerCsv('foo,bar\n1,2\n', ITEMS)).toThrow(/Columns not recognised/);
        expect(() => parseLedgerCsv('Item,Quantity\n', ITEMS)).toThrow(/no rows/);
    });
});
