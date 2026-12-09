import React from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatK } from './format';

export type TimeRange = 'All' | 'Year' | 'Quarter' | 'Month' | 'Week' | 'Day' | '12h' | '6h' | '2h' | '1h' | '30m';
export const TIME_RANGES: readonly TimeRange[] = ['All', 'Year', 'Quarter', 'Month', 'Week', 'Day', '12h', '6h', '2h', '1h', '30m'];

export interface ChartPoint {
  timestamp: number;
  avgHighPrice: number | null;
  avgLowPrice: number | null;
  highPriceVolume: number;
  lowPriceVolume: number;
  volume: number;
}

const GOLD = '#e8b642';
const BLUE = '#60aaeb';
const GRID = '#3d3428';
const MUTED = '#8a7e69';

const SHORT_RANGES: TimeRange[] = ['2h', '6h', '12h', 'Day'];
const tickLabel = (range: TimeRange, compact: boolean) => (unixTime: number) => {
  const date = new Date(unixTime * 1000);
  if (SHORT_RANGES.includes(range)) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return date.toLocaleDateString(undefined, compact ? { month: 'numeric', day: 'numeric' } : { month: 'short', day: 'numeric' });
};

const PriceTooltip = ({ active, payload, label, large }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as ChartPoint;
  return (
    <div className={`bg-osrs-panel/95 border border-osrs-border-strong rounded-lg p-2.5 text-osrs-text shadow-2xl backdrop-blur ${large ? 'text-[10px] md:text-sm min-w-[150px]' : 'text-xs'}`}>
      <p className="font-bold mb-1 border-b border-gray-700 pb-1">{new Date(Number(label) * 1000).toLocaleString()}</p>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-2 text-gray-300"><span className="h-2 w-2 rounded-full" style={{ background: GOLD }} /> Offer (high)</span>
        <span className="font-mono">{d.avgHighPrice?.toLocaleString() ?? '–'}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-2 text-gray-300"><span className="h-2 w-2 rounded-full" style={{ background: BLUE }} /> Request (low)</span>
        <span className="font-mono">{d.avgLowPrice?.toLocaleString() ?? '–'}</span>
      </div>
    </div>
  );
};

interface ChartProps {
  data: ChartPoint[];
  syncId: string;
  yDomain: Array<number | string>;
  showDots: boolean;
  guidePrice?: number;
  /** Bigger, bolder lines for the inline chart; thinner for the full-screen one */
  large?: boolean;
}

/** High and low price lines over time. */
export const PriceChart: React.FC<ChartProps> = ({ data, syncId, yDomain, showDots, guidePrice, large }) => {
  const width = large ? 3 : 2;
  const r = large ? 4 : 3;
  return (
    <ResponsiveContainer width="100%" height="100%" debounce={100}>
      <ComposedChart data={data} syncId={syncId} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} opacity={0.5} />
        <XAxis dataKey="timestamp" type="number" domain={['dataMin', 'dataMax']} hide />
        <YAxis yAxisId="price" domain={yDomain as any} stroke={GOLD} fontSize={10} tickFormatter={formatK} orientation="right" width={45} tick={{ fill: '#9ca3af' }} />
        <Tooltip content={<PriceTooltip large={!large} />} />
        <Line yAxisId="price" type="monotone" dataKey="avgHighPrice" name="Offer" stroke={GOLD} strokeWidth={width}
          dot={showDots ? { r, fill: GOLD, strokeWidth: 0 } : false} activeDot={{ r: r + 2, fill: GOLD, stroke: '#fff', strokeWidth: 2 }}
          connectNulls isAnimationActive={false} />
        <Line yAxisId="price" type="monotone" dataKey="avgLowPrice" name="Request" stroke={BLUE} strokeWidth={width}
          dot={showDots ? { r, fill: BLUE, strokeWidth: 0 } : false} activeDot={{ r: r + 2, fill: BLUE, stroke: '#fff', strokeWidth: 2 }}
          connectNulls isAnimationActive={false} />
        {guidePrice ? <ReferenceLine yAxisId="price" y={guidePrice} stroke={MUTED} strokeDasharray="3 3" /> : null}
      </ComposedChart>
    </ResponsiveContainer>
  );
};

/** Buy and sell volume bars, sharing the price chart's time axis. */
export const VolumeChart: React.FC<{ data: ChartPoint[]; syncId: string; range: TimeRange; compactTicks?: boolean }> = ({ data, syncId, range, compactTicks }) => (
  <ResponsiveContainer width="100%" height="100%" debounce={100}>
    <ComposedChart data={data} syncId={syncId} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} opacity={0.5} />
      <XAxis dataKey="timestamp" type="number" domain={['dataMin', 'dataMax']} tickFormatter={tickLabel(range, !!compactTicks)} stroke={MUTED} fontSize={compactTicks ? 9 : 10} />
      <YAxis yAxisId="volume" domain={[0, 'auto']} orientation="right" stroke={MUTED} fontSize={compactTicks ? 9 : 10} tickFormatter={formatK} width={45} />
      <Tooltip
        contentStyle={{ backgroundColor: '#1c1813', border: '1px solid #594b37', borderRadius: 8, color: '#eee5d2', fontSize: '12px' }}
        labelFormatter={(t) => new Date(Number(t) * 1000).toLocaleString()}
        formatter={(value: number, name: string) => [value.toLocaleString(), name]}
      />
      <Bar yAxisId="volume" dataKey="highPriceVolume" name="Buy volume" stackId="a" fill={GOLD} opacity={0.8} isAnimationActive={false} />
      <Bar yAxisId="volume" dataKey="lowPriceVolume" name="Sell volume" stackId="a" fill={BLUE} opacity={0.8} isAnimationActive={false} />
    </ComposedChart>
  </ResponsiveContainer>
);

/** Range picker shared by the inline and full-screen charts. */
export const RangePicker: React.FC<{ value: TimeRange; onChange: (r: TimeRange) => void; large?: boolean }> = ({ value, onChange, large }) => (
  <div className="flex flex-wrap gap-0.5 bg-osrs-bg/70 rounded-lg p-1 border border-osrs-border" role="group" aria-label="Time range">
    {TIME_RANGES.map(range => (
      <button
        key={range}
        type="button"
        onClick={() => onChange(range)}
        aria-pressed={value === range}
        className={`${large ? 'px-2 md:px-3 text-[10px] md:text-xs' : 'px-3 text-[10px]'} py-1 font-bold rounded whitespace-nowrap transition-colors ${value === range ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:text-osrs-text'}`}
      >
        {range}
      </button>
    ))}
  </div>
);
