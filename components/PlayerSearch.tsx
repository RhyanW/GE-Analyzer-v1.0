import React from 'react';
import { Loader2, Search, User } from 'lucide-react';

interface PlayerSearchProps {
    username: string;
    onChange: (value: string) => void;
    onSubmit: (username: string) => void;
    loading: boolean;
}

/** Username lookup bar shared by the player-based pages. */
const PlayerSearch: React.FC<PlayerSearchProps> = ({ username, onChange, onSubmit, loading }) => (
    <form
        onSubmit={(e) => { e.preventDefault(); onSubmit(username); }}
        className="panel trim-gold mb-8 flex flex-col gap-3 p-4 sm:flex-row sm:items-center animate-fade-in-up"
        role="search"
    >
        <div className="relative flex-1">
            <User className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${loading ? 'text-osrs-gold animate-pulse' : 'text-gray-500'}`} />
            <input
                type="text"
                value={username}
                onChange={(e) => onChange(e.target.value)}
                placeholder="Enter OSRS Username..."
                aria-label="OSRS username"
                className="input pl-10"
                disabled={loading}
                autoComplete="off"
                spellCheck={false}
            />
        </div>
        <button type="submit" disabled={loading || !username.trim()} className="btn-primary sm:w-40">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {loading ? 'Looking up…' : 'Look up'}
        </button>
    </form>
);

export default PlayerSearch;
