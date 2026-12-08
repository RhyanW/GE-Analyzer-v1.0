
/**
 * Parses a string representation of GP into a number.
 * Supports suffixes: k (thousand), m (million), b (billion).
 * Case insensitive.
 * Examples: "10m" -> 10000000, "1.5b" -> 1500000000, "100k" -> 100000.
 */
export const parseGP = (value: string): number => {
    if (!value) return 0;

    // Remove non-alphanumeric characters except dot
    const cleanValue = value.toLowerCase().replace(/[^0-9a-z.]/g, '');

    let multiplier = 1;
    if (cleanValue.endsWith('b')) {
        multiplier = 1000000000;
    } else if (cleanValue.endsWith('m')) {
        multiplier = 1000000;
    } else if (cleanValue.endsWith('k')) {
        multiplier = 1000;
    }

    const numericPart = parseFloat(cleanValue.replace(/[kmb]/g, ''));

    if (isNaN(numericPart)) return 0;

    return Math.floor(numericPart * multiplier);
};

/**
 * Formats a number into a readable GP string with suffixes.
 * Examples: 10000000 -> "10M", 1500 -> "1.5K" (optional)
 * Currently just uses standard locale string for display as requested elsewhere,
 * but can be expanded.
 */
export const formatGP = (value: number): string => {
    return value.toLocaleString();
};

/** Compact amounts: 1.2K, 3.4M, 1.25B. Keeps the sign. */
export const formatCompact = (value: number): string => {
    if (!Number.isFinite(value)) return '–';
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1e9) return sign + +(abs / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return sign + +(abs / 1e6).toFixed(abs >= 1e8 ? 0 : 1) + 'M';
    if (abs >= 1e4) return sign + +(abs / 1e3).toFixed(1) + 'K';
    return sign + Math.round(abs).toLocaleString();
};

/**
 * Axis tick formatter that keeps enough precision to tell ticks apart when the values
 * barely change (e.g. 4,612,000,000 vs 4,613,500,000 would both read "4.6B" otherwise).
 */
export const axisFormatter = (values: number[]) => {
    const finite = values.filter(Number.isFinite);
    const max = Math.max(...finite.map(Math.abs), 0);
    const span = finite.length ? Math.max(...finite) - Math.min(...finite) : 0;
    if (!max || span === 0 || span / max > 0.05) return formatCompact;
    const unit = max >= 1e9 ? 1e9 : max >= 1e6 ? 1e6 : max >= 1e3 ? 1e3 : 1;
    const suffix = unit === 1e9 ? 'B' : unit === 1e6 ? 'M' : unit === 1e3 ? 'K' : '';
    const digits = Math.min(6, Math.max(1, Math.ceil(-Math.log10(span / unit / 4))));
    return (v: number) => `${(v / unit).toFixed(digits)}${suffix}`;
};

/** A fraction as a percentage: 0.123 -> "+12.3%". */
export const formatPct = (fraction: number, digits = 1, signed = true): string =>
    `${signed && fraction > 0 ? '+' : ''}${(fraction * 100).toFixed(digits)}%`;

/** Hours as "3d 4h", "5h 20m" or "45m". */
export const formatHours = (hours: number): string => {
    if (!Number.isFinite(hours)) return '–';
    const mins = Math.round(hours * 60);
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    if (h < 48) return `${h}h ${mins % 60}m`;
    return `${Math.floor(h / 24)}d ${h % 24}h`;
};
