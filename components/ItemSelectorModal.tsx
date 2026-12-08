import React, { useState, useEffect } from 'react';
import { Search, X } from 'lucide-react';
import { EquipableItem } from '../types';
import { searchItems } from '../services/bis';
import { PlayerStats } from '../services/osrs';

interface ItemSelectorModalProps {
    isOpen: boolean;
    onClose: () => void;
    slot: string;
    onSelect: (item: EquipableItem) => void;
    playerStats: PlayerStats | null;
    isMembers: boolean;
    unlockedItems: number[];
}

const ItemSelectorModal: React.FC<ItemSelectorModalProps> = ({ isOpen, onClose, slot, onSelect, playerStats, isMembers, unlockedItems }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<EquipableItem[]>([]);

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            // Load initial suggestions (e.g. top items for slot) or just empty
            searchItems(slot, '', playerStats, isMembers, unlockedItems).then(items => setResults(items.slice(0, 20)));
        }
    }, [isOpen, slot]);

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            if (isOpen) {
                searchItems(slot, query, playerStats, isMembers, unlockedItems).then(items => setResults(items));
            }
        }, 300); // Debounce
        return () => clearTimeout(timeoutId);
    }, [query, isOpen, slot]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
            <div className="panel trim-gold shadow-2xl w-full max-w-md flex flex-col max-h-[80vh] animate-in">
                {/* Header */}
                <div className="p-4 border-b border-osrs-border flex justify-between items-center">
                    <h3 className="section-title">
                        Select {slot}
                    </h3>
                    <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-white/5 hover:text-osrs-text transition-colors">
                        <X size={20} />
                    </button>
                </div>

                {/* Search */}
                <div className="p-4 border-b border-osrs-border">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                        <input
                            type="text"
                            placeholder={`Search ${slot}...`}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            className="input pl-10"
                            autoFocus
                        />
                    </div>
                </div>

                {/* Results List */}
                <div className="flex-1 overflow-y-auto p-2 custom-scrollbar space-y-1">
                    {results.length === 0 ? (
                        <div className="text-center text-sm text-gray-500 py-8">No items found</div>
                    ) : (
                        results.map((item) => (
                            <button
                                key={item.id}
                                onClick={() => onSelect(item)}
                                className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-osrs-gold/10 transition-colors text-left group"
                            >
                                <div className="w-9 h-9 bg-osrs-bg rounded-lg border border-osrs-border flex items-center justify-center shrink-0 p-0.5">
                                    <img src={item.icon} alt="" className="w-full h-full object-contain" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium text-gray-200 group-hover:text-osrs-gold truncate">
                                        {item.name}
                                    </div>
                                    <div className="text-xs text-osrs-gold/80 font-mono">
                                        {item.wiki_price?.toLocaleString() ?? 'Unknown'} gp
                                    </div>
                                </div>
                                {/* Relevant stats preview? Maybe later */}
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};

export default ItemSelectorModal;
