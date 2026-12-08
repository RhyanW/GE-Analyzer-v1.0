import { useEffect, useState } from 'react';
import { analyzeMarket } from '../services/market';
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

    const search = async (settings: FlipSettings) => {
        setLoading(true);
        setError(null);
        setCurrentSettings(settings);
        setLastUpdated(null);
        setData(null);

        try {
            setData(await analyzeMarket(settings));
            setLastUpdated(new Date());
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
                setData(await analyzeMarket(currentSettings));
                setLastUpdated(new Date());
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
        data,
        error,
        loading,
        isRefreshing,
        lastUpdated,
        /** True while existing results are being replaced. */
        isBusy: isRefreshing || (loading && !!data),
    };
};
