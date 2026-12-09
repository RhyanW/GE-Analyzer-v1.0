import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileUp, Trash2, Upload } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { Notice } from '../components/ui';
import { DATA_PAGE } from '../config/tools';
import {
    Backup, clearAllData, createBackup, describeKey, downloadText, KEYS, ownKeys, parseBackup, restoreBackup, storedBytes,
} from '../services/storage';
import { idbClear } from '../services/idb';

const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);

/** Saved data grouped by what it is, largest first. */
const summarize = () => {
    const groups = new Map<string, number>();
    for (const key of ownKeys()) {
        if (key === KEYS.schema) continue;
        const label = describeKey(key);
        groups.set(label, (groups.get(label) ?? 0) + storedBytes(key));
    }
    return [...groups.entries()].map(([label, bytes]) => ({ label, bytes })).sort((a, b) => b.bytes - a.bytes);
};

const DataPage: React.FC = () => {
    const [groups, setGroups] = useState(summarize);
    const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
    const [pending, setPending] = useState<Backup | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const total = groups.reduce((s, g) => s + g.bytes, 0);

    const download = () => {
        downloadText(`osrs-master-suite-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(createBackup(), null, 2));
        setMessage({ tone: 'info', text: 'Backup downloaded. Keep it somewhere safe, or open it on another device with "Restore".' });
    };

    const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
            setPending(parseBackup(await file.text()));
            setMessage(null);
        } catch (err) {
            setPending(null);
            setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Could not read that file.' });
        }
    };

    const confirmRestore = () => {
        if (!pending) return;
        const ok = restoreBackup(pending);
        if (!ok) {
            setMessage({ tone: 'error', text: "The browser ran out of storage space while restoring, so some data may be missing." });
            setPending(null);
            setGroups(summarize());
            return;
        }
        // Reload so every page and the alert monitor start from the restored data
        window.location.reload();
    };

    const clearEverything = async () => {
        if (!confirm('Delete everything this app has saved in this browser? Download a backup first if you might want it back.')) return;
        clearAllData();
        await idbClear();
        window.location.reload();
    };

    const pendingDate = pending?.exportedAt ? new Date(pending.exportedAt) : null;

    return (
        <div className="max-w-3xl">
            <PageHeader tool={DATA_PAGE} />

            {message && <Notice tone={message.tone} className="mb-6">{message.text}</Notice>}

            <div className="grid gap-4 sm:grid-cols-2">
                <section className="panel trim-gold p-5">
                    <h2 className="section-title flex items-center gap-2"><Download className="h-4 w-4" /> Back up</h2>
                    <p className="mt-2 text-sm text-gray-400">
                        Saves your ledger, alerts, watchlist, goals, quests and settings to one file.
                        Clearing browser data or switching device loses them otherwise.
                    </p>
                    <button type="button" onClick={download} className="btn-primary mt-4 w-full" disabled={total === 0}>
                        <Download className="h-4 w-4" /> Download backup
                    </button>
                </section>

                <section className="panel p-5">
                    <h2 className="section-title flex items-center gap-2"><Upload className="h-4 w-4" /> Restore</h2>
                    <p className="mt-2 text-sm text-gray-400">
                        Load a backup file. It <strong className="text-gray-300">replaces</strong> what is saved here now.
                    </p>
                    <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={pickFile} />
                    <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary mt-4 w-full">
                        <FileUp className="h-4 w-4" /> Choose backup file
                    </button>
                </section>
            </div>

            {pending && (
                <div className="panel mt-4 border-osrs-orange/50 p-5" role="alertdialog" aria-label="Confirm restore">
                    <p className="font-semibold text-osrs-text">
                        Restore this backup{pendingDate && !Number.isNaN(pendingDate.getTime()) ? ` from ${pendingDate.toLocaleString()}` : ''}?
                    </p>
                    <p className="mt-1 text-sm text-gray-400">
                        It holds {[...new Set(Object.keys(pending.data).filter(k => k !== KEYS.schema).map(describeKey))].join(', ') || 'nothing'}.
                        Everything saved in this browser now is replaced, and the page reloads.
                    </p>
                    <div className="mt-4 flex gap-3">
                        <button type="button" onClick={() => setPending(null)} className="btn-secondary flex-1">Cancel</button>
                        <button type="button" onClick={confirmRestore} className="btn-primary flex-1">Replace and restore</button>
                    </div>
                </div>
            )}

            <section className="panel mt-6 overflow-hidden">
                <div className="flex items-center justify-between border-b border-osrs-border px-4 py-3">
                    <h2 className="section-title">Saved in this browser</h2>
                    <span className="font-mono text-xs text-gray-500">{formatBytes(total)}</span>
                </div>
                {groups.length === 0 ? (
                    <p className="px-4 py-5 text-sm text-gray-500">Nothing saved yet.</p>
                ) : (
                    <ul className="divide-y divide-osrs-border/60 text-sm">
                        {groups.map(g => (
                            <li key={g.label} className="flex justify-between px-4 py-2.5">
                                <span className="text-gray-300">{g.label}</span>
                                <span className="font-mono text-gray-500">{formatBytes(g.bytes)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <p className="mt-6 text-sm text-gray-500">
                Flip history from a spreadsheet or another tool can be imported as CSV on the{' '}
                <Link to="/ledger" className="text-osrs-gold hover:underline">Profit &amp; Loss</Link> page.
            </p>

            <section className="mt-8 rounded-lg border border-osrs-red/30 p-5">
                <h2 className="font-semibold text-osrs-red">Clear everything</h2>
                <p className="mt-1 text-sm text-gray-400">Deletes all saved data and cached price history from this browser.</p>
                <button type="button" onClick={clearEverything} className="btn-ghost mt-3 text-osrs-red hover:bg-osrs-red/10">
                    <Trash2 className="h-4 w-4" /> Delete all data
                </button>
            </section>
        </div>
    );
};

export default DataPage;
