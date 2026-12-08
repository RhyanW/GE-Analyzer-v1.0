import React from 'react';
import FlipForm from '../components/FlipForm';
import ResultsDisplay from '../components/ResultsDisplay';
import { useMarketAnalysis } from '../hooks/useMarketAnalysis';
import { StrategyType } from '../types';
import { Activity } from 'lucide-react';

const GEFlipperPage: React.FC = () => {
    const { search, data, error, loading, isRefreshing, lastUpdated, isBusy } = useMarketAnalysis();

    return (
        <div className="animate-fade-in w-full max-w-7xl mx-auto">
            <div className="mb-6 text-center">
                <h2 className="text-3xl font-fantasy text-osrs-gold mb-2">Grand Exchange Flipper</h2>
                <p className="text-gray-400 text-sm">Automated market analysis and margin checking.</p>
            </div>

            <FlipForm
                onSearch={search}
                isLoading={loading || isRefreshing}
                hideStrategySelector={true}
                initialStrategy={StrategyType.FLIPPING}
            />

            {error && (
                <div className="bg-red-900/50 border border-red-500 text-red-200 p-4 rounded-lg text-center animate-pulse mb-8">
                    <p className="font-bold">Market Analysis Failed</p>
                    <p className="text-sm">{error}</p>
                </div>
            )}

            {/* Initial Loading State */}
            {loading && !data && (
                <div className="text-center py-20 animate-pulse">
                    <Activity className="w-16 h-16 text-osrs-gold mx-auto mb-4 animate-bounce" />
                    <h3 className="text-xl font-fantasy text-osrs-gold">Scanning Markets...</h3>
                    <p className="text-gray-500 text-sm mt-2">Analyzing 3,000+ Items from Wiki API</p>
                </div>
            )}

            {data && (
                <ResultsDisplay
                    data={data}
                    strategy={StrategyType.FLIPPING}
                    isRefreshing={isBusy}
                    autoRefresh={true}
                    lastUpdated={lastUpdated}
                    playerStats={null}
                />
            )}
        </div>
    );
};

export default GEFlipperPage;
