import { useEffect, useRef, useState } from 'react';
import { analyzeMarket } from '../services/market';
import { loadHistories } from '../services/history';
import { FlipSettings, MarketResponseData } from '../types';

const AUTO_REFRESH_MS = 5 * 60 * 1000;

/** Runs a market analysis and re-runs it every 5 minutes with the last settings. */
export const useMarketAnalysis = () => {
    const [loading, setLoading] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [data, setData] = useState<MarketResponseData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [currentSettings, setCurrentSettings] = useState<FlipSettings | null>(null);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const [historyLoading, setHistoryLoading] = useState(false);
    const runId = useRef(0);

    /** Show results now, then fill in 12-month history for them in the background. */
    const publish = (result: MarketResponseData) => {
        const id = ++runId.current;
        // Keep history from the previous results on refresh; it is daily data
        setData(prev => {
            const known = new Map(prev?.parsedItems.map(i => [i.id, i.history]) ?? []);
            return { ...result, parsedItems: result.parsedItems.map(i => known.get(i.id) !== undefined ? { ...i, history: known.get(i.id) } : i) };
        });
        setLastUpdated(new Date());
        if (!result.parsedItems.length) return;
        setHistoryLoading(true);
        loadHistories(result.parsedItems)
            .then(histories => {
                if (id !== runId.current) return; // a newer scan replaced these results
                setData(prev => prev && {
                    ...prev,
                    parsedItems: prev.parsedItems.map(item => ({ ...item, history: histories.get(item.id) ?? null })),
                });
            })
            .finally(() => { if (id === runId.current) setHistoryLoading(false); });
    };

    const search = async (settings: FlipSettings) => {
        setLoading(true);
        setError(null);
        setCurrentSettings(settings);
        setLastUpdated(null);
        setData(null);

        try {
            publish(await analyzeMarket(settings));
        } catch (err: any) {
            console.error("Error during search:", err);
            setError(err.message || "Failed to fetch market data.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!currentSettings || loading) return;

        const intervalId = setInterval(async () => {
            setIsRefreshing(true);
            try {
                publish(await analyzeMarket(currentSettings));
            } catch (err) {
                console.error("Auto-refresh failed:", err);
            } finally {
                setIsRefreshing(false);
            }
        }, AUTO_REFRESH_MS);

        return () => clearInterval(intervalId);
    }, [currentSettings, loading]);

    return {
        search,
        /** Settings of the scan on screen */
        settings: currentSettings,
        data,
        error,
        loading,
        isRefreshing,
        lastUpdated,
        /** True while 12-month price history is loading for the results */
        historyLoading,
        /** True while existing results are being replaced. */
        isBusy: isRefreshing || (loading && !!data),
    };
};
