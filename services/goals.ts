import { PlayerStats } from '../types';
import { getXpForLevel, XP_RATES } from './osrs';
import { QuestInfo } from './quests';
import { achievementDiaries } from '../utils/achievementDiaries';

export type Goal =
    | { kind: 'skill'; skill: string; level: number }
    | { kind: 'quest'; name: string }
    | { kind: 'diary'; region: string; tier: string };

export const goalKey = (g: Goal) =>
    g.kind === 'skill' ? `skill:${g.skill}` : g.kind === 'quest' ? `quest:${g.name}` : `diary:${g.region}:${g.tier}`;

export const goalLabel = (g: Goal) =>
    g.kind === 'skill' ? `${g.level} ${g.skill.charAt(0).toUpperCase() + g.skill.slice(1)}`
        : g.kind === 'quest' ? g.name : `${g.region} ${g.tier} diary`;

export interface PlanSkill {
    skill: string;
    target: number;
    currentLevel: number;
    xpNeeded: number;
    rate: number;
    hours: number;
    /** Which goals need this level */
    reasons: string[];
}

export interface Plan {
    skills: PlanSkill[];
    /** Quests still to do, prerequisites first */
    quests: string[];
    totalHours: number;
    complete: boolean;
}

const XP_CAP_LEVEL = 99;

export const buildPlan = (
    goals: Goal[],
    quests: QuestInfo[],
    stats: PlayerStats | null,
    completed: Set<string>,
    rates: Record<string, number> = {}
): Plan => {
    const byName = new Map(quests.map(q => [q.name, q]));
    const targets = new Map<string, { level: number; reasons: Set<string> }>();
    const need = (skill: string, level: number, reason: string) => {
        const t = targets.get(skill) ?? { level: 0, reasons: new Set<string>() };
        t.level = Math.max(t.level, Math.min(level, XP_CAP_LEVEL));
        t.reasons.add(reason);
        targets.set(skill, t);
    };

    const questsToDo = new Set<string>();
    for (const g of goals) {
        const reason = goalLabel(g);
        if (g.kind === 'skill') need(g.skill, g.level, reason);
        else if (g.kind === 'diary') {
            const tier = achievementDiaries.find(d => d.region === g.region)?.tiers.find(t => t.tier === g.tier);
            for (const [skill, level] of Object.entries(tier?.skills ?? {})) need(skill, level as number, reason);
        } else {
            const q = byName.get(g.name);
            if (!q) continue;
            for (const name of [...q.quests, q.name]) {
                if (completed.has(name)) continue;
                questsToDo.add(name);
                for (const r of byName.get(name)?.skills ?? []) need(r.skill, r.level, reason);
            }
        }
    }

    const skills: PlanSkill[] = [];
    for (const [skill, t] of targets) {
        const current = (stats as any)?.[skill];
        const currentLevel = current?.level ?? 1;
        if (currentLevel >= t.level) continue;
        const xpNeeded = Math.max(0, getXpForLevel(t.level) - (current?.xp ?? 0));
        const rate = rates[skill] ?? XP_RATES[skill] ?? 50000;
        skills.push({ skill, target: t.level, currentLevel, xpNeeded, rate, hours: xpNeeded / rate, reasons: [...t.reasons] });
    }
    skills.sort((a, b) => b.hours - a.hours);

    // The Wiki's prerequisite lists are complete, so a quest always needs more quests than its prerequisites
    const ordered = [...questsToDo].sort(
        (a, b) => (byName.get(a)?.quests.length ?? 0) - (byName.get(b)?.quests.length ?? 0) || a.localeCompare(b)
    );

    return {
        skills,
        quests: ordered,
        totalHours: skills.reduce((s, x) => s + x.hours, 0),
        complete: skills.length === 0 && ordered.length === 0,
    };
};

/** Ready-made goals. Quest names are matched against the Wiki list at runtime. */
export const PRESETS: Array<{ id: string; label: string; build: (quests: QuestInfo[]) => Goal[] }> = [
    { id: 'barrows-gloves', label: 'Barrows gloves', build: qs => questGoal(qs, 'Recipe for Disaster') },
    { id: 'prifddinas', label: 'Prifddinas (Song of the Elves)', build: qs => questGoal(qs, 'Song of the Elves') },
    { id: 'ds2', label: 'Dragon Slayer II', build: qs => questGoal(qs, 'Dragon Slayer II') },
    { id: 'mm2', label: 'Monkey Madness II', build: qs => questGoal(qs, 'Monkey Madness II') },
    { id: 'dt2', label: 'Desert Treasure II', build: qs => questGoal(qs, 'Desert Treasure II') },
    {
        id: 'quest-cape', label: 'Quest cape (every quest)',
        build: qs => qs.filter(q => (q.kind ?? 'quest') === 'quest').map(q => ({ kind: 'quest' as const, name: q.name })),
    },
    {
        id: 'elite-diaries', label: 'All elite diaries',
        build: () => achievementDiaries.map(d => ({ kind: 'diary' as const, region: d.region, tier: 'Elite' })),
    },
    { id: 'base-70', label: 'Base 70 in every skill', build: () => allSkills(70) },
    { id: 'max', label: 'Max cape (99 everything)', build: () => allSkills(99) },
];

const questGoal = (qs: QuestInfo[], prefix: string): Goal[] => {
    const q = qs.find(x => x.name === prefix) ?? qs.find(x => x.name.startsWith(prefix));
    return q ? [{ kind: 'quest', name: q.name }] : [];
};

const allSkills = (level: number): Goal[] =>
    Object.keys(XP_RATES).map(skill => ({ kind: 'skill' as const, skill, level }));
