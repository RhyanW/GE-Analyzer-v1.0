import { bucketQuery } from './wiki';
import { QUESTS as LOCAL_QUESTS } from './questData';
import { PlayerStats } from '../types';
import { KEYS, readJson, writeJson } from './storage';

export interface SkillRequirement { skill: string; level: number; boostable: boolean }

export type QuestKind = 'quest' | 'miniquest' | 'subquest';

export interface QuestInfo {
    name: string;
    kind?: QuestKind;
    difficulty: string;
    length: string;
    skills: SkillRequirement[];
    /** Every quest the Wiki lists as needed first, including prerequisites of prerequisites */
    quests: string[];
    questPointsRequired: number;
    /** Quest points awarded, where known */
    questPoints: number | null;
}

export const SKILL_NAMES = [
    'attack', 'strength', 'defence', 'ranged', 'prayer', 'magic', 'runecraft', 'construction', 'hitpoints', 'agility',
    'herblore', 'thieving', 'crafting', 'fletching', 'slayer', 'hunter', 'mining', 'smithing', 'fishing', 'cooking',
    'firemaking', 'woodcutting', 'farming', 'sailing',
];

const normalize = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/_/g, ' ').replace(/[^a-z0-9 /]/g, '').replace(/\s+/g, ' ').trim();

const LOCAL_QP = new Map(LOCAL_QUESTS.map(q => [normalize(q.name), q.qp]));

// The Wiki's quest table also holds miniquests, which don't count toward the quest cape
const MINIQUESTS = new Set([
    "Alfred Grimhand's Barcrawl", 'Architectural Alliance', 'Barbarian Training', 'Bear Your Soul', 'Curse of the Empty Lord',
    "Daddy's Home", 'Enchanted Key', 'Enter the Abyss', 'Family Pest', 'His Faithful Servants', "Hopespear's Will",
    'In Search of Knowledge', 'Into the Tombs', 'Lair of Tarn Razorlor', 'Mage Arena I', 'Mage Arena II',
    'Skippy and the Mogres', 'The Frozen Door', "The General's Shadow", 'Vale Totems', 'Rogue Trader', 'Lost Lover', 'Spirit of Adventure',
].map(normalize));

export const questKind = (name: string): QuestKind =>
    name.includes('/') ? 'subquest' : MINIQUESTS.has(normalize(name)) || /\(miniquest\)/i.test(name) ? 'miniquest' : 'quest';

/** Parse the requirements markup of one quest page. `knownQuests` maps normalized names to page names. */
export const parseRequirements = (markup: string, self: string, knownQuests: Map<string, string>) => {
    const skills = new Map<string, SkillRequirement>();
    let questPointsRequired = 0;
    for (const line of markup.split('\n')) {
        const boostable = !/not boostable/i.test(line);
        for (const m of line.matchAll(/data-skill="([^"]+)"\s+data-level="(\d+)"/g)) {
            const skill = m[1].toLowerCase();
            const level = Number(m[2]);
            if (skill === 'quest points') questPointsRequired = Math.max(questPointsRequired, level);
            else if (SKILL_NAMES.includes(skill) && level > (skills.get(skill)?.level ?? 0)) skills.set(skill, { skill, level, boostable });
        }
    }

    const quests = new Set<string>();
    for (const m of markup.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) {
        const page = knownQuests.get(normalize(m[1]));
        if (page && page !== self) quests.add(page);
    }
    return { skills: [...skills.values()], quests: [...quests], questPointsRequired };
};

let cache: Promise<QuestInfo[]> | null = null;

export const fetchQuests = (): Promise<QuestInfo[]> => {
    cache ??= (async () => {
        const rows = await bucketQuery<{ page_name: string; requirements?: string; official_difficulty?: string; official_length?: string }>(
            "bucket('quest').select('page_name','requirements','official_difficulty','official_length').limit(1000).run()"
        );
        const known = new Map(rows.map(r => [normalize(r.page_name), r.page_name]));
        return rows
            .map(r => ({
                name: r.page_name,
                kind: questKind(r.page_name),
                difficulty: r.official_difficulty || 'Unknown',
                length: r.official_length || '',
                questPoints: LOCAL_QP.get(normalize(r.page_name)) ?? null,
                ...parseRequirements(r.requirements ?? '', r.page_name, known),
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
    })().catch(err => { cache = null; throw err; });
    return cache;
};

export type QuestStatus = 'done' | 'ready' | 'blocked';

export interface QuestCheck {
    quest: QuestInfo;
    status: QuestStatus;
    missingSkills: Array<SkillRequirement & { current: number }>;
    missingQuests: string[];
    questPointsShort: number;
}

export const checkQuest = (quest: QuestInfo, stats: PlayerStats | null, completed: Set<string>, questPoints: number): QuestCheck => {
    // Without stats, skills can't be judged, so only quests and quest points count
    const missingSkills = stats
        ? quest.skills.map(r => ({ ...r, current: (stats as any)[r.skill]?.level ?? 1 })).filter(r => r.current < r.level)
        : [];
    const missingQuests = quest.quests.filter(q => !completed.has(q));
    const questPointsShort = Math.max(0, quest.questPointsRequired - questPoints);
    const status: QuestStatus = completed.has(quest.name)
        ? 'done'
        : missingSkills.length || missingQuests.length || questPointsShort ? 'blocked' : 'ready';
    return { quest, status, missingSkills, missingQuests, questPointsShort };
};

/** Quest points from completed quests (where the value is known). */
export const questPointsFor = (quests: QuestInfo[], completed: Set<string>) =>
    quests.reduce((sum, q) => sum + (completed.has(q.name) ? q.questPoints ?? 0 : 0), 0);

// Completed quests are ticked by the user and kept on this device
export const loadCompleted = (): Set<string> => {
    const list = readJson<unknown>(KEYS.completedQuests, []);
    return new Set(Array.isArray(list) ? list.filter((q): q is string => typeof q === 'string') : []);
};
export const saveCompleted = (done: Set<string>) => {
    writeJson(KEYS.completedQuests, [...done]);
    window.dispatchEvent(new CustomEvent('completedQuestsUpdated'));
};
