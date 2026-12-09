import { beforeEach, describe, expect, it } from 'vitest';
import { stubBrowser } from '../test/browserStubs';
import {
    BACKUP_FORMAT, clearAllData, createBackup, KEYS, ownKeys, parseBackup, readJson, restoreBackup, runMigrations, SCHEMA_VERSION, writeJson,
} from './storage';

beforeEach(() => { stubBrowser(); });

describe('storage helpers', () => {
    it('falls back when a value is missing or not JSON', () => {
        expect(readJson('osrs_missing', [1])).toEqual([1]);
        localStorage.setItem('osrs_bad', '{oops');
        expect(readJson('osrs_bad', 'fallback')).toBe('fallback');
        writeJson('osrs_ok', { a: 1 });
        expect(readJson('osrs_ok', null)).toEqual({ a: 1 });
    });

    it('only lists and clears keys this app owns', () => {
        localStorage.setItem('osrs_a', '1');
        localStorage.setItem('someone_else', '2');
        expect(ownKeys()).toEqual(['osrs_a']);
        clearAllData();
        expect(localStorage.getItem('someone_else')).toBe('2');
        expect(ownKeys()).toEqual([]);
    });

    it('records the schema version', () => {
        runMigrations();
        expect(localStorage.getItem(KEYS.schema)).toBe(String(SCHEMA_VERSION));
    });
});

describe('backup and restore', () => {
    it('round-trips everything the app saved', () => {
        writeJson(KEYS.flipHistory, [{ id: 4151, profit: 100 }]);
        writeJson(KEYS.watchlist, [{ id: 1, name: 'X', addedAt: 0 }]);
        localStorage.setItem('unrelated', 'keep out');
        const text = JSON.stringify(createBackup(new Date('2026-01-02T03:04:05Z')));

        clearAllData();
        writeJson(KEYS.goals, ['will be replaced']);
        const backup = parseBackup(text);
        expect(backup.exportedAt).toBe('2026-01-02T03:04:05.000Z');
        expect(Object.keys(backup.data)).not.toContain('unrelated');
        expect(restoreBackup(backup)).toBe(true);

        expect(readJson(KEYS.flipHistory, [])).toEqual([{ id: 4151, profit: 100 }]);
        expect(readJson(KEYS.watchlist, [])).toHaveLength(1);
        expect(readJson(KEYS.goals, null)).toBeNull();
        expect(localStorage.getItem(KEYS.schema)).toBe(String(SCHEMA_VERSION));
    });

    it('rejects files that are not backups', () => {
        expect(() => parseBackup('not json')).toThrow(/valid JSON/);
        expect(() => parseBackup('{"format":"other","data":{}}')).toThrow(/isn't a backup/);
        expect(() => parseBackup(`{"format":"${BACKUP_FORMAT}"}`)).toThrow(/isn't a backup/);
    });

    it('ignores foreign keys and non-string values in a backup', () => {
        const b = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, exportedAt: 'x', data: { osrs_ok: '1', evil: 'x', osrs_num: 5 } }));
        expect(b.data).toEqual({ osrs_ok: '1' });
    });
});
