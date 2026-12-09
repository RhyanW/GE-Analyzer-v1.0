/** Number formatting used across the results views. */

export const formatK = (num: number) => {
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1e9) return sign + +(abs / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return sign + +(abs / 1e6).toFixed(1) + 'M';
  if (abs >= 1e3) return sign + +(abs / 1e3).toFixed(1) + 'K';
  return sign + Math.round(abs).toString();
};

export const profitClass = (n: number) => (n < 0 ? 'text-osrs-red' : 'text-osrs-green');
export const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString()}`;
export const limitText = (limit: number) => (limit === -1 ? '∞' : limit ? limit.toLocaleString() : '?');
export const HISTORY_TONE = { good: 'text-osrs-green', bad: 'text-osrs-red', neutral: 'text-gray-400' } as const;
