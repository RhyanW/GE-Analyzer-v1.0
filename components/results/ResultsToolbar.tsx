import React from 'react';
import { Clock, LayoutGrid, List, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { PlayerStats } from '../../types';

export type ViewMode = 'grid' | 'list';

interface Props {
  summary: string;
  isAlch: boolean;
  isRefreshing: boolean;
  autoRefresh: boolean;
  lastUpdated?: Date | null;
  historyLoading: boolean;
  playerStats?: PlayerStats | null;
  viewMode: ViewMode;
  onViewMode: (m: ViewMode) => void;
}

/** Summary line, freshness and the card/table switch above the results. */
const ResultsToolbar: React.FC<Props> = ({ summary, isAlch, isRefreshing, autoRefresh, lastUpdated, historyLoading, playerStats, viewMode, onViewMode }) => {
  const accentText = isAlch ? 'text-osrs-magic' : 'text-osrs-gold';
  return (
    <div className="panel flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:p-5">
      <div className="min-w-0">
        <p className="text-sm text-gray-300">{summary}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500" aria-live="polite">
          {isRefreshing ? (
            <span className={`flex items-center gap-1.5 font-semibold ${accentText}`}><Loader2 className="h-3.5 w-3.5 animate-spin" /> Refreshing prices…</span>
          ) : (
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" /> Updated <span className="font-mono text-gray-300">{lastUpdated ? lastUpdated.toLocaleTimeString() : 'just now'}</span>
            </span>
          )}
          {autoRefresh && <span className="flex items-center gap-1.5"><RefreshCw className="h-3.5 w-3.5" /> Auto-refresh every 5 min</span>}
          {historyLoading && <span className="flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading 12-month history…</span>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {playerStats && isAlch && (
          <div className="flex items-center gap-2 rounded-full border border-osrs-magic/40 bg-osrs-magic/10 px-3 py-1.5 text-sm" title={`Current Magic XP: ${playerStats.magic.xp.toLocaleString()}`}>
            <Sparkles className="h-4 w-4 text-osrs-magic" />
            <span className="font-semibold text-osrs-text">Lvl {playerStats.magic.level}</span>
            <span className="text-gray-400">Magic</span>
          </div>
        )}
        <div className="segmented !p-0.5" role="group" aria-label="Results view">
          <button type="button" onClick={() => onViewMode('grid')} className={`!px-2.5 ${viewMode === 'grid' ? 'is-active' : ''}`} aria-label="Card view" aria-pressed={viewMode === 'grid'}>
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => onViewMode('list')} className={`!px-2.5 ${viewMode === 'list' ? 'is-active' : ''}`} aria-label="Table view" aria-pressed={viewMode === 'list'}>
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResultsToolbar;
