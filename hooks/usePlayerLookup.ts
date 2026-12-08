import { useCallback, useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'osrs_username';

/**
 * Username lookup shared by the player pages. Remembers the last player looked up
 * and loads them again when the page opens. Ignores results from superseded lookups.
 */
export const usePlayerLookup = <T,>(loader: (username: string) => Promise<T>, { autoLoad = true } = {}) => {
    const [username, setUsername] = useState('');
    const [player, setPlayer] = useState<string | null>(null);
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const request = useRef(0);
    const loaderRef = useRef(loader);
    loaderRef.current = loader;

    const lookup = useCallback(async (name: string) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const id = ++request.current;
        setLoading(true);
        setError(null);
        try {
            const result = await loaderRef.current(trimmed);
            if (id !== request.current) return;
            setData(result);
            setPlayer(trimmed);
            localStorage.setItem(STORAGE_KEY, trimmed);
        } catch (err: any) {
            if (id !== request.current) return;
            setError(err?.message || 'Could not load this player.');
            setData(null);
        } finally {
            if (id === request.current) setLoading(false);
        }
    }, []);

    useEffect(() => {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            setUsername(saved);
            if (autoLoad) lookup(saved);
        }
    }, [lookup, autoLoad]);

    return { username, setUsername, player, data, setData, loading, error, lookup };
};
