import { fetchJson } from './http';

/**
 * OSRS Wiki structured data ("Bucket" tables). The MediaWiki API allows anonymous
 * cross-origin requests when `origin=*` is set.
 */
const BUCKET_API = 'https://oldschool.runescape.wiki/api.php?action=bucket&format=json&origin=*&query=';

const memory = new Map<string, { at: number; rows: unknown[] }>();
const TTL_MS = 6 * 60 * 60 * 1000;

/** Quote a value for a bucket query. Bucket uses Lua string syntax, which accepts JSON's escaping. */
export const bucketString = (value: string) => JSON.stringify(value);

/** Run a bucket query such as `bucket('quest').select('page_name').run()`. Results are cached for a few hours. */
export const bucketQuery = async <T>(query: string): Promise<T[]> => {
    const hit = memory.get(query);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.rows as T[];
    const res = await fetchJson<{ bucket?: T[]; error?: string }>(BUCKET_API + encodeURIComponent(query));
    if (res.error) throw new Error(`Wiki query failed: ${res.error}`);
    const rows = res.bucket ?? [];
    memory.set(query, { at: Date.now(), rows });
    return rows;
};

/** Page-title suggestions from the Wiki's search box. */
export const searchWikiTitles = async (query: string, limit = 8): Promise<string[]> => {
    if (!query.trim()) return [];
    const url = `https://oldschool.runescape.wiki/api.php?action=opensearch&format=json&origin=*&namespace=0&limit=${limit}&search=${encodeURIComponent(query)}`;
    const res = await fetchJson<[string, string[]]>(url);
    return Array.isArray(res?.[1]) ? res[1] : [];
};

export const wikiUrl = (page: string) => `https://oldschool.runescape.wiki/w/${encodeURIComponent(page.replace(/ /g, '_'))}`;
