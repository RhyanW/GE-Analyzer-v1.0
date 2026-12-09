import React, { useState } from 'react';
import { AlertTriangle, Bell, ShieldCheck, X } from 'lucide-react';
import Modal from '../Modal';
import ItemIcon from './ItemIcon';
import { addAlert } from '../../services/alerts';
import { breakEvenSellPrice } from '../../utils/tax';
import { AlertCategory, AlertType, ParsedItem, PriceAlert } from '../../types';

/**
 * Default alert target: 2% beyond the current price in the alert's direction,
 * so a new alert waits for a real move instead of firing on the next check.
 */
export const defaultAlertTarget = (currentPrice: number, condition: 'above' | 'below') =>
  condition === 'above' ? Math.ceil(currentPrice * 1.02) : Math.floor(currentPrice * 0.98);

const toggleCls = (on: boolean) =>
  `flex-1 py-1.5 rounded text-xs font-bold transition-all ${on ? 'bg-osrs-raised text-osrs-gold shadow-[inset_0_0_0_1px_rgb(var(--c-gold)/0.35)]' : 'text-gray-500 hover:text-gray-200'}`;

interface Props {
  item: ParsedItem;
  /** Alerts not yet triggered, to find a tracked flip's purchase price */
  activeAlerts: PriceAlert[];
  onClose: () => void;
}

/** Set a price alert on a result, optionally tracking a buy as an open flip. */
const AlertModal: React.FC<Props> = ({ item, activeAlerts, onClose }) => {
  const [target, setTarget] = useState(() => defaultAlertTarget(item.marketHigh, 'above'));
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const [priceType, setPriceType] = useState<'buy' | 'sell'>('sell');
  const [alertType, setAlertType] = useState<AlertType>(AlertType.PRICE);
  const [category, setCategory] = useState<AlertCategory>(AlertCategory.FLIPPING);
  const [logBuy, setLogBuy] = useState(false);
  const [purchasePrice, setPurchasePrice] = useState(item.marketLow);
  const [quantity, setQuantity] = useState(item.limit > 0 ? item.limit : 1);

  const preset = (kind: 'break-even' | 'roi-3' | 'stop-loss') => {
    const flip = activeAlerts.find(a => a.id === item.id && a.isTrackingFlip);
    const base = flip?.purchasePrice || item.marketLow;
    setPriceType('sell');
    if (kind === 'break-even') { setTarget(breakEvenSellPrice(base)); setCondition('above'); }
    if (kind === 'roi-3') { setTarget(Math.round(base * 1.03)); setCondition('above'); }
    if (kind === 'stop-loss') { setTarget(Math.round(base * 0.95)); setCondition('below'); }
  };

  const save = () => {
    addAlert({
      id: item.id,
      name: item.name,
      targetPrice: target,
      initialPrice: priceType === 'buy' ? item.marketLow : item.marketHigh,
      priceType,
      condition,
      alertType,
      category,
      isTrackingFlip: logBuy,
      purchasePrice: logBuy ? purchasePrice : undefined,
      quantity: logBuy ? quantity : undefined,
    });
    onClose();
  };

  return (
    <Modal onClose={onClose} label={`Price alert for ${item.name}`} backdropClassName="z-[3000] p-4"
      className="panel trim-gold w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl animate-in">
      <div className="bg-osrs-card px-5 py-4 flex justify-between items-center border-b border-osrs-border">
        <h3 className="section-title flex items-center gap-2"><Bell size={20} /> Set price alert</h3>
        <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-white/5 hover:text-osrs-text" aria-label="Close"><X size={20} /></button>
      </div>

      <div className="p-6 space-y-4">
        <div className="flex items-center gap-3">
          <ItemIcon name={item.name} id={item.id} />
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-osrs-text leading-tight">{item.name}</h2>
            {(item.volume ?? 0) < 1000 && (
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-osrs-orange">
                <AlertTriangle size={11} /> Low volume: alerts may be slow to trigger
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <span className="label !mb-0">Alert when price is</span>
          <div className="flex gap-1 bg-osrs-bg/70 p-1 rounded-lg border border-osrs-border" role="group">
            <button type="button" aria-pressed={condition === 'above'} onClick={() => setCondition('above')} className={toggleCls(condition === 'above')}>Above or equal</button>
            <button type="button" aria-pressed={condition === 'below'} onClick={() => setCondition('below')} className={toggleCls(condition === 'below')}>Below or equal</button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="label !mb-0">On price</span>
          <div className="flex gap-1 bg-osrs-bg/70 p-1 rounded-lg border border-osrs-border" role="group">
            <button type="button" aria-pressed={priceType === 'buy'} className={toggleCls(priceType === 'buy')}
              onClick={() => { setPriceType('buy'); setTarget(defaultAlertTarget(item.marketLow, condition)); }}>Buy (offer)</button>
            <button type="button" aria-pressed={priceType === 'sell'} className={toggleCls(priceType === 'sell')}
              onClick={() => { setPriceType('sell'); setTarget(defaultAlertTarget(item.marketHigh, condition)); }}>Sell (request)</button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="label !mb-0">Quick presets</span>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => preset('break-even')} className="chip justify-center !text-[11px] font-semibold">Break-even</button>
            <button type="button" onClick={() => preset('roi-3')} className="chip justify-center !text-[11px] font-semibold">3% ROI</button>
            <button type="button" onClick={() => preset('stop-loss')} className="chip justify-center !text-[11px] font-semibold hover:!border-osrs-red/60 hover:!text-osrs-red">Stop loss</button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="label !mb-0">Alert type / category</span>
          <div className="grid grid-cols-2 gap-2">
            <select aria-label="Alert type" value={alertType} onChange={e => setAlertType(e.target.value as AlertType)} className="input !px-2.5 !py-1.5 text-xs">
              {Object.values(AlertType).map(v => <option key={v} value={v}>{v}</option>)}
            </select>
            <select aria-label="Alert category" value={category} onChange={e => setCategory(e.target.value as AlertCategory)} className="input !px-2.5 !py-1.5 text-xs">
              {Object.values(AlertCategory).map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-osrs-border/30">
          <label className="flex cursor-pointer items-center gap-2 group">
            <input type="checkbox" className="peer sr-only" checked={logBuy} onChange={e => setLogBuy(e.target.checked)} />
            <span className={`w-4 h-4 rounded border flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-osrs-gold/50 ${logBuy ? 'bg-osrs-gold border-osrs-gold' : 'border-osrs-border-strong group-hover:border-osrs-gold/50'}`}>
              {logBuy && <ShieldCheck size={12} className="text-black" />}
            </span>
            <span className="text-xs font-bold text-gray-300">Also track a buy (open flip)</span>
          </label>
          {logBuy && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="label !mb-0 !text-[10px]" htmlFor="alert-buy-price">Bought at</label>
                <input id="alert-buy-price" type="number" value={purchasePrice} onChange={e => setPurchasePrice(Number(e.target.value))} className="input !px-2.5 !py-1.5 text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <label className="label !mb-0 !text-[10px]" htmlFor="alert-qty">Quantity</label>
                <input id="alert-qty" type="number" value={quantity} onChange={e => setQuantity(Number(e.target.value))} className="input !px-2.5 !py-1.5 text-xs font-mono" />
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label className="label !mb-0" htmlFor="alert-target">Target price (gp)</label>
          <input id="alert-target" data-autofocus type="number" value={target} onChange={e => setTarget(Number(e.target.value))} className="input font-mono" />
          <div className="flex gap-2">
            {[1000, 10000, 100000].map(n => (
              <button key={n} type="button" onClick={() => setTarget(t => t + n)} className="chip !text-[11px] font-mono">+{n / 1000}k</button>
            ))}
            <button type="button" onClick={() => setTarget(t => Math.max(0, t - 1000))} className="chip !text-[11px] font-mono ml-auto">-1k</button>
          </div>
        </div>

        <p className="text-[11px] leading-relaxed text-gray-500">
          Checked every minute while this app is open in a tab. Nothing is checked once every tab is closed.
        </p>
      </div>

      <div className="px-5 py-4 bg-osrs-card border-t border-osrs-border flex gap-3">
        <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
        <button type="button" onClick={save} className="btn-primary flex-1">Set alert</button>
      </div>
    </Modal>
  );
};

export default AlertModal;
