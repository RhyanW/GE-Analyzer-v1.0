import { PlayerStats, PriceHistoryPoint } from '../types';
import { fetchJson, fetchTextViaProxy } from './http';

/**
 * Service to interact with OSRS HiScores and calculate XP.
 * Stats come from Wise Old Man (CORS-enabled), falling back to the Jagex hiscores via a proxy.
 */

export type { PlayerStats };

// Cumulative XP required for each level (1-99+)
export const XP_TABLE = [
  0, 0, 83, 174, 276, 388, 512, 650, 801, 969, 1154, 1358, 1584, 1833, 2107, 2411, 2746, 3115, 3523,
  3973, 4470, 5018, 5624, 6291, 7028, 7842, 8740, 9730, 10824, 12031, 13363, 14833, 16456, 18247,
  20224, 22406, 24815, 27473, 30408, 33648, 37224, 41171, 45529, 50339, 55649, 61512, 67983, 75127,
  83014, 91721, 101333, 111945, 123660, 136594, 150872, 166636, 184040, 203254, 224466, 247886,
  273742, 302288, 333804, 368599, 407015, 449428, 496254, 547953, 605032, 668051, 737627, 814445,
  899257, 992895, 1096278, 1210421, 1336443, 1475581, 1629200, 1798808, 1986068, 2192818, 2421087,
  2673114, 2951373, 3258594, 3597792, 3972294, 4385776, 4842295, 5346332, 5902831, 6517253, 7195629,
  7944614, 8771558, 9684577, 10692629, 11805606, 13034431
];

// Conservative XP/Hr rates for "Time to 99" estimation
export const XP_RATES: Record<string, number> = {
  attack: 70000, defence: 70000, strength: 80000, hitpoints: 50000,
  ranged: 150000, prayer: 200000, magic: 150000, cooking: 250000,
  woodcutting: 60000, fletching: 200000, fishing: 50000, firemaking: 250000,
  crafting: 150000, smithing: 100000, mining: 50000, herblore: 200000,
  agility: 40000, thieving: 100000, slayer: 30000, farming: 100000, // Effective rate
  runecraft: 40000, hunter: 80000, construction: 250000, sailing: 50000
};

export const getXpForLevel = (level: number): number => {
  if (level >= 100) return 14391160;
  return XP_TABLE[level];
};

export const getNextLevelXp = (currentLevel: number): number => {
  if (currentLevel >= 99) return 0;
  return XP_TABLE[currentLevel + 1];
};

export const calculateCombatLevel = (stats: any): number => {
  const defence = stats.defence?.level || 1;
  const hitpoints = stats.hitpoints?.level || 10;
  const prayer = stats.prayer?.level || 1;
  const attack = stats.attack?.level || 1;
  const strength = stats.strength?.level || 1;
  const magic = stats.magic?.level || 1;
  const ranged = stats.ranged?.level || 1;

  const baseLevel = 0.25 * (defence + hitpoints + Math.floor(prayer / 2));
  const meleeLevel = 0.325 * (attack + strength);
  const rangeLevel = 0.325 * (Math.floor(1.5 * ranged));
  const magicLevel = 0.325 * (Math.floor(1.5 * magic));

  const finalCombat = Math.floor(baseLevel + Math.max(meleeLevel, rangeLevel, magicLevel));
  return finalCombat;
};

type SkillEntry = { rank: number; level: number; xp: number };

const SKILLS = [
  'overall', 'attack', 'defence', 'strength', 'hitpoints',
  'ranged', 'prayer', 'magic', 'cooking', 'woodcutting',
  'fletching', 'fishing', 'firemaking', 'crafting', 'smithing',
  'mining', 'herblore', 'agility', 'thieving', 'slayer',
  'farming', 'runecraft', 'hunter', 'construction', 'sailing'
];

const withCombat = (stats: Record<string, SkillEntry>): PlayerStats => {
  if (stats.hitpoints) {
    (stats as any).combat = { rank: -1, level: calculateCombatLevel(stats), xp: 0 };
  }
  return stats as unknown as PlayerStats;
};

const toEntry = (rank: number, level: number, xp: number): SkillEntry => ({
  rank,
  level: level === -1 ? 1 : level, // Handle unranked
  xp: xp === -1 ? 0 : xp
});

/** Parses the Jagex hiscores JSON (index_lite.json), whose skills are named rather than positional. */
export const parseJagexHiscores = (json: { skills?: Array<{ name: string; rank: number; level: number; xp: number }> }): PlayerStats => {
  if (!json?.skills?.length) throw new Error("Invalid response format from OSRS API");
  const stats: Record<string, SkillEntry> = {};
  for (const skill of json.skills) {
    const key = skill.name.toLowerCase();
    if (SKILLS.includes(key)) stats[key] = toEntry(skill.rank, skill.level, skill.xp);
  }
  return withCombat(stats);
};

/** Parses a Wise Old Man player response. WOM names Runecraft "runecrafting". */
export const parseWiseOldMan = (json: any): PlayerStats => {
  const skills = json?.latestSnapshot?.data?.skills;
  if (!skills) throw new Error("No stats recorded for this player");
  const stats: Record<string, SkillEntry> = {};
  for (const key of SKILLS) {
    const entry = skills[key === 'runecraft' ? 'runecrafting' : key];
    if (entry) stats[key] = toEntry(entry.rank, entry.level, entry.experience);
  }
  return withCombat(stats);
};

const USER_NOT_FOUND = "Player not found on the OSRS hiscores.";
const WOM_BASE = 'https://api.wiseoldman.net/v2/players/';

/**
 * Wise Old Man supports CORS, so it is tried first. POST asks it to refresh from the
 * hiscores; if that is refused (e.g. updated in the last minute), GET returns the latest snapshot.
 */
const fetchFromWiseOldMan = async (username: string): Promise<PlayerStats> => {
  const url = WOM_BASE + encodeURIComponent(username);
  const update = await fetch(url, { method: 'POST' });
  if (update.ok) return parseWiseOldMan(await update.json());

  const body = await update.json().catch(() => ({}));
  if (body?.code === 'HISCORES_USERNAME_NOT_FOUND' || body?.code === 'INVALID_USERNAME') {
    throw new Error(USER_NOT_FOUND);
  }

  const latest = await fetch(url);
  if (latest.ok) return parseWiseOldMan(await latest.json());
  throw new Error(`Wise Old Man returned ${latest.status}`);
};

const fetchFromJagex = async (username: string): Promise<PlayerStats> => {
  const url = `https://secure.runescape.com/m=hiscore_oldschool/index_lite.json?player=${encodeURIComponent(username)}`;
  const text = await fetchTextViaProxy(url);
  if (text.includes("404 - Page not found")) throw new Error(USER_NOT_FOUND);
  return parseJagexHiscores(JSON.parse(text));
};

export const getPlayerStats = async (username: string): Promise<PlayerStats> => {
  const name = username.trim();
  try {
    return await fetchFromWiseOldMan(name);
  } catch (err: any) {
    if (err?.message === USER_NOT_FOUND) throw err;
    console.warn("Wise Old Man lookup failed, trying hiscores via proxy:", err);
  }

  try {
    return await fetchFromJagex(name);
  } catch (err: any) {
    if (err?.message === USER_NOT_FOUND) throw err;
    console.error("Hiscores lookup failed:", err);
  }

  throw new Error("Could not fetch OSRS stats. The Highscores API might be down or the username is incorrect.");
};

export const getItemPriceHistory = async (itemId: number, timestep: '5m' | '1h' | '6h' | '24h' = '6h'): Promise<PriceHistoryPoint[]> => {
  const url = `https://prices.runescape.wiki/api/v1/osrs/timeseries?timestep=${timestep}&id=${itemId}`;

  try {
    const json = await fetchJson(url);
    if (!json.data) return [];

    return json.data.map((entry: any) => ({
      timestamp: entry.timestamp,
      avgHighPrice: entry.avgHighPrice,
      avgLowPrice: entry.avgLowPrice,
      volume: (entry.highPriceVolume || 0) + (entry.lowPriceVolume || 0),
      highPriceVolume: entry.highPriceVolume || 0,
      lowPriceVolume: entry.lowPriceVolume || 0
    }));
  } catch (e) {
    console.error("Failed to fetch price history", e);
    return [];
  }
};
