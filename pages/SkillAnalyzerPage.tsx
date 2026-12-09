import React from 'react';
import { getPlayerStats } from '../services/osrs';
import { usePlayerLookup } from '../hooks/usePlayerLookup';
import { useLatestPrices } from '../hooks/useDataStatus';
import PlayerStatsDisplay from '../components/PlayerStatsDisplay';
import { UserSearch } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PlayerSearch from '../components/PlayerSearch';
import { EmptyState, LoadingState, Notice } from '../components/ui';
import { toolForPath } from '../config/tools';

const SkillAnalyzerPage: React.FC = () => {
    const lookup = usePlayerLookup(getPlayerStats);
    const prices = useLatestPrices();
    const { username, setUsername, loading, error } = lookup;
    const stats = lookup.data;
    const prevUsername = lookup.player;
    const handleFetchStats = lookup.lookup;

    return (
        <div>
            <PageHeader tool={toolForPath('/skills')!} />

            <PlayerSearch username={username} onChange={setUsername} onSubmit={handleFetchStats} loading={loading} />

            {error && (
                <Notice tone="error" title="Couldn't load stats" className="mb-8">{error}</Notice>
            )}

            {loading && !stats && (
                <LoadingState title="Consulting the hiscores" subtitle="Fetching levels and XP" accent="text-osrs-blue" />
            )}

            {!loading && !stats && !error && (
                <EmptyState icon={UserSearch} title="Look up a player">
                    Enter a username to see levels, XP, combat level and time to your goals.
                </EmptyState>
            )}

            {stats && prevUsername && (
                <div className="animate-fade-in-up">
                    <PlayerStatsDisplay stats={stats} username={prevUsername} prices={prices ?? undefined} />
                </div>
            )}
        </div>
    );
};

export default SkillAnalyzerPage;
