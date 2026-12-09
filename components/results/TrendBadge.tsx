import React from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';

const TREND_STYLES = {
  UP: { icon: TrendingUp, cls: 'bg-osrs-green/10 text-osrs-green', text: 'text-osrs-green', label: 'Rising' },
  DOWN: { icon: TrendingDown, cls: 'bg-osrs-red/10 text-osrs-red', text: 'text-osrs-red', label: 'Falling' },
  STABLE: { icon: Minus, cls: 'bg-white/5 text-gray-400', text: 'text-gray-400', label: 'Stable' },
} as const;

/** Price trend versus the 24h average. */
const TrendBadge = ({ trend, compact = false }: { trend?: 'UP' | 'DOWN' | 'STABLE'; compact?: boolean }) => {
  if (!trend) return null;
  const style = TREND_STYLES[trend];
  if (compact) {
    return (
      <span className={`inline-flex items-center gap-1 text-[11px] ${style.text}`}>
        <style.icon className="h-3 w-3" aria-hidden /> {style.label}
      </span>
    );
  }
  return (
    <span className={`badge ${style.cls}`} title="Current price versus the 24h average">
      <style.icon className="h-3 w-3" aria-hidden /> {style.label}
    </span>
  );
};

export default TrendBadge;
