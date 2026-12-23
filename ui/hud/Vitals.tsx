import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { useGameStore } from '../../store';
import { world } from '../../engine/world';
import { useRaf } from '../hooks/useRaf';
import { runCards } from '../../engine/runCards';
import { heroFace } from '../lib/heroArt';
import { BuffTray } from './BuffTray';
import { PlayerPlate } from './TopBars';

/** Top-left: portrait (the ring round it is the EXP to the next level) + level, HP / MP bars, buffs and debuffs under them.
 *  Per-frame values go through refs. */
export const Vitals: React.FC = () => {
  const level = useGameStore((s) => s.level);
  const hero = useGameStore((s) => s.hero);
  const xp = useGameStore((s) => s.experience), need = useGameStore((s) => s.experienceToNextLevel);
  const maxHp = useGameStore((s) => s.stats.maxHealth), maxMp = useGameStore((s) => s.stats.maxMana);
  const mx = useRef({ hp: maxHp, mp: maxMp }); mx.current.hp = maxHp; mx.current.mp = maxMp;
  const hp = useRef<HTMLDivElement>(null), mp = useRef<HTMLDivElement>(null);
  const hpT = useRef<HTMLSpanElement>(null), mpT = useRef<HTMLSpanElement>(null);
  const dd = useRef<HTMLSpanElement>(null);
  const last = useRef({ hp: '', mp: '', ht: '', mt: '', low: false, dd: -1 });
  useRaf(() => {
    const p = world.player, l = last.current;
    const fh = Math.min(1, Math.max(0, p.hp / Math.max(1, mx.current.hp))), fm = Math.min(1, Math.max(0, p.mana / Math.max(1, mx.current.mp)));
    const sh = fh.toFixed(3), sm = fm.toFixed(3);
    if (sh !== l.hp && hp.current) { l.hp = sh; hp.current.style.setProperty('--fill', sh); }
    if (sm !== l.mp && mp.current) { l.mp = sm; mp.current.style.setProperty('--fill', sm); }
    const ht = `${Math.ceil(Math.max(0, p.hp))} / ${Math.round(mx.current.hp)}`, mt = `${Math.ceil(Math.max(0, p.mana))} / ${Math.round(mx.current.mp)}`;
    if (ht !== l.ht && hpT.current) { l.ht = ht; hpT.current.textContent = ht; }
    if (mt !== l.mt && mpT.current) { l.mt = mt; mpT.current.textContent = mt; }
    if (runCards.defiance !== l.dd && dd.current) { l.dd = runCards.defiance; dd.current.style.display = l.dd > 0 ? '' : 'none'; dd.current.textContent = `\u2625 \u00d7${l.dd}`; }
    const low = fh < 0.3 && p.alive;
    if (low !== l.low && hp.current) { l.low = low; hp.current.dataset.low = low ? '1' : '0'; }
  });
  const f = Math.min(1, Math.max(0, xp / Math.max(1, need)));
  return (
    <div className="vitals pe" data-testid="vital-bars">
      <div className="vt-face" style={{ ['--xp' as any]: f }} data-testid="exp-strip" title={`${hero} · Level ${level} · EXP ${(f * 100).toFixed(1)}%`}>
        <span className="vt-img" style={{ backgroundImage: `url(${heroFace(hero)})` }} />
        <motion.b key={level} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="vt-lv">{level}</motion.b>
      </div>
      <div className="vt-col">
        <div ref={hp} className="vt-bar hp" data-low="0"><i /><span ref={hpT} /></div>
        <div ref={mp} className="vt-bar mp"><i /><span ref={mpT} /></div>
        <div className="vt-buffs">
          <span ref={dd} className="vt-dd" title="Death Defiance charges" style={{ display: 'none' }} />
          <PlayerPlate />
          <BuffTray />
        </div>
      </div>
    </div>
  );
};
