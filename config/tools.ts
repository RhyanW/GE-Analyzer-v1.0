import { BarChart3, Coins, Home, LucideIcon, Sparkles, Swords, Trophy } from 'lucide-react';

export interface ToolDefinition {
    path: string;
    label: string;
    title: string;
    description: string;
    icon: LucideIcon;
    /** In-game item shown as the tool's artwork (RuneLite icon cache id). */
    itemId?: number;
    /** Tailwind text colour used for the tool's accent. */
    accent: string;
    /** "R G B" channels of the accent, for glows and tints. */
    accentRgb: string;
}

export const itemIconUrl = (id: number) => `https://static.runelite.net/cache/item/icon/${id}.png`;

export const HOME: ToolDefinition = {
    path: '/', label: 'Home', title: 'Home', description: '', icon: Home,
    accent: 'text-osrs-gold', accentRgb: 'var(--c-gold)',
};

export const TOOLS: ToolDefinition[] = [
    {
        path: '/flipper',
        label: 'Flipper',
        title: 'Grand Exchange Flipper',
        description: 'Live margins after GE tax, ranked by realistic hourly profit for your budget.',
        icon: Coins,
        itemId: 995,
        accent: 'text-osrs-gold',
        accentRgb: 'var(--c-gold)',
    },
    {
        path: '/alchemy',
        label: 'Alchemy',
        title: 'High Alchemy',
        description: 'Profitable alchables after nature rune cost, with time-to-level for your Magic.',
        icon: Sparkles,
        itemId: 561,
        accent: 'text-osrs-magic',
        accentRgb: 'var(--c-magic)',
    },
    {
        path: '/skills',
        label: 'Skills',
        title: 'Skill Analyzer',
        description: 'Look up any player, track XP to goals and plan efficient training.',
        icon: BarChart3,
        itemId: 2528,
        accent: 'text-osrs-blue',
        accentRgb: 'var(--c-blue)',
    },
    {
        path: '/bis',
        label: 'Best in Slot',
        title: 'Best in Slot',
        description: 'The strongest gear setup your budget and stats allow, slot by slot.',
        icon: Swords,
        itemId: 4151,
        accent: 'text-osrs-red',
        accentRgb: 'var(--c-red)',
    },
    {
        path: '/diaries',
        label: 'Diaries',
        title: 'Achievement Diaries',
        description: 'See which diary tiers your skills already qualify for, region by region.',
        icon: Trophy,
        itemId: 19476,
        accent: 'text-osrs-green',
        accentRgb: 'var(--c-green)',
    },
];

export const toolForPath = (path: string) => TOOLS.find(t => t.path === path);
