/**
 * Shared HTTP helpers.
 *
 * The OSRS Wiki prices API and the Wise Old Man API both send CORS headers, so
 * they are fetched directly. Only endpoints without CORS (the Jagex hiscores)
 * need a public proxy, and those are tried as a last resort.
 *
 * Every request records whether its service answered, so the header can say when
 * the Wiki or Wise Old Man is down or rate-limiting instead of pages just failing.
 */

const PROXIES: Array<(url: string) => string> = [
    url => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
    url => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
];

const REQUEST_TIMEOUT_MS = 15000;

export type ServiceId = 'prices' | 'wiki' | 'wom' | 'hiscores';

export const SERVICE_NAMES: Record<ServiceId, string> = {
    prices: 'OSRS Wiki prices',
    wiki: 'OSRS Wiki',
    wom: 'Wise Old Man',
    hiscores: 'the OSRS hiscores',
};

const serviceFor = (url: string): ServiceId => {
    if (url.includes('prices.runescape.wiki')) return 'prices';
    if (url.includes('wiseoldman.net')) return 'wom';
    if (url.includes('oldschool.runescape.wiki')) return 'wiki';
    return 'hiscores';
};

/** A failed request, with a message written for players rather than developers. */
export class HttpError extends Error {
    constructor(message: string, readonly status: number | null, readonly service: ServiceId) {
        super(message);
        this.name = 'HttpError';
    }
}

export const friendlyMessage = (service: ServiceId, status: number | null): string => {
    const name = SERVICE_NAMES[service];
    if (status === null) return `Couldn't reach ${name}. Check your connection and try again.`;
    if (status === 429) return `${name} is limiting how often it can be asked. Wait a minute, then try again.`;
    if (status >= 500) return `${name} is having problems right now (error ${status}). Try again shortly.`;
    if (status === 404) return `${name} couldn't find that.`;
    return `${name} refused the request (error ${status}).`;
};

// ---- Service health, for the status indicator ----

export interface ServiceHealth {
    /** Last time a request succeeded */
    okAt: number | null;
    /** The most recent failure, cleared by the next success */
    failure: { at: number; status: number | null; message: string } | null;
}

// Replaced (never mutated) on every change, so it can be used as a React snapshot
let health: Readonly<Record<ServiceId, ServiceHealth>> = {
    prices: { okAt: null, failure: null },
    wiki: { okAt: null, failure: null },
    wom: { okAt: null, failure: null },
    hiscores: { okAt: null, failure: null },
};
const healthListeners = new Set<() => void>();

const record = (service: ServiceId, status: number | null, ok: boolean) => {
    const h = health[service];
    if (ok && !h.failure && h.okAt && Date.now() - h.okAt < 5000) return; // nothing new to tell
    health = {
        ...health,
        [service]: ok
            ? { okAt: Date.now(), failure: null }
            : { okAt: h.okAt, failure: { at: Date.now(), status, message: friendlyMessage(service, status) } },
    };
    healthListeners.forEach(l => l());
};

export const getServiceHealth = (): Readonly<Record<ServiceId, ServiceHealth>> => health;
export const subscribeServiceHealth = (listener: () => void) => {
    healthListeners.add(listener);
    return () => { healthListeners.delete(listener); };
};

// ---- Requests ----

const fetchWithTimeout = async (url: string, init?: RequestInit): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
};

/**
 * Fetch from an endpoint that supports CORS and record the service's health. Returns the
 * response whatever its status (so callers can read error bodies); throws only when the
 * service can't be reached at all.
 */
export const fetchTracked = async (url: string, init?: RequestInit): Promise<Response> => {
    const service = serviceFor(url);
    let response: Response;
    try {
        response = await fetchWithTimeout(url, init);
    } catch {
        record(service, null, false);
        throw new HttpError(friendlyMessage(service, null), null, service);
    }
    // Rate limits and server errors mean the service is struggling; other 4xx are about the request
    record(service, response.status, response.status !== 429 && response.status < 500);
    return response;
};

/** Like fetchTracked, but a non-OK response throws an HttpError with a readable message. */
export const fetchChecked = async (url: string, init?: RequestInit): Promise<Response> => {
    const response = await fetchTracked(url, init);
    if (!response.ok) {
        const service = serviceFor(url);
        throw new HttpError(friendlyMessage(service, response.status), response.status, service);
    }
    return response;
};

/** Fetch JSON from an endpoint that supports CORS. */
export const fetchJson = async <T = any>(url: string, init?: RequestInit): Promise<T> =>
    (await fetchChecked(url, init)).json() as Promise<T>;

/** Fetch text from an endpoint without CORS support, trying each proxy in turn. */
export const fetchTextViaProxy = async (url: string): Promise<string> => {
    let lastError: unknown;
    for (const buildProxyUrl of PROXIES) {
        try {
            const response = await fetchWithTimeout(buildProxyUrl(url));
            if (response.ok) {
                record('hiscores', response.status, true);
                return await response.text();
            }
            lastError = new Error(`Proxy returned ${response.status}`);
        } catch (err) {
            lastError = err;
        }
        console.warn(`Proxy failed for ${url}:`, lastError);
    }
    record('hiscores', null, false);
    throw new HttpError(friendlyMessage('hiscores', null), null, 'hiscores');
};
