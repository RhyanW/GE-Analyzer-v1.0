import React, { useEffect, useRef, useState } from 'react';
import { Check, User, UserRound, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';

/**
 * Header control for the app-wide player. Every player tool (stats, XP, bosses, quests,
 * goals, diaries, DPS levels, alchemy XP) loads whoever is set here.
 */
const PlayerBadge: React.FC = () => {
    const { player, setPlayer } = usePlayer();
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(player);
    const ref = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!open) return;
        setDraft(player);
        requestAnimationFrame(() => inputRef.current?.select());
        const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onDown);
        window.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
    }, [open, player]);

    const save = (e: React.FormEvent) => {
        e.preventDefault();
        setPlayer(draft);
        setOpen(false);
    };

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                aria-label={player ? `Player: ${player}. Change player` : 'Set your player'}
                data-testid="player-badge"
                className={`flex max-w-[110px] items-center gap-2 sm:max-w-[180px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    player ? 'border-osrs-gold/30 bg-osrs-gold/10 text-osrs-gold hover:border-osrs-gold/60' : 'border-dashed border-osrs-border-strong text-gray-400 hover:text-osrs-text'
                }`}
            >
                <UserRound className="h-3.5 w-3.5 shrink-0" />
                <span className={`truncate ${player ? '' : 'hidden sm:inline'}`}>{player || 'Set player'}</span>
            </button>

            {open && (
                <form onSubmit={save} className="panel trim-gold absolute right-0 top-full z-50 mt-3 w-[280px] p-4 shadow-2xl animate-fade-in-up" aria-label="Your player">
                    <label className="label" htmlFor="global-player">Your player</label>
                    <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                        <input
                            id="global-player"
                            ref={inputRef}
                            className="input pl-9"
                            value={draft}
                            onChange={e => setDraft(e.target.value)}
                            placeholder="OSRS username"
                            maxLength={12}
                            autoComplete="off"
                            spellCheck={false}
                        />
                    </div>
                    <p className="mt-2 text-[11px] text-gray-500">Every player tool loads this name, so you only type it once.</p>
                    <div className="mt-3 flex gap-2">
                        {player && (
                            <button type="button" onClick={() => { setPlayer(''); setOpen(false); }} className="btn-ghost flex-1 py-2 text-xs text-gray-400 hover:text-osrs-red">
                                <X className="h-3.5 w-3.5" /> Clear
                            </button>
                        )}
                        <button type="submit" disabled={!draft.trim()} className="btn-primary flex-1 py-2 text-xs">
                            <Check className="h-3.5 w-3.5" /> Use this player
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
};

export default PlayerBadge;
