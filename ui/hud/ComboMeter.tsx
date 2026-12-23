import React, { useRef } from 'react';
import { combo, COMBO_WINDOW, comboTier } from '../../engine/systems/combo';
import { useRaf } from '../hooks/useRaf';

/** Hit counter under the minimap with its timer bar and the FINISHER! text. Per-frame values are written via refs. */
export const ComboMeter: React.FC = () => {
  const root = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const ring = useRef<HTMLElement>(null);
  const fin = useRef<HTMLDivElement>(null);
  const last = useRef({ stacks: -1, p: '', fin: false });
  useRaf(() => {
    const l = last.current;
    const on = combo.stacks > 0 && combo.t > 0;
    if (combo.stacks !== l.stacks) {
      l.stacks = combo.stacks;
      if (label.current) label.current.textContent = String(combo.stacks);
      if (root.current) { root.current.dataset.n = String(comboTier()); if (combo.stacks % 10 === 0) { root.current.classList.remove('combo-pop'); void root.current.offsetWidth; root.current.classList.add('combo-pop'); } }
    }
    if (root.current) root.current.style.opacity = on ? '1' : '0';
    const p = (Math.max(0, combo.t) / COMBO_WINDOW).toFixed(3);
    if (p !== l.p) { l.p = p; ring.current?.style.setProperty('--p', p); }
    const f = combo.finisher > 0;
    if (f !== l.fin) { l.fin = f; if (fin.current) { fin.current.style.opacity = f ? '1' : '0'; if (f) { fin.current.classList.remove('combo-fin'); void fin.current.offsetWidth; fin.current.classList.add('combo-fin'); } } }
  });
  return (
    <div className="combo pointer-events-none" data-testid="combo-meter">
      <div ref={root} data-n="0" className="combo-box" style={{ opacity: 0 }}>
        <b ref={label} className="combo-num">0</b>
        <span className="combo-word">HITS</span>
        <i ref={ring} className="combo-time" />
      </div>
      <div ref={fin} className="combo-finisher" style={{ opacity: 0 }}>FINISHER!</div>
    </div>
  );
};
