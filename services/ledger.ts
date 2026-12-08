import { CompletedFlip } from '../types';
import { calculateGeTax } from '../utils/tax';

const DAY_MS = 86400000;

export interface ItemSummary {
    id: number;
    name: string;
    flips: number;
    quantity: number;
    profit: number;
    invested: number;
    roi: number;
}

export interface LedgerSummary {
    flips: number;
    profit: number;
    invested: number;
    taxPaid: number;
    winRate: number;
    avgRoi: number;
    best: CompletedFlip | null;
    worst: CompletedFlip | null;
    /** One entry per day for the last `days` days, oldest first */
    daily: Array<{ date: string; profit: number; flips: number; cumulative: number }>;
    items: ItemSummary[];
}

/** Profit of a flip after GE tax on each item sold. */
export const flipProfit = (purchasePrice: number, sellPrice: number, quantity: number) =>
    (sellPrice - calculateGeTax(sellPrice) - purchasePrice) * quantity;

const dayKey = (t: number) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const summarizeLedger = (history: CompletedFlip[], days = 30, now = Date.now()): LedgerSummary => {
    const profit = history.reduce((s, f) => s + f.profit, 0);
    const invested = history.reduce((s, f) => s + f.purchasePrice * f.quantity, 0);
    const taxPaid = history.reduce((s, f) => s + calculateGeTax(f.sellPrice) * f.quantity, 0);
    const wins = history.filter(f => f.profit > 0).length;

    const byItem = new Map<number, ItemSummary>();
    for (const f of history) {
        const s = byItem.get(f.id) ?? { id: f.id, name: f.name, flips: 0, quantity: 0, profit: 0, invested: 0, roi: 0 };
        s.flips++;
        s.quantity += f.quantity;
        s.profit += f.profit;
        s.invested += f.purchasePrice * f.quantity;
        byItem.set(f.id, s);
    }
    const items = [...byItem.values()]
        .map(s => ({ ...s, roi: s.invested ? (s.profit / s.invested) * 100 : 0 }))
        .sort((a, b) => b.profit - a.profit);

    // Daily series, including the profit made before the window so the cumulative line is right
    const start = new Date(now - (days - 1) * DAY_MS);
    start.setHours(0, 0, 0, 0);
    const perDay = new Map<string, { profit: number; flips: number }>();
    let before = 0;
    for (const f of history) {
        if (f.timestamp < start.getTime()) { before += f.profit; continue; }
        const k = dayKey(f.timestamp);
        const e = perDay.get(k) ?? { profit: 0, flips: 0 };
        e.profit += f.profit;
        e.flips++;
        perDay.set(k, e);
    }
    let cumulative = before;
    const daily = Array.from({ length: days }, (_, i) => {
        const k = dayKey(start.getTime() + i * DAY_MS + DAY_MS / 2);
        const e = perDay.get(k) ?? { profit: 0, flips: 0 };
        cumulative += e.profit;
        return { date: k, profit: e.profit, flips: e.flips, cumulative };
    });

    const sorted = [...history].sort((a, b) => b.profit - a.profit);
    return {
        flips: history.length,
        profit,
        invested,
        taxPaid,
        winRate: history.length ? wins / history.length : 0,
        avgRoi: history.length ? history.reduce((s, f) => s + f.roi, 0) / history.length : 0,
        best: sorted[0] ?? null,
        worst: sorted.length ? sorted[sorted.length - 1] : null,
        daily,
        items,
    };
};

const csvCell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const ledgerToCsv = (history: CompletedFlip[]) =>
    [
        ['Date', 'Item', 'Item ID', 'Quantity', 'Buy price', 'Sell price', 'GE tax per item', 'Profit', 'ROI %'].join(','),
        ...history.map(f =>
            [new Date(f.timestamp).toISOString(), f.name, f.id, f.quantity, f.purchasePrice, f.sellPrice, calculateGeTax(f.sellPrice), f.profit, f.roi.toFixed(2)]
                .map(csvCell).join(',')
        ),
    ].join('\n');
