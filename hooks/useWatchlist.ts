import { useSyncExternalStore } from 'react';
import { getWatchlist, subscribeWatchlist, WatchItem } from '../services/watchlist';

/** The watchlist, kept up to date across components and tabs. */
export const useWatchlist = (): WatchItem[] => useSyncExternalStore(subscribeWatchlist, getWatchlist, getWatchlist);
