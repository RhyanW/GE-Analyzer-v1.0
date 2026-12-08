import { WikiItemMapping, WikiLatestResponse } from '../types';
import { bucketQuery, bucketString } from './wiki';
import { fetchItemMapping, fetchLatestPrices } from './market';

/** Popular bosses with a rough kills-per-hour starting point (editable in the UI). */
export const BOSSES: Array<{ name: string; killsPerHour: number }> = [
    { name: 'Vorkath', killsPerHour: 30 },
    { name: 'Zulrah', killsPerHour: 30 },
    { name: 'Alchemical Hydra', killsPerHour: 28 },
    { name: 'Cerberus', killsPerHour: 45 },
    { name: 'General Graardor', killsPerHour: 25 },
    { name: 'Commander Zilyana', killsPerHour: 25 },
    { name: "Kree'arra", killsPerHour: 25 },
    { name: "K'ril Tsutsaroth", killsPerHour: 25 },
    { name: 'Nex', killsPerHour: 6 },
    { name: 'Corporeal Beast', killsPerHour: 5 },
    { name: 'Duke Sucellus', killsPerHour: 20 },
    { name: 'The Leviathan', killsPerHour: 20 },
    { name: 'Vardorvis', killsPerHour: 25 },
    { name: 'The Whisperer', killsPerHour: 15 },
    { name: 'Phantom Muspah', killsPerHour: 25 },
    { name: 'Araxxor', killsPerHour: 25 },
    { name: 'Grotesque Guardians', killsPerHour: 25 },
    { name: 'Abyssal Sire', killsPerHour: 25 },
    { name: 'Kraken', killsPerHour: 80 },
    { name: 'Thermonuclear smoke devil', killsPerHour: 70 },
    { name: 'Dagannoth Rex', killsPerHour: 30 },
    { name: 'Dagannoth Prime', killsPerHour: 30 },
    { name: 'Dagannoth Supreme', killsPerHour: 30 },
    { name: 'Kalphite Queen', killsPerHour: 15 },
    { name: 'King Black Dragon', killsPerHour: 50 },
    { name: 'Giant Mole', killsPerHour: 45 },
    { name: 'Sarachnis', killsPerHour: 50 },
    { name: 'Scurrius', killsPerHour: 40 },
    { name: 'Amoxliatl', killsPerHour: 40 },
    { name: 'The Hueycoatl', killsPerHour: 20 },
    { name: 'Callisto', killsPerHour: 30 },
    { name: 'Venenatis', killsPerHour: 30 },
    { name: "Vet'ion", killsPerHour: 30 },
    { name: 'Artio', killsPerHour: 45 },
    { name: 'Spindel', killsPerHour: 45 },
    { name: "Calvar'ion", killsPerHour: 45 },
    { name: 'Scorpia', killsPerHour: 40 },
    { name: 'Chaos Elemental', killsPerHour: 40 },
];

export interface DropLine {
    item: string;
    /** Chance per kill (already multiplied by rolls) */
    chance: number;
    rarityText: string;
    quantityLow: number;
    quantityHigh: number;
    noted: boolean;
    droppedFrom: string;
    rareDropTable: boolean;
}

export interface ValuedDrop extends DropLine {
    itemId: number | null;
    unitPrice: number;
    /** Expected gp per kill from this line */
    expected: number;
}

/** "Always" -> 1, "1/128" -> 1/128, "25/2,730" -> 25/2730, "2 × 1/40" -> 2/40. Unknown -> null. */
export const parseRarity = (text: string | undefined): number | null => {
    if (!text) return null;
    const t = text.replace(/,/g, '').trim();
    if (/^always$/i.test(t)) return 1;
    const m = t.match(/^(?:(\d+(?:\.\d+)?)\s*[×x]\s*)?(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const times = m[1] ? Number(m[1]) : 1;
    const p = (Number(m[2]) / Number(m[3])) * times;
    return Number.isFinite(p) && p > 0 ? p : null;
};

export const parseDropRow = (row: { item_name?: string; drop_json?: string; rare_drop_table?: boolean }): DropLine | null => {
    let j: any;
    try { j = JSON.parse(row.drop_json ?? ''); } catch { return null; }
    const chance = parseRarity(j.Rarity);
    if (chance === null) return null;
    const rolls = Number(j.Rolls) > 0 ? Number(j.Rolls) : 1;
    const low = Number(j['Quantity Low']);
    const high = Number(j['Quantity High']);
    return {
        item: j['Dropped item'] || row.item_name || '',
        chance: chance * rolls,
        rarityText: j.Rarity,
        quantityLow: Number.isFinite(low) ? low : 1,
        quantityHigh: Number.isFinite(high) && high > 0 ? high : Number.isFinite(low) ? low : 1,
        noted: /noted/i.test(j['Drop Quantity'] ?? ''),
        droppedFrom: j['Dropped from'] || '',
        rareDropTable: !!row.rare_drop_table,
    };
};

export const fetchDrops = async (monster: string): Promise<{ drops: DropLine[]; unparsed: number }> => {
    const rows = await bucketQuery<{ item_name?: string; drop_json?: string; rare_drop_table?: boolean }>(
        `bucket('dropsline').select('item_name','drop_json','rare_drop_table').where('page_name',${bucketString(monster)}).limit(2000).run()`
    );
    const drops = rows.map(parseDropRow);
    return { drops: drops.filter((d): d is DropLine => d !== null), unparsed: drops.filter(d => d === null).length };
};

export const valueDrops = (
    drops: DropLine[],
    mapping: WikiItemMapping[],
    latest: WikiLatestResponse['data']
): ValuedDrop[] => {
    const byName = new Map(mapping.map(m => [m.name.toLowerCase(), m.id]));
    return drops.map(d => {
        const name = d.item.toLowerCase();
        let itemId: number | null = byName.get(name) ?? null;
        let unitPrice = 0;
        if (name === 'coins') {
            itemId = 995;
            unitPrice = 1;
        } else if (itemId !== null) {
            const p = latest[itemId];
            const sides = [p?.high, p?.low].filter((v): v is number => typeof v === 'number' && v > 0);
            unitPrice = sides.length ? sides.reduce((a, b) => a + b, 0) / sides.length : 0;
        }
        const avgQty = (d.quantityLow + d.quantityHigh) / 2;
        return { ...d, itemId, unitPrice, expected: d.chance * avgQty * unitPrice };
    });
};

/** The monster versions that have drops, e.g. "Abyssal demon#Standard". */
export const dropVersions = (drops: DropLine[]) => [...new Set(drops.map(d => d.droppedFrom).filter(Boolean))];

export const loadLoot = async (monster: string) => {
    const [{ drops, unparsed }, mapping, latest] = await Promise.all([fetchDrops(monster), fetchItemMapping(), fetchLatestPrices()]);
    return { drops: valueDrops(drops, mapping, latest.data), unparsed };
};
