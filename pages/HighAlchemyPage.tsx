import React, { useState } from 'react';
import FlipForm from '../components/FlipForm';
import ResultsDisplay from '../components/ResultsDisplay';
import PageHeader from '../components/PageHeader';
import { LoadingState, Notice } from '../components/ui';
import { useMarketAnalysis } from '../hooks/useMarketAnalysis';
import { getPlayerStats } from '../services/osrs';
import { toolForPath } from '../config/tools';
import { FlipSettings, PlayerStats, StrategyType } from '../types';

const HighAlchemyPage: React.FC = () => {
    const { search, data, error, loading, isRefreshing, lastUpdated, isBusy, historyLoading, settings } = useMarketAnalysis();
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
        <div>
            <PageHeader tool={toolForPath('/alchemy')!} />

            <FlipForm
                onSearch={handleSearch}
                isLoading={loading || isRefreshing}
                hideStrategySelector={true}
                initialStrategy={StrategyType.HIGH_ALCH}
            />

            {error && (
                <Notice tone="error" title="Market analysis failed" className="mb-8">{error}</Notice>
            )}

            {statsError && (
                <Notice tone="warning" title="XP estimates unavailable" className="mb-6">{statsError}</Notice>
            )}

            {loading && !data && (
                <LoadingState title="Finding alchables" subtitle="Checking nature rune prices and alch values" accent="text-osrs-magic" />
            )}

            {data && (
                <ResultsDisplay
                    data={data}
                    strategy={StrategyType.HIGH_ALCH}
                    isRefreshing={isBusy}
                    autoRefresh={true}
                    lastUpdated={lastUpdated}
                    historyLoading={historyLoading}
                    budget={settings?.budget}
                    playerStats={playerStats}
                />
            )}
        </div>
    );
};

export default HighAlchemyPage;
