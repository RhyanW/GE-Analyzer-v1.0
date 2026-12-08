import React, { useEffect, useRef, useState } from 'react';
import { getAlerts, getAlertLivePrice, markAsNotified, sendNotification, updateAlertSparklines } from '../services/alerts';
import { fetchLatestPrices } from '../services/market';
import { Bell } from 'lucide-react';
import { AlertType } from '../types';

const CHECK_INTERVAL_MS = 60000;
const ALERTS_STORAGE_KEY = 'osrs_price_alerts';

const PriceAlertMonitor: React.FC = () => {
    const [activeCount, setActiveCount] = useState(0);
    const [lastCheck, setLastCheck] = useState<Date | null>(null);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const checkInFlight = useRef(false);
    const knownActiveCount = useRef(0);

    // Broadcast status whenever it changes
    useEffect(() => {
        window.dispatchEvent(new CustomEvent('priceMonitorStatus', {
            detail: { activeCount, lastCheck }
        }));
    }, [activeCount, lastCheck]);

    useEffect(() => {
        const countActive = () => {
            const count = getAlerts().filter(a => !a.isNotified).length;
            setActiveCount(count);
            return count;
        };

        const checkPrices = async () => {
            if (checkInFlight.current) return;
            const alerts = getAlerts().filter(a => !a.isNotified);
            knownActiveCount.current = alerts.length;
            setActiveCount(alerts.length);
            if (alerts.length === 0) return;

            checkInFlight.current = true;
            setLastCheck(new Date());

            try {
                const pricesResponse = await fetchLatestPrices();
                const prices = pricesResponse.data;

                // Broadcast current prices for the sidebar to use
                window.dispatchEvent(new CustomEvent('priceUpdate', { detail: prices }));

                const sparklinePrices: Record<number, number> = {};
                const triggered: Array<{ alert: typeof alerts[number]; price: number }> = [];

                alerts.forEach(alert => {
                    const currentPrice = getAlertLivePrice(alert, prices[alert.id]);
                    if (!currentPrice) return;
                    sparklinePrices[alert.id] = currentPrice;

                    const isTriggered = alert.alertType === AlertType.STOP_LOSS
                        // Stop loss is "below or equal" for a long position
                        ? currentPrice <= alert.targetPrice
                        : (alert.condition === 'above' && currentPrice >= alert.targetPrice) ||
                          (alert.condition === 'below' && currentPrice <= alert.targetPrice);

                    if (isTriggered) triggered.push({ alert, price: currentPrice });
                });

                // One save for all sparklines. Saving fires 'priceAlertsUpdated', which
                // only recounts alerts below, so it cannot start another check.
                updateAlertSparklines(sparklinePrices);

                triggered.forEach(({ alert, price }) => {
                    const alertTitle = alert.alertType === AlertType.STOP_LOSS ? '🚨 STOP LOSS TRIGGERED!' : 'Target Price Met!';
                    sendNotification(
                        alertTitle,
                        `${alert.name} (${alert.priceType}) is now ${price.toLocaleString()} GP (Target: ${alert.targetPrice.toLocaleString()})`
                    );
                    markAsNotified(alert.id, alert.targetPrice);
                });
                knownActiveCount.current = countActive();
            } catch (error) {
                console.error('Failed to check prices for alerts:', error);
            } finally {
                checkInFlight.current = false;
            }
        };

        // Alerts changed (added, removed, notified, sparkline saved). Only fetch
        // prices when a new alert appeared; otherwise just update the count.
        const handleAlertsUpdated = () => {
            const count = countActive();
            const hasNewAlert = count > knownActiveCount.current;
            knownActiveCount.current = count;
            if (hasNewAlert) checkPrices();
        };

        // Custom events don't cross tabs; the storage event does.
        const handleStorage = (e: StorageEvent) => {
            if (e.key === ALERTS_STORAGE_KEY) handleAlertsUpdated();
        };

        const handleSidebarState = (e: Event) => setIsSidebarOpen((e as CustomEvent).detail.isOpen);

        checkPrices();
        const interval = setInterval(checkPrices, CHECK_INTERVAL_MS);
        window.addEventListener('priceAlertsUpdated', handleAlertsUpdated);
        window.addEventListener('storage', handleStorage);
        window.addEventListener('sidebarState', handleSidebarState);

        return () => {
            clearInterval(interval);
            window.removeEventListener('priceAlertsUpdated', handleAlertsUpdated);
            window.removeEventListener('storage', handleStorage);
            window.removeEventListener('sidebarState', handleSidebarState);
        };
    }, []);

    if (activeCount === 0 || isSidebarOpen) return null;

    return (
        <div className="fixed bottom-4 right-14 z-[100] bg-black/80 border border-osrs-gold rounded-lg p-3 shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="relative">
                <Bell className="w-5 h-5 text-osrs-gold animate-swing" />
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                    {activeCount}
                </span>
            </div>
            <div className="text-xs">
                <p className="text-osrs-yellow font-bold">Price Monitor Active</p>
                <p className="text-gray-400 text-[10px]">
                    Last check: {lastCheck?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) || 'Starting...'}
                </p>
            </div>
        </div>
    );
};

export default PriceAlertMonitor;
