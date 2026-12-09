import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'osrs_username';

interface PlayerContextValue {
    /** The player every player-based tool loads, or '' if none is set */
    player: string;
    setPlayer: (name: string) => void;
}

const PlayerContext = createContext<PlayerContextValue>({ player: '', setPlayer: () => {} });

const read = () => {
    try { return localStorage.getItem(STORAGE_KEY)?.trim() ?? ''; } catch { return ''; }
};

/** One remembered player for the whole app: set it once and every player tool loads it. */
export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [player, setPlayerState] = useState(read);

    const setPlayer = useCallback((name: string) => {
        const trimmed = name.trim();
        setPlayerState(trimmed);
        try {
            if (trimmed) localStorage.setItem(STORAGE_KEY, trimmed);
            else localStorage.removeItem(STORAGE_KEY);
        } catch { /* storage unavailable */ }
    }, []);

    // Follow changes made in another tab
    useEffect(() => {
        const onStorage = (e: StorageEvent) => { if (e.key === STORAGE_KEY) setPlayerState(e.newValue?.trim() ?? ''); };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, []);

    const value = useMemo(() => ({ player, setPlayer }), [player, setPlayer]);
    return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
};

export const usePlayer = () => useContext(PlayerContext);

/** Same player, ignoring case and surrounding spaces (OSRS names are case-insensitive). */
export const samePlayer = (a?: string | null, b?: string | null) =>
    (a ?? '').trim().toLowerCase().replace(/[\s_-]+/g, ' ') === (b ?? '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
