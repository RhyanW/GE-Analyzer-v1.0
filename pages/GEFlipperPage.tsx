import React from 'react';
import FlipForm from '../components/FlipForm';
import ResultsDisplay from '../components/ResultsDisplay';
import PageHeader from '../components/PageHeader';
import { LoadingState, Notice } from '../components/ui';
import { useMarketAnalysis } from '../hooks/useMarketAnalysis';
import { toolForPath } from '../config/tools';
import { StrategyType } from '../types';

const GEFlipperPage: React.FC = () => {
    const { search, data, error, loading, isRefreshing, lastUpdated, isBusy, historyLoading, settings } = useMarketAnalysis();

    return (
        <div>
            <PageHeader tool={toolForPath('/flipper')!} />

            <FlipForm
                onSearch={search}
                isLoading={loading || isRefreshing}
                hideStrategySelector={true}
                initialStrategy={StrategyType.FLIPPING}
            />

            {error && (
                <Notice tone="error" title="Market analysis failed" className="mb-8">{error}</Notice>
            )}

            {loading && !data && (
                <LoadingState title="Scanning the Grand Exchange" subtitle="Checking margins and volume on 4,000+ items" />
            )}

            {data && (
                <ResultsDisplay
                    data={data}
                    strategy={StrategyType.FLIPPING}
                    isRefreshing={isBusy}
                    autoRefresh={true}
                    lastUpdated={lastUpdated}
                    historyLoading={historyLoading}
                    budget={settings?.budget}
                    playerStats={null}
                />
            )}
        </div>
    );
};

export default GEFlipperPage;
