import { AlertType, PriceAlert, CompletedFlip, WikiPriceData } from '../types';
import { calculateGeTax } from '../utils/tax';
import { KEYS, readJson, writeJson } from './storage';

export interface AlertSettings {
    enableSound: boolean;
    webhookUrl: string;
}

const DEFAULT_SETTINGS: AlertSettings = { enableSound: true, webhookUrl: '' };

export const getAlertSettings = (): AlertSettings => ({ ...DEFAULT_SETTINGS, ...readJson<Partial<AlertSettings>>(KEYS.alertSettings, {}) });

export const saveAlertSettings = (settings: AlertSettings) => {
    writeJson(KEYS.alertSettings, settings);
};

const asArray = <T,>(v: unknown): T[] => (Array.isArray(v) ? v : []);

export const getAlerts = (): PriceAlert[] => asArray<PriceAlert>(readJson(KEYS.alerts, []));

export const saveAlerts = (alerts: PriceAlert[]) => {
    writeJson(KEYS.alerts, alerts);
    // Dispatch a custom event to notify other components
    window.dispatchEvent(new Event('priceAlertsUpdated'));
};

export const addAlert = (alert: Omit<PriceAlert, 'createdAt' | 'isNotified'>) => {
    const alerts = getAlerts();
    const newAlert: PriceAlert = {
        ...alert,
        isNotified: false,
        createdAt: Date.now(),
        sparklineData: []
    };
    saveAlerts([...alerts, newAlert]);
};

/**
 * The live price an alert watches. This matches how prices are shown in the results:
 * "buy" is the Wiki `low` price (where buy offers fill) and "sell" is the `high` price.
 */
export const getAlertLivePrice = (alert: Pick<PriceAlert, 'priceType'>, priceData?: WikiPriceData): number | null => {
    if (!priceData) return null;
    return (alert.priceType === 'buy' ? priceData.low : priceData.high) || null;
};

/** Appends the latest price to each active alert's sparkline and saves once. */
export const updateAlertSparklines = (latestPrices: Record<number, number>) => {
    const alerts = getAlerts();
    let changed = false;
    alerts.forEach(a => {
        const price = latestPrices[a.id];
        if (price && !a.isNotified) {
            if (!a.sparklineData) a.sparklineData = [];
            a.sparklineData.push(price);
            if (a.sparklineData.length > 20) a.sparklineData.shift();
            changed = true;
        }
    });
    if (changed) saveAlerts(alerts);
};

export const removeAlert = (itemId: number, targetPrice: number) => {
    const alerts = getAlerts();
    saveAlerts(alerts.filter(a => !(a.id === itemId && a.targetPrice === targetPrice)));
};

// Flip History Management
export const getFlipHistory = (): CompletedFlip[] => asArray<CompletedFlip>(readJson(KEYS.flipHistory, []));

/** The ledger keeps at most this many flips, newest first. */
export const MAX_FLIPS = 5000;

export const saveFlipHistory = (history: CompletedFlip[]) => {
    writeJson(KEYS.flipHistory, history);
    window.dispatchEvent(new CustomEvent('flipHistoryUpdated'));
};

export const addCompletedFlip = (flip: Omit<CompletedFlip, 'timestamp'>) => {
    const history = getFlipHistory();
    const newFlip: CompletedFlip = { ...flip, timestamp: Date.now() };
    saveFlipHistory([newFlip, ...history].slice(0, MAX_FLIPS));
};

/**
 * Adds imported flips to the ledger, skipping any already in it. Each flip's timestamp is
 * its id in the ledger, so clashing timestamps are nudged apart by a millisecond.
 * Returns how many were added.
 */
export const importFlips = (flips: CompletedFlip[]): number => {
    const history = getFlipHistory();
    const fingerprint = (f: CompletedFlip) => `${f.id}|${f.quantity}|${f.purchasePrice}|${f.sellPrice}|${Math.floor(f.timestamp / 60000)}`;
    const seen = new Set(history.map(fingerprint));
    const taken = new Set(history.map(f => f.timestamp));
    const added: CompletedFlip[] = [];
    for (const flip of flips) {
        const key = fingerprint(flip);
        if (seen.has(key)) continue;
        seen.add(key);
        let timestamp = flip.timestamp;
        while (taken.has(timestamp)) timestamp++;
        taken.add(timestamp);
        added.push({ ...flip, timestamp });
    }
    if (added.length) {
        saveFlipHistory([...history, ...added].sort((a, b) => b.timestamp - a.timestamp).slice(0, MAX_FLIPS));
    }
    return added.length;
};

/** Live profit on a tracked buy if it sold at `sellPrice` now, after GE tax. */
export const trackedFlipStats = (alert: Pick<PriceAlert, 'isTrackingFlip' | 'purchasePrice' | 'quantity'>, sellPrice: number | null) => {
    if (!alert.isTrackingFlip || !alert.purchasePrice || !alert.quantity || !sellPrice) return null;
    const net = sellPrice - calculateGeTax(sellPrice);
    return {
        current: sellPrice,
        totalProfit: (net - alert.purchasePrice) * alert.quantity,
        roi: ((net - alert.purchasePrice) / alert.purchasePrice) * 100,
    };
};

/** Closes a tracked buy: logs it to the ledger at `sellPrice` and removes its alert. */
export const markTrackedFlipSold = (alert: PriceAlert, sellPrice: number): boolean => {
    const stats = trackedFlipStats(alert, sellPrice);
    if (!stats) return false;
    addCompletedFlip({
        id: alert.id,
        name: alert.name,
        purchasePrice: alert.purchasePrice!,
        sellPrice,
        quantity: alert.quantity!,
        profit: Math.floor(stats.totalProfit),
        roi: stats.roi,
    });
    removeAlert(alert.id, alert.targetPrice);
    return true;
};

/** Whether an alert's condition is met at `price`. */
export const isAlertTriggered = (alert: Pick<PriceAlert, 'alertType' | 'condition' | 'targetPrice'>, price: number) =>
    alert.alertType === AlertType.STOP_LOSS
        // A stop loss guards a held item, so it fires when the price falls to the target
        ? price <= alert.targetPrice
        : (alert.condition === 'above' && price >= alert.targetPrice) ||
          (alert.condition === 'below' && price <= alert.targetPrice);

export const removeFlip = (timestamp: number) => {
    saveFlipHistory(getFlipHistory().filter(f => f.timestamp !== timestamp));
};

export const clearFlipHistory = () => {
    saveFlipHistory([]);
};

export const markAsNotified = (itemId: number, targetPrice: number) => {
    const alerts = getAlerts();
    const index = alerts.findIndex(a => a.id === itemId && a.targetPrice === targetPrice);
    if (index !== -1) {
        alerts[index].isNotified = true;
        saveAlerts(alerts);
    }
};

export const clearNotified = () => {
    const alerts = getAlerts();
    saveAlerts(alerts.filter(a => !a.isNotified));
};

export const requestNotificationPermission = async (): Promise<boolean> => {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;

    const permission = await Notification.requestPermission();
    return permission === 'granted';
};

export const sendNotification = (title: string, body: string) => {
    const settings = getAlertSettings();

    if ('Notification' in window && Notification.permission === 'granted') {
        void showSystemNotification(title, body);
    }

    if (settings.enableSound) {
        playTriggerSound();
    }

    if (settings.webhookUrl) {
        triggerWebhook(settings.webhookUrl, title, body);
    }
};

const NOTIFICATION_ICON = `${import.meta.env.BASE_URL}icons/icon-192.png`;

/**
 * Shows a system notification. Through the service worker when there is one, because
 * Android browsers refuse `new Notification()` from a page.
 */
const showSystemNotification = async (title: string, body: string) => {
    const options: NotificationOptions = { body, icon: NOTIFICATION_ICON, badge: NOTIFICATION_ICON, tag: `alert-${title}-${body}` };
    try {
        const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
        if (reg) return await reg.showNotification(title, options);
    } catch { /* fall through */ }
    try { new Notification(title, options); } catch (e) { console.error('Notification failed:', e); }
};

let audioContext: AudioContext | null = null;

/** Plays a short two-note chime generated with the Web Audio API (no external sound file). */
const playTriggerSound = () => {
    try {
        audioContext ??= new AudioContext();
        const ctx = audioContext;
        [880, 1320].forEach((frequency, i) => {
            const start = ctx.currentTime + i * 0.15;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
            osc.connect(gain).connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.32);
        });
    } catch (e) {
        console.error("Sound play failed:", e);
    }
};

const triggerWebhook = async (url: string, title: string, body: string) => {
    try {
        await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                content: `**${title}**\n${body}`
            })
        });
    } catch (e) {
        console.error("Webhook failed:", e);
    }
};
