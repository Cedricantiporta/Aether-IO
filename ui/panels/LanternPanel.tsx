import React, { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store';
import { world } from '../../engine/world';
import { LANTERN_COST, LANTERN_MAX_LV, REFILL_PRICE } from '../../engine/caveData';
import { useLanternPanel, lanternLevel, oilMaxFor, refillLantern, upgradeLantern, freeRefillToday, caveBest } from '../../engine/systems/cave';
import { PanelHead } from '../components/Frame';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

/** Grit's lantern bench (crystal cave, Floor 1): refill the lantern (free once a day, then gold) and buy bigger lanterns
 *  (capacity tiers paid with gems OR shards). Opened by E at the bench; closes when you walk away. */
export const LanternPanel: React.FC = () => {
  const open = useLanternPanel((s) => s.open);
  const { gold, gems, materials, lv, best, heroLv } = useGameStore(useShallow((s) => ({ heroLv: s.level, gold: s.gold, gems: s.gems, materials: s.materials, lv: s.progress.caveLantern ?? 0, best: s.progress.caveBest ?? 1 })));
  const [, tick] = useState(0);
  useEffect(() => { if (!open) return; const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') useLanternPanel.setState({ open: false }); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!open) return null;
  void lv; void best;
  const L = lanternLevel(), cap = oilMaxFor(L), next = L < LANTERN_MAX_LV ? oilMaxFor(L + 1) : 0, cost = L < LANTERN_MAX_LV ? LANTERN_COST[L] : null;
  const oil = world.village.cave.oil, free = freeRefillToday(), price = REFILL_PRICE(L, heroLv), full = oil >= cap - 0.5;
  return (
    <div className="win-shade pe" style={{ zIndex: 60 }} onClick={() => useLanternPanel.setState({ open: false })} data-testid="lantern-panel">
      <div className="rpg-panel lan-card" onClick={(e) => e.stopPropagation()}>
        <PanelHead title="Grit's Lantern Bench" onClose={() => useLanternPanel.setState({ open: false })} />
        <div className="lan-body">
          <div className="soft">"Oil burns the whole trip, floor after floor. Run dry and the dark keeps your loot." Personal best: <b>Floor {caveBest()}</b></div>
          <div>Lantern <b>Lv {L + 1}</b> · capacity <b>{fmt(cap)}</b> · oil now <b>{fmt(oil)}</b></div>
          <div className="meter sun"><div style={{ width: `${Math.min(100, (oil / cap) * 100)}%` }} /></div>
          <button className="rpg-btn rpg-btn-primary pe" disabled={full || (!free && gold < price)} onClick={() => refillLantern()} data-testid="lantern-refill">{full ? 'Lantern is full' : free ? 'Refill (free today)' : `Refill · ${price.toLocaleString()} gold`}</button>
          <div className="sec">Bigger lantern</div>
          <div className="soft">Lv {L + 1}: capacity {fmt(cap)}.{next ? <> Bigger lanterns (100 gems a tier) are sold at the <b>Tech House</b>.</> : ' The biggest lantern there is.'}</div>
        </div>
      </div>
    </div>
  );
};
