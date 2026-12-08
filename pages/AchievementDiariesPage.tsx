import React, { useState, useEffect } from 'react';
import { PlayerStats } from '../types';
import { getPlayerStats } from '../services/osrs';
import { achievementDiaries, checkSkillRequirements, RegionDiary } from '../utils/achievementDiaries';
import { CheckCircle2, ChevronDown, Circle, UserSearch } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PlayerSearch from '../components/PlayerSearch';
import { EmptyState, LoadingState, Notice } from '../components/ui';
import { toolForPath } from '../config/tools';

// Tier colours follow the in-game diary: easy → elite
const TIER_STYLES: Record<string, { text: string; dot: string }> = {
    easy: { text: 'text-osrs-green', dot: 'bg-osrs-green' },
    medium: { text: 'text-osrs-blue', dot: 'bg-osrs-blue' },
    hard: { text: 'text-osrs-magic', dot: 'bg-osrs-magic' },
    elite: { text: 'text-osrs-gold', dot: 'bg-osrs-gold' },
};

const DiaryTierRow: React.FC<{ tierReq: any; stats: any }> = ({ tierReq, stats }) => {
    const { meets } = checkSkillRequirements(stats, tierReq.skills);
    const [isExpanded, setIsExpanded] = useState(false);
    const style = TIER_STYLES[tierReq.tier.toLowerCase()] ?? TIER_STYLES.easy;
    const skills = Object.entries(tierReq.skills) as Array<[string, number]>;
    const missingCount = skills.filter(([skill, lvl]) => (stats[skill]?.level || 1) < lvl).length;

    return (
        <div className="rounded-lg border border-osrs-border bg-osrs-bg/40">
            <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
                aria-expanded={isExpanded}
            >
                <span className="flex items-center gap-2.5">
                    <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                    <span className={`text-sm font-semibold ${style.text}`}>{tierReq.tier}</span>
                </span>
                <span className="flex items-center gap-2 text-xs">
                    {meets ? (
                        <span className="flex items-center gap-1 font-medium text-osrs-green"><CheckCircle2 className="h-4 w-4" /> Ready</span>
                    ) : (
                        <span className="text-gray-500">{missingCount} skill{missingCount === 1 ? '' : 's'} short</span>
                    )}
                    <ChevronDown className={`h-4 w-4 text-gray-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                </span>
            </button>

            {isExpanded && (
                <div className="grid grid-cols-2 gap-1.5 border-t border-osrs-border px-3 py-3 animate-fade-in">
                    {skills.length === 0 && <p className="col-span-2 text-xs text-gray-500">No skill requirements.</p>}
                    {skills.map(([skill, reqLevel]) => {
                        const playerLvl = stats[skill]?.level || 1;
                        const met = playerLvl >= reqLevel;
                        return (
                            <div key={skill} className={`flex items-center justify-between rounded-md px-2 py-1.5 text-xs ${met ? 'bg-osrs-green/5' : 'bg-osrs-red/10'}`}>
                                <span className="truncate capitalize text-gray-300">{skill}</span>
                                <span className="font-mono">
                                    <span className={met ? 'text-osrs-green' : 'text-osrs-red'}>{playerLvl}</span>
                                    <span className="text-gray-600"> / {reqLevel}</span>
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const RegionCard: React.FC<{ diary: RegionDiary; stats: any }> = ({ diary, stats }) => {
    const met = diary.tiers.filter(t => checkSkillRequirements(stats, t.skills).meets).length;
    const pct = (met / diary.tiers.length) * 100;
    const complete = met === diary.tiers.length;

    return (
        <div className={`panel flex flex-col overflow-hidden ${complete ? 'border-osrs-gold/40' : ''}`}>
            <div className="border-b border-osrs-border px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                    <h3 className="font-fantasy text-lg font-semibold tracking-wide text-osrs-text">{diary.region}</h3>
                    <span className={`font-mono text-xs ${complete ? 'text-osrs-gold' : 'text-gray-500'}`}>{met}/{diary.tiers.length}</span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-osrs-bg">
                    <div className="h-full rounded-full bg-gradient-to-r from-osrs-gold to-osrs-gold-light transition-all duration-700" style={{ width: `${pct}%` }} />
                </div>
            </div>
            <div className="flex flex-1 flex-col gap-2 p-3">
                {diary.tiers.map(tierReq => (
                    <DiaryTierRow key={tierReq.tier} tierReq={tierReq} stats={stats} />
                ))}
            </div>
        </div>
    );
};

const AchievementDiariesPage: React.FC = () => {
    const [username, setUsername] = useState('');
    const [loading, setLoading] = useState(false);
    const [stats, setStats] = useState<PlayerStats | null>(null);
    const [prevUsername, setPrevUsername] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const savedUser = localStorage.getItem('osrs_username');
        if (savedUser) {
            setUsername(savedUser);
            handleFetchStats(savedUser);
        }
    }, []);

    const handleFetchStats = async (userToFetch: string) => {
        if (!userToFetch.trim()) return;

        setLoading(true);
        setError(null);
        setStats(null);

        try {
            const data = await getPlayerStats(userToFetch);
            setStats(data);
            setPrevUsername(userToFetch);
            localStorage.setItem('osrs_username', userToFetch);
        } catch (err: any) {
            console.error("Stats fetch error:", err);
            setError(err.message || "Failed to fetch player stats. Ensure the username is correct.");
        } finally {
            setLoading(false);
        }
    };

    const totals = stats
        ? achievementDiaries.reduce(
            (acc, d) => {
                d.tiers.forEach(t => { acc.total++; if (checkSkillRequirements(stats, t.skills).meets) acc.met++; });
                return acc;
            },
            { met: 0, total: 0 }
        )
        : null;

    return (
        <div>
            <PageHeader tool={toolForPath('/diaries')!} />

            <PlayerSearch username={username} onChange={setUsername} onSubmit={handleFetchStats} loading={loading} />

            {error && <Notice tone="error" title="Couldn't load stats" className="mb-8">{error}</Notice>}

            {loading && !stats && (
                <LoadingState title="Consulting the hiscores" subtitle="Checking your levels against every diary" accent="text-osrs-green" />
            )}

            {!loading && !stats && !error && (
                <EmptyState icon={UserSearch} title="Check your diary progress">
                    Enter a username to see which diary tiers your skills already qualify for.
                </EmptyState>
            )}

            {stats && prevUsername && totals && (
                <div className="animate-fade-in-up">
                    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="text-sm text-gray-400">Skill requirements for</p>
                            <p className="font-fantasy text-2xl font-semibold tracking-wide text-osrs-gold">{prevUsername}</p>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-gray-500">
                            <span><span className="font-mono text-lg font-semibold text-osrs-text">{totals.met}</span> / {totals.total} tiers ready</span>
                            <span className="hidden items-center gap-3 sm:flex">
                                {Object.entries(TIER_STYLES).map(([tier, s]) => (
                                    <span key={tier} className="flex items-center gap-1 capitalize"><Circle className={`h-2 w-2 fill-current ${s.text}`} />{tier}</span>
                                ))}
                            </span>
                        </div>
                    </div>
                    <p className="mb-4 text-xs text-gray-500">Only skill levels are checked. Quest and other requirements aren't included.</p>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {achievementDiaries.map((diary: RegionDiary) => (
                            <RegionCard key={diary.region} diary={diary} stats={stats} />
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default AchievementDiariesPage;
