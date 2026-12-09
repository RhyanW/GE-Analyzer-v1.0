/**
 * Everything the app keeps in localStorage goes through here: one list of keys, JSON
 * helpers that never throw (private windows, full storage, hand-edited values), a schema
 * version with migrations, and whole-app backup and restore.
 *
 * Large caches (a year of prices) live in IndexedDB (see idb.ts). They can be downloaded
 * again, so they are not part of a backup.
 */

const PREFIX = 'osrs_';

export const KEYS = {
    schema: 'osrs_schema_version',
    username: 'osrs_username',
    alerts: 'osrs_price_alerts',
    alertSettings: 'osrs_alert_settings',
    flipHistory: 'osrs_flip_history',
    watchlist: 'osrs_watchlist',
    dpsSetup: 'osrs_dps_setup',
    goals: 'osrs_goals',
    goalRates: 'osrs_goal_rates',
    completedQuests: 'osrs_completed_quests',
    lootBoss: 'osrs_loot_boss',
    resultsView: 'osrs_results_view',
    scanForm: (strategy: string) => `osrs_scan_form_${strategy}`,
} as const;

/** What each kind of saved data is called on the "Your data" page. */
export const KEY_LABELS: Array<{ match: (key: string) => boolean; label: string }> = [
    { match: k => k === KEYS.flipHistory, label: 'Profit & Loss ledger' },
    { match: k => k === KEYS.alerts, label: 'Price alerts and tracked buys' },
    { match: k => k === KEYS.watchlist, label: 'Watchlist' },
    { match: k => k === KEYS.goals || k === KEYS.goalRates, label: 'Goal Planner' },
    { match: k => k === KEYS.completedQuests, label: 'Completed quests' },
    { match: k => k === KEYS.dpsSetup, label: 'DPS Calculator setup' },
    { match: k => k.startsWith('osrs_scan_form_'), label: 'Scan settings' },
    { match: k => k === KEYS.username, label: 'Saved player name' },
];

// ---- Safe access ----

export const readString = (key: string): string | null => {
    try { return localStorage.getItem(key); } catch { return null; }
};

/** Returns false when the value could not be saved (storage full or blocked). */
export const writeString = (key: string, value: string): boolean => {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
};

export const removeKey = (key: string) => {
    try { localStorage.removeItem(key); } catch { /* blocked */ }
};

export const readJson = <T>(key: string, fallback: T): T => {
    const raw = readString(key);
    if (raw === null || raw === '') return fallback;
    try { return JSON.parse(raw) as T; } catch { return fallback; }
};

export const writeJson = (key: string, value: unknown): boolean => writeString(key, JSON.stringify(value));

/** Every key this app owns, in storage order. */
export const ownKeys = (): string[] => {
    try {
        const keys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k?.startsWith(PREFIX)) keys.push(k);
        }
        return keys;
    } catch {
        return [];
    }
};

// ---- Schema version and migrations ----

/**
 * Bump this and add a step to MIGRATIONS whenever saved data changes shape. Step n takes
 * data at version n-1 to version n. Restored backups are migrated the same way.
 */
export const SCHEMA_VERSION = 1;

const MIGRATIONS: Record<number, () => void> = {
    // 1: the first versioned schema. Data saved before versioning already has this shape.
    1: () => {},
};

export const runMigrations = () => {
    const from = Number(readString(KEYS.schema)) || 0;
    if (from >= SCHEMA_VERSION) return;
    for (let v = from + 1; v <= SCHEMA_VERSION; v++) {
        try { MIGRATIONS[v]?.(); } catch (err) { console.error(`Storage migration to v${v} failed:`, err); }
    }
    writeString(KEYS.schema, String(SCHEMA_VERSION));
};

// ---- Backup and restore ----

export const BACKUP_FORMAT = 'osrs-master-suite-backup';

export interface Backup {
    format: typeof BACKUP_FORMAT;
    exportedAt: string;
    /** Raw localStorage values, by key */
    data: Record<string, string>;
}

export const createBackup = (now = new Date()): Backup => {
    const data: Record<string, string> = {};
    for (const key of ownKeys()) {
        const value = readString(key);
        if (value !== null) data[key] = value;
    }
    return { format: BACKUP_FORMAT, exportedAt: now.toISOString(), data };
};

/** Reads a backup file, or throws an Error whose message can be shown to the player. */
export const parseBackup = (text: string): Backup => {
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { throw new Error("That file isn't a backup from this app (it isn't valid JSON)."); }
    const b = parsed as Partial<Backup> | null;
    if (!b || b.format !== BACKUP_FORMAT || typeof b.data !== 'object' || b.data === null) {
        throw new Error("That file isn't a backup from this app.");
    }
    // Only this app's keys, and only string values, are ever written back
    const data: Record<string, string> = {};
    for (const [key, value] of Object.entries(b.data)) {
        if (key.startsWith(PREFIX) && typeof value === 'string') data[key] = value;
    }
    return { format: BACKUP_FORMAT, exportedAt: typeof b.exportedAt === 'string' ? b.exportedAt : '', data };
};

/**
 * Replaces everything this app has saved with the backup's contents, then brings it up to
 * the current schema. Returns false if storage ran out part way through.
 */
export const restoreBackup = (backup: Backup): boolean => {
    for (const key of ownKeys()) removeKey(key);
    let ok = true;
    for (const [key, value] of Object.entries(backup.data)) ok = writeString(key, value) && ok;
    runMigrations();
    return ok;
};

/** Deletes everything this app has saved in localStorage. */
export const clearAllData = () => {
    for (const key of ownKeys()) removeKey(key);
};

export const describeKey = (key: string) => KEY_LABELS.find(l => l.match(key))?.label ?? 'Preferences';

/** Approximate bytes used by a stored value (UTF-16, as browsers count it). */
export const storedBytes = (key: string) => (readString(key)?.length ?? 0) * 2;

/** Starts a browser download of text content. */
export const downloadText = (filename: string, text: string, type = 'application/json') => {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
};
