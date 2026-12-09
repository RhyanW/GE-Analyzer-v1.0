/**
 * DPS Calculator setups in a shareable URL. The setup is JSON in base64url, so a link
 * survives chat apps that mangle brackets and quotes. Reading a link keeps only known
 * fields of the right type, so a hand-edited or stale link can't break the page.
 */

export interface DpsLink<T> {
    setup: T;
    monster: string | null;
    version: number;
}

const toBase64Url = (text: string) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromBase64Url = (code: string) => {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
};

export const dpsToParams = <T extends object>(setup: T, monster: string | null, version: number): URLSearchParams => {
    const p = new URLSearchParams();
    p.set('setup', toBase64Url(JSON.stringify(setup)));
    if (monster) p.set('monster', monster);
    if (version > 0) p.set('v', String(version));
    return p;
};

/** Copies each field of `defaults` from `value` when it has the same type (one level of nesting). */
const sameShape = <T extends object>(defaults: T, value: unknown): T => {
    if (!value || typeof value !== 'object') return defaults;
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
    for (const [key, def] of Object.entries(defaults)) {
        const v = src[key];
        if (def && typeof def === 'object') out[key] = sameShape(def as object, v);
        else if (typeof v === typeof def && (typeof v !== 'number' || Number.isFinite(v))) out[key] = v;
    }
    return out as T;
};

/** The setup in a link, or null when the URL has none or it can't be read. */
export const paramsToDps = <T extends object>(params: URLSearchParams, defaults: T): DpsLink<T> | null => {
    const code = params.get('setup');
    if (!code) return null;
    try {
        const setup = sameShape(defaults, JSON.parse(fromBase64Url(code)));
        const version = Math.max(0, Math.floor(Number(params.get('v')) || 0));
        return { setup, monster: params.get('monster')?.trim() || null, version };
    } catch {
        return null;
    }
};
