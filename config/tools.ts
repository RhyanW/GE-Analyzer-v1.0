import {
    Activity, BarChart3, Coins, Crosshair, Database, Gem, Home, LineChart, LucideIcon,
    PiggyBank, ScrollText, Skull, Sparkles, Swords, Target, Trophy, Wallet,
} from 'lucide-react';

export type ToolSection = 'market' | 'player' | 'combat';

export interface ToolDefinition {
    path: string;
    label: string;
    title: string;
    description: string;
    icon: LucideIcon;
    section?: ToolSection;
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

/** The backup and restore page: not a tool, so not in TOOLS or the menus. */
export const DATA_PAGE: ToolDefinition = {
    path: '/data', label: 'Your data', title: 'Your data',
    description: 'Everything this app saves lives in this browser. Back it up, move it to another device, or clear it.',
    icon: Database, accent: 'text-osrs-gold', accentRgb: 'var(--c-gold)',
};

const GOLD = { accent: 'text-osrs-gold', accentRgb: 'var(--c-gold)' };
const MAGIC = { accent: 'text-osrs-magic', accentRgb: 'var(--c-magic)' };
const BLUE = { accent: 'text-osrs-blue', accentRgb: 'var(--c-blue)' };
const RED = { accent: 'text-osrs-red', accentRgb: 'var(--c-red)' };
const GREEN = { accent: 'text-osrs-green', accentRgb: 'var(--c-green)' };
const ORANGE = { accent: 'text-osrs-orange', accentRgb: 'var(--c-orange)' };

export const SECTIONS: Array<{ id: ToolSection; label: string; description: string; icon: LucideIcon }> = [
    { id: 'market', label: 'Market', description: 'Make and track gold on the Grand Exchange', icon: Coins },
    { id: 'player', label: 'Player', description: 'Progress, goals and account tracking', icon: BarChart3 },
    { id: 'combat', label: 'Combat', description: 'Gear, damage and boss profits', icon: Swords },
];

export const TOOLS: ToolDefinition[] = [
    // Market
    {
        path: '/flipper', label: 'Flipper', title: 'Grand Exchange Flipper', section: 'market',
        description: 'Live margins after GE tax, ranked by realistic hourly profit for your budget.',
        icon: Coins, itemId: 995, ...GOLD,
    },
    {
        path: '/alchemy', label: 'Alchemy', title: 'High Alchemy', section: 'market',
        description: 'Profitable alchables after nature rune cost, with time-to-level for your Magic.',
        icon: Sparkles, itemId: 561, ...MAGIC,
    },
    {
        path: '/investments', label: 'Investments', title: 'Investment Finder', section: 'market',
        description: 'Liquid items trading below their 12-month average, with last year\'s seasonal move.',
        icon: PiggyBank, itemId: 13190, ...GREEN,
    },
    {
        path: '/movers', label: 'Movers', title: 'Crashes & Spikes', section: 'market',
        description: 'Items moving hard right now compared with their 24-hour average, on real volume.',
        icon: Activity, itemId: 11980, ...ORANGE,
    },
    {
        path: '/ledger', label: 'Profit & Loss', title: 'Profit & Loss', section: 'market',
        description: 'Your logged flips: profit over time, best items, win rate and tax paid.',
        icon: Wallet, itemId: 11640, ...GOLD,
    },
    // Player
    {
        path: '/skills', label: 'Skills', title: 'Skill Analyzer', section: 'player',
        description: 'Look up any player, track XP to goals and plan efficient training.',
        icon: BarChart3, itemId: 2528, ...BLUE,
    },
    {
        path: '/xp', label: 'XP Tracker', title: 'XP Tracker', section: 'player',
        description: 'XP and levels gained over the last day, week, month or year.',
        icon: LineChart, itemId: 4447, ...BLUE,
    },
    {
        path: '/bosses', label: 'Bosses & Clues', title: 'Bosses & Clues', section: 'player',
        description: 'Kill counts, clue scrolls completed and your next milestones.',
        icon: Skull, itemId: 21992, ...RED,
    },
    {
        path: '/quests', label: 'Quests', title: 'Quest Helper', section: 'player',
        description: 'Which quests you can start now, and what is blocking the rest.',
        icon: ScrollText, itemId: 9813, ...BLUE,
    },
    {
        path: '/diaries', label: 'Diaries', title: 'Achievement Diaries', section: 'player',
        description: 'See which diary tiers your skills already qualify for, region by region.',
        icon: Trophy, itemId: 19476, ...GREEN,
    },
    {
        path: '/goals', label: 'Goal Planner', title: 'Goal Planner', section: 'player',
        description: 'Combine levels, quests and diaries into one plan with hours to go.',
        icon: Target, itemId: 13280, ...GOLD,
    },
    // Combat
    {
        path: '/bis', label: 'Best in Slot', title: 'Best in Slot', section: 'combat',
        description: 'The strongest gear setup your budget and stats allow, slot by slot.',
        icon: Swords, itemId: 4151, ...RED,
    },
    {
        path: '/dps', label: 'DPS Calculator', title: 'DPS Calculator', section: 'combat',
        description: 'Max hit, accuracy, damage per second and time to kill against any monster.',
        icon: Crosshair, itemId: 20997, ...RED,
    },
    {
        path: '/loot', label: 'Boss Loot', title: 'Boss Loot Value', section: 'combat',
        description: 'Expected gp per kill and per hour from Wiki drop tables at live prices.',
        icon: Gem, itemId: 11941, ...GOLD,
    },
];

export const toolForPath = (path: string) => TOOLS.find(t => t.path === path);
export const toolsInSection = (section: ToolSection) => TOOLS.filter(t => t.section === section);
