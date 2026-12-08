import React, { useEffect, useState, useMemo } from 'react';
import { getAlerts, getAlertLivePrice, removeAlert, clearNotified, getAlertSettings, saveAlertSettings, AlertSettings, getFlipHistory, addCompletedFlip, clearFlipHistory } from '../services/alerts';
import { calculateGeTax, breakEvenSellPrice } from '../utils/tax';
import { PriceAlert, WikiPriceData, AlertCategory, AlertType, CompletedFlip } from '../types';
import { Bell, X, Trash2, Search, Settings, Volume2, VolumeX, Link, Coins, DollarSign, ShieldCheck, ArrowRight } from 'lucide-react';

const formatCompactGP = (gp: number) => {
    if (gp >= 1000000000) return (gp / 1000000000).toFixed(2).replace(/\.00$/, '') + 'B';
    if (gp >= 1000000) return (gp / 1000000).toFixed(2).replace(/\.00$/, '') + 'M';
    if (gp >= 10000) return (gp / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return gp.toLocaleString();
};

const AlertSidebar: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
    const [alerts, setAlerts] = useState<PriceAlert[]>([]);
    const [history, setHistory] = useState<CompletedFlip[]>([]);
    const [prices, setPrices] = useState<Record<string, WikiPriceData>>({});
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<AlertCategory | 'All'>('All');
    const [showSettings, setShowSettings] = useState(false);
    const [settings, setSettings] = useState<AlertSettings>(getAlertSettings());
    const [monitorStatus, setMonitorStatus] = useState<{ activeCount: number, lastCheck: Date | null }>({ activeCount: 0, lastCheck: null });
    const [prevAlertCount, setPrevAlertCount] = useState(0);

    const refreshAlerts = () => {
        const newAlerts = getAlerts();
        setAlerts(newAlerts);
        setHistory(getFlipHistory());

        // Auto-pop logic: if alert count increased, open sidebar
        if (newAlerts.length > prevAlertCount) {
            setIsOpen(true);
            setActiveTab('active');
        }
        setPrevAlertCount(newAlerts.length);
    };

    const handleToggleSidebar = () => setIsOpen(!isOpen);

    useEffect(() => {
        window.dispatchEvent(new CustomEvent('sidebarState', { detail: { isOpen } }));
    }, [isOpen]);

    useEffect(() => {
        const initialAlerts = getAlerts();
        setAlerts(initialAlerts);
        setHistory(getFlipHistory());
        setPrevAlertCount(initialAlerts.length);

        window.addEventListener('priceAlertsUpdated', refreshAlerts);
        window.addEventListener('flipHistoryUpdated', refreshAlerts);
        // Changes made in other tabs
        const handleStorage = (e: StorageEvent) => {
            if (e.key === 'osrs_price_alerts' || e.key === 'osrs_flip_history') refreshAlerts();
        };
        window.addEventListener('storage', handleStorage);

        const handlePriceUpdate = (e: any) => {
            setPrices(e.detail);
        };
        window.addEventListener('priceUpdate', handlePriceUpdate);

        const handleMonitorStatus = (e: any) => setMonitorStatus(e.detail);
        window.addEventListener('priceMonitorStatus', handleMonitorStatus);

        return () => {
            window.removeEventListener('priceAlertsUpdated', refreshAlerts);
            window.removeEventListener('flipHistoryUpdated', refreshAlerts);
            window.removeEventListener('storage', handleStorage);
            window.removeEventListener('priceUpdate', handlePriceUpdate);
            window.removeEventListener('priceMonitorStatus', handleMonitorStatus);
        };
    }, [prevAlertCount]);

    const filteredAlerts = useMemo(() => {
        return alerts.filter(alert => {
            const matchesSearch = alert.name.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesCategory = selectedCategory === 'All' || alert.category === selectedCategory;
            return matchesSearch && matchesCategory;
        });
    }, [alerts, searchQuery, selectedCategory]);

    const activeAlerts = filteredAlerts.filter(a => !a.isNotified);
    const notifiedAlerts = filteredAlerts.filter(a => a.isNotified);

    const calculateProgress = (alert: PriceAlert) => {
        const currentPrice = getAlertLivePrice(alert, prices[alert.id]);
        if (!currentPrice) return 0;

        const totalRange = alert.targetPrice - alert.initialPrice;
        if (totalRange === 0) return (currentPrice >= alert.targetPrice) ? 100 : 0;

        const currentDiff = currentPrice - alert.initialPrice;
        const progress = (currentDiff / totalRange) * 100;

        return Math.min(100, Math.max(0, progress));
    };

    const getCurrentPrice = (alert: PriceAlert) => {
        return getAlertLivePrice(alert, prices[alert.id]);
    };

    const calculateProfit = (alert: PriceAlert) => {
        if (!alert.isTrackingFlip || !alert.purchasePrice || !alert.quantity) return null;

        const current = getCurrentPrice(alert);
        if (!current) return null;

        const netSalePrice = current - calculateGeTax(current);
        const totalProfit = (netSalePrice - alert.purchasePrice) * alert.quantity;
        const roi = ((netSalePrice - alert.purchasePrice) / alert.purchasePrice) * 100;
        const breakEven = breakEvenSellPrice(alert.purchasePrice);

        return { totalProfit, roi, breakEven, current };
    };

    const calculateDistance = (alert: PriceAlert) => {
        const current = getCurrentPrice(alert);
        if (!current) return null;

        const gpDiff = alert.targetPrice - current;
        const percentDiff = (gpDiff / current) * 100;

        // Is it "Hot"? within 1.0%
        const isHot = Math.abs(percentDiff) < 1.0;

        return { gpDiff, percentDiff, isHot };
    };

    const handleMarkAsSold = (alert: PriceAlert) => {
        const stats = calculateProfit(alert);
        if (!stats) return;

        addCompletedFlip({
            id: alert.id,
            name: alert.name,
            purchasePrice: alert.purchasePrice!,
            sellPrice: stats.current,
            quantity: alert.quantity!,
            profit: Math.floor(stats.totalProfit),
            roi: stats.roi
        });

        removeAlert(alert.id, alert.targetPrice);
    };

    const sessionProfit = useMemo(() => {
        return history.reduce((sum, flip) => sum + flip.profit, 0);
    }, [history]);

    const handleToggleSound = () => {
        const newSettings = { ...settings, enableSound: !settings.enableSound };
        setSettings(newSettings);
        saveAlertSettings(newSettings);
    };

    const handleWebhookChange = (val: string) => {
        const newSettings = { ...settings, webhookUrl: val };
        setSettings(newSettings);
        saveAlertSettings(newSettings);
    };

    // Close on Escape
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen]);

    if (alerts.length === 0 && history.length === 0) return null;

    const activeCount = alerts.filter(a => !a.isNotified).length;
    const triggeredCount = alerts.length - activeCount;

    return (
        <>
            {/* Launcher */}
            {!isOpen && (
                <button
                    onClick={() => setIsOpen(true)}
                    className={`fixed bottom-20 right-4 z-40 flex items-center gap-2.5 rounded-full border bg-osrs-panel/95 p-3 shadow-2xl md:py-2.5 md:pl-3 md:pr-4 backdrop-blur transition-all hover:-translate-y-0.5 md:bottom-6 md:right-6 animate-fade-in-up
                        ${triggeredCount > 0 ? 'border-osrs-green/60 shadow-[0_0_24px_-4px_rgb(var(--c-green)/0.5)]' : 'border-osrs-gold/40 hover:border-osrs-gold/80'}`}
                    aria-label={`Open Market Watch (${activeCount} active alerts)`}
                >
                    <span className="relative">
                        <Bell className={`h-5 w-5 ${triggeredCount > 0 ? 'text-osrs-green animate-swing' : 'text-osrs-gold'}`} />
                        {activeCount > 0 && (
                            <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-osrs-gold px-1 text-[10px] font-bold text-[#1d1608]">
                                {activeCount}
                            </span>
                        )}
                    </span>
                    <span className="hidden text-left leading-tight md:block">
                        <span className="block text-sm font-semibold text-osrs-text">Market Watch</span>
                        <span className="block text-[10px] text-gray-500">
                            {triggeredCount > 0
                                ? <span className="text-osrs-green">{triggeredCount} target{triggeredCount > 1 ? 's' : ''} hit</span>
                                : monitorStatus.lastCheck
                                    ? <>Checked {monitorStatus.lastCheck.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</>
                                    : 'Monitoring prices'}
                        </span>
                    </span>
                </button>
            )}

            {/* Drawer */}
            {isOpen && (
                <div className="fixed inset-0 z-[60] flex justify-end">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-fade-in" onClick={() => setIsOpen(false)} />

                    <aside className="relative flex h-full w-full max-w-[400px] flex-col border-l border-osrs-border-strong bg-osrs-bg shadow-2xl animate-fade-in-right" aria-label="Market Watch">
                        {/* Header */}
                        <div className="trim-gold border-b border-osrs-border bg-osrs-panel px-4 pb-3 pt-4">
                            <div className="flex items-center justify-between">
                                <h3 className="section-title flex items-center gap-2"><Bell className="h-4 w-4" /> Market Watch</h3>
                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={() => setShowSettings(!showSettings)}
                                        className={`rounded-lg p-2 transition-colors ${showSettings ? 'bg-osrs-gold/15 text-osrs-gold' : 'text-gray-500 hover:bg-white/5 hover:text-osrs-text'}`}
                                        aria-label="Alert settings"
                                    >
                                        <Settings className="h-4 w-4" />
                                    </button>
                                    <button onClick={() => setIsOpen(false)} className="rounded-lg p-2 text-gray-500 hover:bg-white/5 hover:text-osrs-text" aria-label="Close">
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                            {!showSettings && (
                                <div className="segmented mt-3">
                                    <button className={activeTab === 'active' ? 'is-active' : ''} onClick={() => setActiveTab('active')}>
                                        Watching <span className="ml-1 font-mono text-xs opacity-70">{activeCount}</span>
                                    </button>
                                    <button className={activeTab === 'history' ? 'is-active' : ''} onClick={() => setActiveTab('history')}>
                                        Flip ledger <span className="ml-1 font-mono text-xs opacity-70">{history.length}</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        {showSettings ? (
                            <div className="flex-1 space-y-4 overflow-y-auto p-4 animate-fade-in">
                                <div className="card flex items-center justify-between p-4">
                                    <div className="flex items-center gap-3">
                                        {settings.enableSound ? <Volume2 className="h-5 w-5 text-osrs-gold" /> : <VolumeX className="h-5 w-5 text-gray-500" />}
                                        <div>
                                            <p className="text-sm font-semibold text-osrs-text">Sound alerts</p>
                                            <p className="text-xs text-gray-500">Chime when a target is hit</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={handleToggleSound}
                                        role="switch"
                                        aria-checked={settings.enableSound}
                                        aria-label="Sound alerts"
                                        className={`relative h-6 w-11 rounded-full transition-colors ${settings.enableSound ? 'bg-osrs-gold' : 'bg-osrs-border-strong'}`}
                                    >
                                        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all ${settings.enableSound ? 'left-6' : 'left-1'}`} />
                                    </button>
                                </div>

                                <div className="card space-y-2 p-4">
                                    <label className="flex items-center gap-2 text-sm font-semibold text-osrs-text" htmlFor="webhook">
                                        <Link className="h-4 w-4 text-osrs-gold" /> Discord webhook
                                    </label>
                                    <input
                                        id="webhook"
                                        type="text"
                                        value={settings.webhookUrl}
                                        onChange={(e) => handleWebhookChange(e.target.value)}
                                        placeholder="https://discord.com/api/webhooks/…"
                                        className="input py-2 text-xs"
                                    />
                                    <p className="text-xs text-gray-500">Posts a message when an alert triggers while this page is open.</p>
                                </div>

                                <button onClick={() => setShowSettings(false)} className="btn-secondary w-full">Back to alerts</button>
                            </div>
                        ) : activeTab === 'active' ? (
                            <>
                                {/* Search & Filters */}
                                <div className="space-y-2.5 border-b border-osrs-border px-4 py-3">
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-500" />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Search watches…"
                                            className="input py-2 pl-9 text-sm"
                                        />
                                    </div>
                                    <div className="flex gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
                                        {['All', ...Object.values(AlertCategory)].map(cat => (
                                            <button
                                                key={cat}
                                                onClick={() => setSelectedCategory(cat as any)}
                                                className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${selectedCategory === cat ? 'border-osrs-gold/50 bg-osrs-gold/15 text-osrs-gold' : 'border-osrs-border text-gray-500 hover:text-gray-200'}`}
                                            >
                                                {cat}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Alerts List */}
                                <div className="flex-1 space-y-6 overflow-y-auto p-4 custom-scrollbar">
                                    {activeAlerts.length === 0 && (
                                        <p className="py-8 text-center text-sm text-gray-500">
                                            {searchQuery ? `No watches match “${searchQuery}”.` : 'No active watches. Set one with the bell on any item.'}
                                        </p>
                                    )}

                                    {activeAlerts.length > 0 && (
                                        <div className="space-y-3">
                                            {activeAlerts.map((alert) => {
                                                const progress = calculateProgress(alert);
                                                const current = getCurrentPrice(alert);
                                                const profitStats = calculateProfit(alert);
                                                const distance = calculateDistance(alert);

                                                return (
                                                    <div
                                                        key={`${alert.id}-${alert.targetPrice}`}
                                                        className={`card relative overflow-hidden p-3.5 transition-colors ${distance?.isHot ? 'border-osrs-gold/70 shadow-glow' : 'hover:border-osrs-border-strong'}`}
                                                    >
                                                        <div className="flex items-start gap-3">
                                                            <img
                                                                src={`https://static.runelite.net/cache/item/icon/${alert.id}.png`}
                                                                alt=""
                                                                className="mt-0.5 h-8 w-8 shrink-0 object-contain"
                                                                onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }}
                                                            />
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex items-center gap-1.5">
                                                                    <p className="truncate text-sm font-semibold text-osrs-text" title={alert.name}>{alert.name}</p>
                                                                    {alert.isTrackingFlip && <span className="badge bg-osrs-yellow/10 text-osrs-yellow"><DollarSign className="h-2.5 w-2.5" />Flip</span>}
                                                                    {distance?.isHot && <span className="badge bg-osrs-gold text-[#1d1608]">Near</span>}
                                                                </div>
                                                                <p className="mt-0.5 text-[11px] text-gray-500">
                                                                    {alert.priceType === 'buy' ? 'Buy price' : 'Sell price'} {alert.condition === 'below' || alert.alertType === AlertType.STOP_LOSS ? '≤' : '≥'} {alert.targetPrice.toLocaleString()}
                                                                    {distance && (
                                                                        <span className={`ml-1.5 font-mono ${distance.percentDiff > 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>
                                                                            {distance.percentDiff > 0 ? '+' : ''}{distance.percentDiff.toFixed(1)}% away
                                                                        </span>
                                                                    )}
                                                                </p>
                                                            </div>
                                                            <div className="flex shrink-0 items-center gap-0.5">
                                                                {alert.isTrackingFlip && (
                                                                    <button
                                                                        onClick={() => handleMarkAsSold(alert)}
                                                                        className="rounded-md p-1.5 text-osrs-green hover:bg-osrs-green/10"
                                                                        title="Mark as sold at the current price"
                                                                        aria-label="Mark as sold"
                                                                    >
                                                                        <ShieldCheck className="h-4 w-4" />
                                                                    </button>
                                                                )}
                                                                <button
                                                                    onClick={() => removeAlert(alert.id, alert.targetPrice)}
                                                                    className="rounded-md p-1.5 text-gray-500 hover:bg-osrs-red/10 hover:text-osrs-red"
                                                                    aria-label="Remove alert"
                                                                >
                                                                    <Trash2 className="h-4 w-4" />
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {/* Start → Now → Goal */}
                                                        <div className="mt-3 grid grid-cols-3 text-center">
                                                            <div>
                                                                <p className="text-[9px] uppercase tracking-wider text-gray-500">Start</p>
                                                                <p className="font-mono text-xs text-gray-400" title={alert.initialPrice.toLocaleString()}>{formatCompactGP(alert.initialPrice)}</p>
                                                            </div>
                                                            <div>
                                                                <p className="text-[9px] uppercase tracking-wider text-osrs-gold">Now</p>
                                                                <p className="font-mono text-sm font-semibold text-osrs-text" title={current?.toLocaleString()}>{current ? formatCompactGP(current) : '…'}</p>
                                                            </div>
                                                            <div>
                                                                <p className="text-[9px] uppercase tracking-wider text-gray-500">Goal</p>
                                                                <p className="font-mono text-xs font-semibold text-osrs-gold" title={alert.targetPrice.toLocaleString()}>{formatCompactGP(alert.targetPrice)}</p>
                                                            </div>
                                                        </div>
                                                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-osrs-bg">
                                                            <div
                                                                className={`h-full rounded-full transition-all duration-1000 ${alert.condition === 'below' ? 'bg-gradient-to-r from-osrs-gold to-osrs-red' : 'bg-gradient-to-r from-osrs-gold to-osrs-green'}`}
                                                                style={{ width: `${progress}%` }}
                                                            />
                                                        </div>

                                                        {/* Live flip P/L */}
                                                        {profitStats && (
                                                            <div className="mt-3 flex items-center justify-between rounded-md bg-osrs-bg/60 px-2.5 py-2 text-xs">
                                                                <span className="flex items-center gap-1.5 text-gray-400"><Coins className="h-3.5 w-3.5 text-osrs-gold" /> If sold now</span>
                                                                <span className="flex items-center gap-2">
                                                                    <span className={`font-mono font-semibold ${profitStats.totalProfit >= 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>
                                                                        {profitStats.totalProfit >= 0 ? '+' : ''}{formatCompactGP(Math.floor(profitStats.totalProfit))}
                                                                    </span>
                                                                    <span className="text-gray-600" title="Break-even sell price after tax">B/E {formatCompactGP(profitStats.breakEven)}</span>
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* Triggered Alerts */}
                                    {notifiedAlerts.length > 0 && (
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Targets hit</p>
                                                <button onClick={clearNotified} className="text-xs font-semibold text-osrs-orange hover:underline">Clear all</button>
                                            </div>
                                            {notifiedAlerts.map((alert) => (
                                                <div key={`${alert.id}-${alert.targetPrice}`} className="flex items-center justify-between rounded-lg border border-osrs-green/25 bg-osrs-green/5 px-3 py-2">
                                                    <div className="flex items-center gap-2.5">
                                                        <Bell className="h-3.5 w-3.5 fill-current text-osrs-green" />
                                                        <div>
                                                            <p className="text-xs font-semibold text-gray-200">{alert.name}</p>
                                                            <p className="font-mono text-[11px] text-gray-500">{alert.targetPrice.toLocaleString()} gp reached</p>
                                                        </div>
                                                    </div>
                                                    <button onClick={() => removeAlert(alert.id, alert.targetPrice)} className="rounded p-1 text-gray-500 hover:text-osrs-red" aria-label="Dismiss">
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="flex-1 space-y-4 overflow-y-auto p-4 custom-scrollbar">
                                <div className="card flex items-end justify-between p-4">
                                    <div>
                                        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Total profit</p>
                                        <p className={`font-mono text-2xl font-semibold ${sessionProfit >= 0 ? 'text-osrs-gold' : 'text-osrs-red'}`}>
                                            {sessionProfit >= 0 ? '+' : ''}{sessionProfit.toLocaleString()}<span className="ml-1 text-xs font-normal text-gray-500">gp</span>
                                        </p>
                                    </div>
                                    {history.length > 0 && (
                                        <button onClick={clearFlipHistory} className="text-xs font-semibold text-gray-500 hover:text-osrs-red">Reset ledger</button>
                                    )}
                                </div>

                                {history.length === 0 ? (
                                    <p className="py-10 text-center text-sm text-gray-500">
                                        No completed flips yet. Log a buy when setting an alert, then mark it as sold.
                                    </p>
                                ) : (
                                    <ul className="divide-y divide-osrs-border/60 overflow-hidden rounded-lg border border-osrs-border">
                                        {history.map((flip, i) => (
                                            <li key={i} className="flex items-center justify-between gap-3 bg-osrs-card px-3.5 py-3">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold text-osrs-text">{flip.name}</p>
                                                    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-gray-500">
                                                        {flip.quantity.toLocaleString()} × {formatCompactGP(flip.purchasePrice)}
                                                        <ArrowRight className="h-3 w-3" />
                                                        <span className="text-gray-300">{formatCompactGP(flip.sellPrice)}</span>
                                                        <span className="text-gray-600">· {new Date(flip.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                    </p>
                                                </div>
                                                <div className="shrink-0 text-right">
                                                    <p className={`font-mono text-sm font-semibold ${flip.profit >= 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>
                                                        {flip.profit >= 0 ? '+' : ''}{formatCompactGP(Math.floor(flip.profit))}
                                                    </p>
                                                    <p className="font-mono text-[11px] text-osrs-orange">{flip.roi.toFixed(1)}%</p>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )}

                        {/* Status footer */}
                        <div className="flex items-center justify-between border-t border-osrs-border bg-osrs-panel px-4 py-2.5 text-[11px] text-gray-500">
                            <span className="flex items-center gap-2">
                                <span className="relative flex h-2 w-2">
                                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-osrs-green opacity-50" />
                                    <span className="relative inline-flex h-2 w-2 rounded-full bg-osrs-green" />
                                </span>
                                Checking every 60s
                                {monitorStatus.lastCheck && <span className="font-mono text-gray-400">· {monitorStatus.lastCheck.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>}
                            </span>
                            <span className="flex items-center gap-1">
                                {settings.enableSound ? <Volume2 className="h-3.5 w-3.5 text-osrs-gold" /> : <VolumeX className="h-3.5 w-3.5" />}
                                {settings.enableSound ? 'Sound on' : 'Muted'}
                            </span>
                        </div>
                    </aside>
                </div>
            )}
        </>
    );
};

export default AlertSidebar;
