/**
 * Shared HTTP helpers.
 *
 * The OSRS Wiki prices API and the Wise Old Man API both send CORS headers, so
 * they are fetched directly. Only endpoints without CORS (the Jagex hiscores)
 * need a public proxy, and those are tried as a last resort.
 */

const PROXIES: Array<(url: string) => string> = [
    url => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
    url => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
];

const REQUEST_TIMEOUT_MS = 15000;

const fetchWithTimeout = async (url: string, init?: RequestInit): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
};

/** Fetch JSON from an endpoint that supports CORS. */
export const fetchJson = async <T = any>(url: string): Promise<T> => {
    const response = await fetchWithTimeout(url);
    if (!response.ok) {
        throw new Error(`Request failed (${response.status}) for ${url}`);
    }
    return response.json() as Promise<T>;
};

/** Fetch text from an endpoint without CORS support, trying each proxy in turn. */
export const fetchTextViaProxy = async (url: string): Promise<string> => {
    let lastError: unknown;
    for (const buildProxyUrl of PROXIES) {
        try {
            const response = await fetchWithTimeout(buildProxyUrl(url));
            if (response.ok) return await response.text();
            lastError = new Error(`Proxy returned ${response.status}`);
        } catch (err) {
            lastError = err;
        }
        console.warn(`Proxy failed for ${url}:`, lastError);
    }
    throw lastError instanceof Error ? lastError : new Error(`All proxies failed for ${url}`);
};
