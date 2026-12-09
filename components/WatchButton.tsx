import React from 'react';
import { Star } from 'lucide-react';
import { useWatchlist } from '../hooks/useWatchlist';
import { toggleWatch } from '../services/watchlist';

/** Star that adds an item to, or removes it from, the home page watchlist. */
const WatchButton: React.FC<{ item: { id: number; name: string }; className?: string; withLabel?: boolean }> = ({ item, className, withLabel }) => {
    const watched = useWatchlist().some(w => w.id === item.id);
    const label = watched ? `Remove ${item.name} from watchlist` : `Add ${item.name} to watchlist`;
    return (
        <button
            type="button"
            onClick={e => { e.stopPropagation(); toggleWatch(item); }}
            aria-pressed={watched}
            aria-label={label}
            title={watched ? 'On your watchlist' : 'Add to watchlist'}
            className={className ?? `rounded-md p-1.5 transition-colors ${watched ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:bg-white/5 hover:text-osrs-gold'}`}
        >
            <Star className={`h-4 w-4 ${watched ? 'fill-current' : ''}`} />
            {withLabel && (watched ? 'Watching' : 'Watch')}
        </button>
    );
};

export default WatchButton;
