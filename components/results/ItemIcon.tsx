import React, { useMemo, useState } from 'react';
import { Box } from 'lucide-react';

/**
 * Item icon: the RuneLite cache by id first (most reliable), then the Wiki image by name,
 * then a placeholder box.
 */
const ItemIcon = ({ name, id, size = 'sm' }: { name: string; id?: number; size?: 'sm' | 'lg' }) => {
  const [error, setError] = useState(false);
  const [useWiki, setUseWiki] = useState(false);

  const imageUrl = useMemo(() => {
    if (id && !useWiki) return `https://static.runelite.net/cache/item/icon/${id}.png`;
    const clean = name.trim();
    const filename = (clean.charAt(0).toUpperCase() + clean.slice(1)).replace(/\s+/g, '_');
    return `https://oldschool.runescape.wiki/images/${filename}.png`;
  }, [name, id, useWiki]);

  const sizeClass = size === 'lg' ? 'w-16 h-16' : 'w-8 h-8';

  if (error) {
    return (
      <div className={`${sizeClass} bg-black/30 rounded border border-osrs-border/50 flex items-center justify-center flex-shrink-0`}>
        <Box className={size === 'lg' ? 'w-8 h-8 text-gray-600' : 'w-4 h-4 text-gray-600'} />
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt=""
      className={`${sizeClass} object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)] flex-shrink-0`}
      onError={() => (!useWiki && id ? setUseWiki(true) : setError(true))}
      loading="lazy"
    />
  );
};

export default ItemIcon;
