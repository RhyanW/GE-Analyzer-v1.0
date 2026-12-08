import React, { useState, useEffect } from 'react';
import { PlayerStats } from '../types';
import { getPlayerStats } from '../services/osrs';
import { fetchLatestPrices } from '../services/market';
import PlayerStatsDisplay from '../components/PlayerStatsDisplay';
import { UserSearch } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PlayerSearch from '../components/PlayerSearch';
import { EmptyState, LoadingState, Notice } from '../components/ui';
import { toolForPath } from '../config/tools';

const SkillAnalyzerPage: React.FC = () => {
    const [username, setUsername] = useState('');
    const [loading, setLoading] = useState(false);
    const [stats, setStats] = useState<PlayerStats | null>(null);
    const [prices, setPrices] = useState<any>(null);
    const [prevUsername, setPrevUsername] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Persist username and fetch prices
    useEffect(() => {
        const savedUser = localStorage.getItem('osrs_username');
        if (savedUser) {
            setUsername(savedUser);
            handleFetchStats(savedUser);
        }

        // Fetch prices for the calculator
        fetchLatestPrices().then(data => setPrices(data.data)).catch(err => console.error("Calc prices error:", err));
    }, []);

    const handleFetchStats = async (userToFetch: string) => {
        if (!userToFetch.trim()) return;

        setLoading(true);
        setError(null);
        setStats(null); // Clear previous stats while fetching

        try {
            const data = await getPlayerStats(userToFetch);
            setStats(data);
            setPrevUsername(userToFetch);
            localStorage.setItem('osrs_username', userToFetch);
        } catch (err: any) {
            console.error("Stats fetch error:", err);
            setError(err.message || "Failed to fetch player stats. Ensure the username is correct and the Highscores API is online.");
        } finally {
            setLoading(false);
        }
    };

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
                    <PlayerStatsDisplay stats={stats} username={prevUsername} prices={prices} />
                </div>
            )}
        </div>
    );
};

export default SkillAnalyzerPage;
