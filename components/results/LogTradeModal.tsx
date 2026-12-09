import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, NotebookPen, X } from 'lucide-react';
import Modal from '../Modal';
import ItemIcon from './ItemIcon';
import { Segmented } from '../ui';
import { addAlert, addCompletedFlip } from '../../services/alerts';
import { flipProfit } from '../../services/ledger';
import { calculateGeTax } from '../../utils/tax';
import { formatCompact, parseGP } from '../../utils/format';
import { AlertCategory, AlertType, ParsedItem } from '../../types';

type Mode = 'holding' | 'sold';

interface Props {
  item: ParsedItem;
  /** Scan budget, to suggest a quantity you could afford */
  budget?: number;
  onClose: () => void;
}

const fmt = (n: number) => (n > 0 ? n.toLocaleString() : '');

/**
 * Record a trade on a scan result without retyping it: either a buy you're still selling
 * (tracked in Market Watch until you mark it sold) or a finished flip (straight to the ledger).
 */
const LogTradeModal: React.FC<Props> = ({ item, budget, onClose }) => {
  // The buy limit, capped by what the scan budget affords
  const affordable = budget && item.buy > 0 ? Math.floor(budget / item.buy) : Infinity;
  const capped = Math.min(item.limit > 0 ? item.limit : Infinity, affordable);
  const suggestedQty = Number.isFinite(capped) ? Math.max(1, capped) : 1;

  const [mode, setMode] = useState<Mode>('holding');
  const [qty, setQty] = useState(fmt(suggestedQty));
  const [buy, setBuy] = useState(fmt(item.buy));
  const [sell, setSell] = useState(fmt(item.sell));
  const [done, setDone] = useState<Mode | null>(null);

  const q = parseGP(qty), b = parseGP(buy), s = parseGP(sell);
  const valid = q > 0 && b > 0 && s > 0;
  const profit = valid ? flipProfit(b, s, q) : null;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || profit === null) return;
    if (mode === 'sold') {
      addCompletedFlip({
        id: item.id, name: item.name, purchasePrice: b, sellPrice: s, quantity: q,
        profit, roi: ((s - calculateGeTax(s) - b) / b) * 100,
      });
    } else {
      addAlert({
        id: item.id, name: item.name, targetPrice: s, initialPrice: item.marketHigh || s,
        priceType: 'sell', condition: 'above', alertType: AlertType.PROFIT, category: AlertCategory.FLIPPING,
        isTrackingFlip: true, purchasePrice: b, quantity: q,
      });
    }
    setDone(mode);
  };

  return (
    <Modal onClose={onClose} label={`Log a trade of ${item.name}`} backdropClassName="z-[3000] p-4"
      className="panel trim-gold w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl animate-in">
      <div className="bg-osrs-card px-5 py-4 flex justify-between items-center border-b border-osrs-border">
        <h3 className="section-title flex items-center gap-2"><NotebookPen size={20} /> Log trade</h3>
        <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-white/5 hover:text-osrs-text" aria-label="Close"><X size={20} /></button>
      </div>

      {done ? (
        <div className="p-6 text-center" role="status">
          <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-osrs-green" />
          <p className="font-semibold text-osrs-text">
            {done === 'sold' ? 'Added to your profit & loss ledger.' : 'Tracking your buy in Market Watch.'}
          </p>
          <p className="mt-1 text-sm text-gray-400">
            {done === 'sold'
              ? `${q.toLocaleString()} × ${item.name} for ${profit! >= 0 ? '+' : ''}${formatCompact(profit!)} gp.`
              : 'It shows your live profit there. Mark it as sold when it goes and it moves to the ledger.'}
          </p>
          <div className="mt-5 flex gap-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1" data-autofocus>Done</button>
            <Link to="/ledger" onClick={onClose} className="btn-primary flex-1">Open ledger</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={save} className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <ItemIcon name={item.name} id={item.id} />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-osrs-text">{item.name}</p>
              <p className="text-xs text-gray-500">Prices filled in from this scan. Change them to what you actually paid.</p>
            </div>
          </div>

          <Segmented<Mode>
            value={mode}
            onChange={setMode}
            options={[{ value: 'holding', label: 'Bought, still selling' }, { value: 'sold', label: 'Bought and sold' }]}
          />

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label" htmlFor="trade-qty">Quantity</label>
              <input id="trade-qty" data-autofocus className="input font-mono" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="trade-buy">Bought at</label>
              <input id="trade-buy" className="input font-mono" inputMode="decimal" value={buy} onChange={e => setBuy(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="trade-sell">{mode === 'sold' ? 'Sold at' : 'Selling at'}</label>
              <input id="trade-sell" className="input font-mono" inputMode="decimal" value={sell} onChange={e => setSell(e.target.value)} />
            </div>
          </div>

          <p className="text-sm text-gray-400" aria-live="polite">
            {profit !== null ? (
              <>
                {mode === 'sold' ? 'Profit after tax' : 'Profit if it sells at that price'}:{' '}
                <span className={`font-mono font-semibold ${profit >= 0 ? 'text-osrs-green' : 'text-osrs-red'}`}>{profit >= 0 ? '+' : ''}{profit.toLocaleString()} gp</span>
                {item.limit > 0 && q > item.limit && <span className="block text-xs text-osrs-orange">More than the 4-hour buy limit of {item.limit.toLocaleString()}.</span>}
              </>
            ) : 'Enter a quantity and both prices (10k, 1.5m and so on work).'}
          </p>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
            <button type="submit" disabled={!valid} className="btn-primary flex-1">{mode === 'sold' ? 'Add to ledger' : 'Track buy'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export default LogTradeModal;
