import { CompletedFlip } from '../types';
import { calculateGeTax } from '../utils/tax';
import { parseGP } from '../utils/format';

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

// ---- CSV import ----

/** Splits CSV text into rows of cells, following RFC 4180 quoting. */
export const parseCsv = (text: string): string[][] => {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    const src = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (quoted) {
            if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
            else if (c === '"') quoted = false;
            else cell += c;
        } else if (c === '"') quoted = true;
        else if (c === ',') { row.push(cell); cell = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && src[i + 1] === '\n') i++;
            row.push(cell); cell = '';
            if (row.some(v => v.trim())) rows.push(row);
            row = [];
        } else cell += c;
    }
    row.push(cell);
    if (row.some(v => v.trim())) rows.push(row);
    return rows;
};

type Column = 'date' | 'name' | 'id' | 'quantity' | 'buy' | 'sell' | 'profit';

/** Header names each column may have, compared lower case with spaces and punctuation removed. */
const COLUMN_ALIASES: Record<Column, string[]> = {
    date: ['date', 'time', 'timestamp', 'datetime', 'selltime', 'soldtime', 'closedtime', 'completed', 'completedat'],
    name: ['item', 'itemname', 'name'],
    id: ['itemid', 'id'],
    quantity: ['quantity', 'qty', 'amount', 'count', 'quantityflipped'],
    buy: ['buyprice', 'buy', 'bought', 'boughtat', 'purchaseprice', 'avgbuyprice', 'averagebuyprice', 'buyeach'],
    sell: ['sellprice', 'sell', 'soldat', 'salesprice', 'avgsellprice', 'averagesellprice', 'selleach'],
    profit: ['profit', 'totalprofit', 'netprofit'],
};

const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

const findColumns = (header: string[]): Partial<Record<Column, number>> => {
    const names = header.map(normalizeHeader);
    const cols: Partial<Record<Column, number>> = {};
    (Object.keys(COLUMN_ALIASES) as Column[]).forEach(col => {
        for (const alias of COLUMN_ALIASES[col]) {
            const idx = names.indexOf(alias);
            if (idx !== -1 && !Object.values(cols).includes(idx)) { cols[col] = idx; break; }
        }
    });
    return cols;
};

const signedGp = (v: string) => (v.trim().startsWith('-') ? -1 : 1) * parseGP(v);

/** Epoch seconds, epoch milliseconds or any date string the browser can read. */
const parseDate = (v: string): number | null => {
    const t = v.trim();
    if (!t) return null;
    if (/^\d+(\.\d+)?$/.test(t)) {
        const n = Number(t);
        if (n > 1e11) return Math.floor(n);
        if (n > 1e9) return Math.floor(n * 1000);
        return null;
    }
    const ms = Date.parse(t);
    return Number.isNaN(ms) ? null : ms;
};

export interface LedgerImport {
    flips: CompletedFlip[];
    /** Row numbers (1 = first data row) that could not be read, with the reason */
    skipped: Array<{ row: number; reason: string }>;
}

/**
 * Reads flips from a CSV file: this app's own export, or any sheet with item, quantity,
 * buy price and sell price columns. Items may be given by id or by exact name. When there is
 * a profit column it is kept as is; otherwise profit is worked out after today's GE tax.
 */
export const parseLedgerCsv = (text: string, items: Array<{ id: number; name: string }>, now = Date.now()): LedgerImport => {
    const rows = parseCsv(text);
    if (rows.length < 2) throw new Error('The file has no rows to import.');
    const cols = findColumns(rows[0]);
    if (cols.quantity === undefined || cols.buy === undefined || cols.sell === undefined || (cols.id === undefined && cols.name === undefined)) {
        throw new Error('Columns not recognised. The file needs an item (name or id), quantity, buy price and sell price column.');
    }

    const byName = new Map(items.map(i => [i.name.toLowerCase(), i]));
    const byId = new Map(items.map(i => [i.id, i]));
    const flips: CompletedFlip[] = [];
    const skipped: LedgerImport['skipped'] = [];
    const cell = (r: string[], c: Column) => (cols[c] === undefined ? '' : (r[cols[c]!] ?? '').trim());

    rows.slice(1).forEach((r, i) => {
        const rowNo = i + 1;
        const idText = cell(r, 'id');
        const nameText = cell(r, 'name');
        const item = (idText && byId.get(Number(idText))) || (nameText && byName.get(nameText.toLowerCase())) || null;
        const id = item?.id ?? (idText && Number.isInteger(Number(idText)) ? Number(idText) : null);
        const name = item?.name ?? nameText;
        if (!id || !name) return skipped.push({ row: rowNo, reason: `unknown item "${nameText || idText}"` });

        const quantity = parseGP(cell(r, 'quantity'));
        const purchasePrice = parseGP(cell(r, 'buy'));
        const sellPrice = parseGP(cell(r, 'sell'));
        if (quantity <= 0 || purchasePrice <= 0 || sellPrice <= 0) return skipped.push({ row: rowNo, reason: 'missing quantity or price' });

        const profitText = cell(r, 'profit');
        const profit = profitText ? signedGp(profitText) : flipProfit(purchasePrice, sellPrice, quantity);
        const timestamp = parseDate(cell(r, 'date')) ?? now - rowNo; // keep file order when undated
        flips.push({
            id, name, quantity, purchasePrice, sellPrice, profit, timestamp,
            roi: (profit / (purchasePrice * quantity)) * 100,
        });
    });

    return { flips, skipped };
};
