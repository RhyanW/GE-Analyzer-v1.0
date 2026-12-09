import React from 'react';
import { AlertTriangle, Info, Loader2, LucideIcon, XCircle } from 'lucide-react';

type NoticeTone = 'error' | 'warning' | 'info';

const NOTICE_STYLES: Record<NoticeTone, { box: string; icon: LucideIcon; iconClass: string }> = {
    error: { box: 'border-osrs-red/40 bg-osrs-red/10', icon: XCircle, iconClass: 'text-osrs-red' },
    warning: { box: 'border-osrs-orange/40 bg-osrs-orange/10', icon: AlertTriangle, iconClass: 'text-osrs-orange' },
    info: { box: 'border-osrs-blue/40 bg-osrs-blue/10', icon: Info, iconClass: 'text-osrs-blue' },
};

/** Inline message box for errors, warnings and tips. */
export const Notice: React.FC<{ tone?: NoticeTone; title?: string; children?: React.ReactNode; className?: string }> = ({
    tone = 'info', title, children, className = '',
}) => {
    const style = NOTICE_STYLES[tone];
    return (
        <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-lg border p-4 text-sm animate-fade-in ${style.box} ${className}`}>
            <style.icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} />
            <div className="min-w-0">
                {title && <p className="font-semibold text-osrs-text">{title}</p>}
                {children && <div className={`text-gray-300 ${title ? 'mt-0.5' : ''}`}>{children}</div>}
            </div>
        </div>
    );
};

/** Centered spinner with a message, for first loads. */
export const LoadingState: React.FC<{ title: string; subtitle?: string; accent?: string }> = ({
    title, subtitle, accent = 'text-osrs-gold',
}) => (
    <div className="flex flex-col items-center justify-center py-20 text-center animate-fade-in">
        <div className="relative mb-5">
            <div className={`absolute inset-0 rounded-full blur-xl opacity-40 bg-current ${accent}`} />
            <Loader2 className={`relative h-10 w-10 animate-spin ${accent}`} />
        </div>
        <p className="font-fantasy text-lg font-semibold tracking-wide text-osrs-text">{title}</p>
        {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
    </div>
);

/** Placeholder shown before the user has run anything. */
export const EmptyState: React.FC<{ icon: LucideIcon; title: string; children?: React.ReactNode; className?: string }> = ({
    icon: Icon, title, children, className = '',
}) => (
    <div className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-osrs-border py-16 px-6 text-center ${className}`}>
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-full border border-osrs-border bg-osrs-card">
            <Icon className="h-6 w-6 text-gray-500" />
        </div>
        <p className="font-fantasy text-lg font-semibold tracking-wide text-gray-200">{title}</p>
        {children && <div className="mt-2 max-w-md text-sm text-gray-500">{children}</div>}
    </div>
);

const TILE_TONES = {
    neutral: 'text-osrs-text', gold: 'text-osrs-gold', good: 'text-osrs-green', bad: 'text-osrs-red', blue: 'text-osrs-blue', magic: 'text-osrs-magic',
} as const;

/** A labelled headline number. */
export const StatTile: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: keyof typeof TILE_TONES; className?: string }> = ({
    label, value, hint, tone = 'neutral', className = '',
}) => (
    <div className={`card p-4 ${className}`}>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{label}</p>
        <p className={`mt-1 font-mono text-2xl font-semibold leading-tight ${TILE_TONES[tone]}`}>{value}</p>
        {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
);

/** In-game item artwork from the RuneLite cache, hidden if missing. */
export const ItemImg: React.FC<{ id: number | null | undefined; size?: number; className?: string }> = ({ id, size = 28, className = '' }) =>
    id ? (
        <img
            src={`https://static.runelite.net/cache/item/icon/${id}.png`}
            alt=""
            width={size}
            height={size}
            loading="lazy"
            className={`shrink-0 object-contain [image-rendering:pixelated] ${className}`}
            style={{ width: size, height: size }}
            onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }}
        />
    ) : <span className={`inline-block shrink-0 ${className}`} style={{ width: size, height: size }} />;

/** Pill toggle between a few options. */
export const Segmented = <T extends string>({ options, value, onChange, className = '', label }: {
    options: Array<{ value: NoInfer<T>; label: React.ReactNode }>; value: T; onChange: (v: NoInfer<T>) => void; className?: string;
    /** Accessible name for the group */
    label?: string;
}) => (
    <div className={`segmented ${className}`} role="group" aria-label={label}>
        {options.map(o => (
            <button key={o.value} type="button" aria-pressed={value === o.value} className={value === o.value ? 'is-active' : ''} onClick={() => onChange(o.value)}>
                {o.label}
            </button>
        ))}
    </div>
);
