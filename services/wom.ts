/**
 * Wise Old Man API (CORS-enabled, no key needed for light use).
 * https://docs.wiseoldman.net
 */
import { fetchTracked, friendlyMessage, HttpError } from './http';

const BASE = 'https://api.wiseoldman.net/v2/players/';

export type WomPeriod = 'day' | 'week' | 'month' | 'year';

export interface WomSkill { metric: string; experience: number; rank: number; level: number; ehp?: number }
export interface WomBoss { metric: string; kills: number; rank: number; ehb?: number }
export interface WomActivity { metric: string; score: number; rank: number }

export interface WomPlayer {
    username: string;
    displayName: string;
    type: string;
    build: string;
    combatLevel: number;
    exp: number;
    ehp: number;
    ehb: number;
    updatedAt: string;
    latestSnapshot: {
        createdAt: string;
        data: {
            skills: Record<string, WomSkill>;
            bosses: Record<string, WomBoss>;
            activities: Record<string, WomActivity>;
        };
    } | null;
}

type Delta = { gained: number; start: number; end: number };
export interface WomGains {
    startsAt: string | null;
    endsAt: string | null;
    data: {
        skills: Record<string, { metric: string; experience: Delta; level: Delta; rank: Delta; ehp?: Delta }>;
        bosses: Record<string, { metric: string; kills: Delta; rank: Delta; ehb?: Delta }>;
        activities: Record<string, { metric: string; score: Delta; rank: Delta }>;
    };
}

export interface WomTimelinePoint { value: number; rank: number; date: string }

export const PLAYER_NOT_FOUND = 'Player not found on the OSRS hiscores.';

const readError = async (res: Response) => {
    const body = await res.json().catch(() => ({}));
    return { code: body?.code as string | undefined, message: body?.message as string | undefined };
};

const getJson = async <T>(url: string): Promise<T> => {
    const res = await fetchTracked(url);
    if (res.status === 404) throw new Error(PLAYER_NOT_FOUND);
    if (res.status === 429 || res.status >= 500) throw new HttpError(friendlyMessage('wom', res.status), res.status, 'wom');
    if (!res.ok) {
        const { message } = await readError(res);
        throw new Error(message || friendlyMessage('wom', res.status));
    }
    return res.json();
};

/**
 * Ask Wise Old Man to refresh the player from the hiscores, then return their details.
 * If the refresh is refused (e.g. updated a minute ago) the last snapshot is returned.
 */
const PLAYER_TTL = 2 * 60 * 1000;
const playerCache = new Map<string, { at: number; promise: Promise<WomPlayer> }>();

/**
 * Cached for a couple of minutes per player, so moving between the player pages doesn't
 * ask Wise Old Man to refresh the same player again (it rate-limits repeated updates).
 */
export const fetchWomPlayer = (username: string): Promise<WomPlayer> => {
    const key = username.trim().toLowerCase();
    const hit = playerCache.get(key);
    if (hit && Date.now() - hit.at < PLAYER_TTL) return hit.promise;
    const promise = refreshWomPlayer(username);
    playerCache.set(key, { at: Date.now(), promise });
    promise.catch(() => playerCache.delete(key));
    return promise;
};

const refreshWomPlayer = async (username: string): Promise<WomPlayer> => {
    const url = BASE + encodeURIComponent(username.trim());
    const update = await fetchTracked(url, { method: 'POST' });
    if (update.ok) return update.json();
    const { code } = await readError(update);
    if (code === 'HISCORES_USERNAME_NOT_FOUND' || code === 'INVALID_USERNAME') throw new Error(PLAYER_NOT_FOUND);
    return getJson<WomPlayer>(url);
};

export const fetchWomGains = (username: string, period: WomPeriod) =>
    getJson<WomGains>(`${BASE}${encodeURIComponent(username.trim())}/gained?period=${period}`);

export const fetchWomTimeline = (username: string, metric: string, period: WomPeriod) =>
    getJson<WomTimelinePoint[]>(`${BASE}${encodeURIComponent(username.trim())}/snapshots/timeline?metric=${metric}&period=${period}`);

/** "chambers_of_xeric_challenge_mode" -> "Chambers of Xeric Challenge Mode", with a few in-game spellings. */
const NAME_OVERRIDES: Record<string, string> = {
    tztok_jad: 'TzTok-Jad', tzkal_zuk: 'TzKal-Zuk', kreearra: "Kree'arra", kril_tsutsaroth: "K'ril Tsutsaroth",
    vetion: "Vet'ion", calvarion: "Calvar'ion", theatre_of_blood_hard_mode: 'Theatre of Blood (Hard)',
    chambers_of_xeric_challenge_mode: 'Chambers of Xeric (CM)', tombs_of_amascut_expert: 'Tombs of Amascut (Expert)',
    dagannoth_prime: 'Dagannoth Prime', dagannoth_rex: 'Dagannoth Rex', dagannoth_supreme: 'Dagannoth Supreme',
    the_corrupted_gauntlet: 'Corrupted Gauntlet', the_gauntlet: 'The Gauntlet', runecrafting: 'Runecraft',
    clue_scrolls_all: 'All clues', lunar_chests: 'Lunar Chests', sol_heredit: 'Sol Heredit', dks: 'Dagannoth Kings',
};
const SMALL_WORDS = new Set(['of', 'the', 'and']);

export const metricName = (metric: string) =>
    NAME_OVERRIDES[metric] ??
    metric.split('_').map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
