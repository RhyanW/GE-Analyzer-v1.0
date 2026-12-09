import { useEffect, useState, useSyncExternalStore } from 'react';
import { getServiceHealth, ServiceId, SERVICE_NAMES, subscribeServiceHealth } from '../services/http';
import { fetchLatestPrices, getPricesUpdatedAt, subscribePrices } from '../services/market';
import { WikiLatestResponse } from '../types';

/** Re-render every `ms` so "40s ago" labels keep counting. */
export const useNow = (ms = 10_000) => {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), ms);
        return () => clearInterval(t);
    }, [ms]);
    return now;
};

/** When the shared prices were last downloaded, updating whenever any page fetches them. */
export const usePricesUpdatedAt = () => useSyncExternalStore(subscribePrices, getPricesUpdatedAt);

/** Services whose most recent request failed, newest first. */
export const useServiceProblems = () => {
    const health = useSyncExternalStore(subscribeServiceHealth, getServiceHealth);
    return (Object.keys(health) as ServiceId[])
        .filter(id => health[id].failure)
        .map(id => ({ id, name: SERVICE_NAMES[id], ...health[id].failure!, okAt: health[id].okAt }))
        .sort((a, b) => b.at - a.at);
};

/**
 * The shared latest prices, kept current: refetched when another page (or the refresh
 * button) downloads newer ones, so prices shown in different tools always agree.
 */
export const useLatestPrices = () => {
    const updatedAt = usePricesUpdatedAt();
    const [data, setData] = useState<WikiLatestResponse['data'] | null>(null);
    useEffect(() => {
        let cancelled = false;
        fetchLatestPrices().then(r => { if (!cancelled) setData(r.data); }).catch(() => { /* status indicator shows it */ });
        return () => { cancelled = true; };
    }, [updatedAt]);
    return data;
};

export const formatAge = (ms: number) => {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return `${s}s`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m}m`;
    return `${Math.round(m / 60)}h`;
};
