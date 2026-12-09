import { useCallback, useEffect, useRef, useState } from 'react';
import { samePlayer, usePlayer } from '../context/PlayerContext';

/**
 * Username lookup shared by the player pages. Follows the app-wide player: it loads them
 * when the page opens and again whenever the player is changed (here, in the header or on
 * another page). A successful lookup makes that name the app-wide player.
 * Ignores results from superseded lookups.
 */
export const usePlayerLookup = <T,>(loader: (username: string) => Promise<T>, { autoLoad = true } = {}) => {
    const { player: activePlayer, setPlayer: setActivePlayer } = usePlayer();
    const [username, setUsername] = useState(activePlayer);
    const [player, setPlayer] = useState<string | null>(null);
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const request = useRef(0);
    const requested = useRef<string | null>(null);
    const loaderRef = useRef(loader);
    loaderRef.current = loader;

    const lookup = useCallback(async (name: string) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const id = ++request.current;
        requested.current = trimmed;
        setUsername(trimmed);
        setLoading(true);
        setError(null);
        try {
            const result = await loaderRef.current(trimmed);
            if (id !== request.current) return;
            setData(result);
            setPlayer(trimmed);
            setActivePlayer(trimmed);
        } catch (err: any) {
            if (id !== request.current) return;
            setError(err?.message || 'Could not load this player.');
            setData(null);
            setPlayer(null);
        } finally {
            if (id === request.current) setLoading(false);
        }
    }, [setActivePlayer]);

    // Load the app-wide player on open, and follow it when it changes elsewhere
    useEffect(() => {
        if (!activePlayer) {
            if (requested.current !== null) {
                // Player cleared from the header
                request.current++;
                requested.current = null;
                setUsername('');
                setPlayer(null);
                setData(null);
                setError(null);
                setLoading(false);
            }
            return;
        }
        if (samePlayer(activePlayer, requested.current)) return;
        setUsername(activePlayer);
        if (autoLoad) lookup(activePlayer);
    }, [activePlayer, autoLoad, lookup]);

    return { username, setUsername, player, data, setData, loading, error, lookup };
};
