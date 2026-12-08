import React, { useState } from 'react';
import FlipForm from '../components/FlipForm';
import ResultsDisplay from '../components/ResultsDisplay';
import { useMarketAnalysis } from '../hooks/useMarketAnalysis';
import { getPlayerStats } from '../services/osrs';
import { FlipSettings, PlayerStats, StrategyType } from '../types';
import { Activity } from 'lucide-react';

const HighAlchemyPage: React.FC = () => {
    const { search, data, error, loading, isRefreshing, lastUpdated, isBusy } = useMarketAnalysis();
    const [playerStats, setPlayerStats] = useState<PlayerStats | null>(null);
    const [statsError, setStatsError] = useState<string | null>(null);

    const handleSearch = (settings: FlipSettings) => {
        const username = settings.username?.trim();
        setStatsError(null);
        if (!username) {
            setPlayerStats(null);
        } else {
            // Magic level and XP for the leveling estimates; optional, so failures don't block results
            getPlayerStats(username)
                .then(setPlayerStats)
                .catch(err => {
                    setPlayerStats(null);
                    setStatsError(err.message || "Could not load player stats.");
                });
        }
        search(settings);
    };

    return (
        <div className="animate-fade-in w-full max-w-7xl mx-auto">
            <div className="mb-6 text-center">
                <h2 className="text-3xl font-fantasy text-purple-400 mb-2">High Alchemy Calculator</h2>
                <p className="text-gray-400 text-sm">Find the best items to alch for profit and magic XP.</p>
            </div>

            <FlipForm
                onSearch={handleSearch}
                isLoading={loading || isRefreshing}
                hideStrategySelector={true}
                initialStrategy={StrategyType.HIGH_ALCH}
            />

            {error && (
                <div className="bg-red-900/50 border border-red-500 text-red-200 p-4 rounded-lg text-center animate-pulse mb-8">
                    <p className="font-bold">Market Analysis Failed</p>
                    <p className="text-sm">{error}</p>
                </div>
            )}

            {statsError && (
                <div className="bg-yellow-900/30 border border-yellow-600/60 text-yellow-200 p-3 rounded-lg text-center text-sm mb-6">
                    XP estimates unavailable: {statsError}
                </div>
            )}

            {/* Initial Loading State */}
            {loading && !data && (
                <div className="text-center py-20 animate-pulse">
                    <Activity className="w-16 h-16 text-purple-500 mx-auto mb-4 animate-bounce" />
                    <h3 className="text-xl font-fantasy text-purple-400">Finding Alchables...</h3>
                    <p className="text-gray-500 text-sm mt-2">Checking Nature Rune prices and GE margins</p>
                </div>
            )}

            {data && (
                <ResultsDisplay
                    data={data}
                    strategy={StrategyType.HIGH_ALCH}
                    isRefreshing={isBusy}
                    autoRefresh={true}
                    lastUpdated={lastUpdated}
                    playerStats={playerStats}
                />
            )}
        </div>
    );
};

export default HighAlchemyPage;
