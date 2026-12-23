import React, { useRef } from 'react';
import { world } from '../../engine/world';
import { useRaf } from '../hooks/useRaf';

/** Layer colours of a boss's stacked HP bars, from the LAST bar (index 0, shown when the boss is nearly dead) up to the first one (owner 2026-10-31: bosses have x5 HP, drawn as 5 bars in different colours). */
const LAYER_COL = ['#e0453b', '#f08a2c', '#f2cf3a', '#5cc85e', '#46a8ff', '#a27bff', '#ff7bd0'];
export const layerCol = (i: number): string => LAYER_COL[i % LAYER_COL.length];

/** Boss bar: name, wide health bar with its layer count, stagger / interrupt meters, phase dots and a delayed damage trail.
 *  `illusion` = index of a Void Herald illusion: the same bar (name, X/X, pips) over the decoy, to confuse the player. */
export const BossBar: React.FC<{ illusion?: number }> = ({ illusion }) => {
  const root = useRef<HTMLDivElement>(null);
  const hp = useRef<HTMLDivElement>(null);
  const trail = useRef<HTMLDivElement>(null);
  const shRow = useRef<HTMLDivElement>(null), shFill = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const val = useRef<HTMLSpanElement>(null), lay = useRef<HTMLSpanElement>(null), track = useRef<HTMLDivElement>(null);
  const pips = useRef<(HTMLElement | null)[]>([]);
  const stag = useRef<HTMLDivElement>(null);
  const stagLbl = useRef<HTMLDivElement>(null);
  const abil = useRef<HTMLDivElement>(null);
  const intRow = useRef<HTMLDivElement>(null), intFill = useRef<HTMLDivElement>(null), intLbl = useRef<HTMLSpanElement>(null);
  const st = useRef({ active: false, hp: '', trail: 1, trailS: '', name: '', title: '', val: -1, layer: -1, phase: -1, stag: '', staggered: false, abil: '', abilOn: false, int: '', intOn: false, intLbl: '' });

  const view = useRef({ ...world.boss });   // reused copy of the boss hud for an illusion's bar (no per-frame alloc)
  useRaf((dt) => {
    const B = world.boss, s = st.current;
    const I = illusion === undefined ? null : world.illusionBars[illusion];
    let b = B;
    if (I) { b = Object.assign(view.current, B); b.hp = I.hp; b.maxHp = I.maxHp; b.sx = I.sx; b.sy = I.sy; b.onScreen = I.onScreen; }
    const on = B.active && (!I || I.active);
    if (on !== s.active) {
      s.active = on;
      if (root.current) root.current.style.display = on ? 'block' : 'none';
      if (on) { s.trail = b.hp / Math.max(1, b.maxHp); s.name = ''; s.title = ''; }
    }
    if (!on) return;
    if (I && !I.onScreen) { if (root.current) root.current.style.opacity = '0'; return; }
    // the Herald's illusion bars float over the decoys (the real bar lives in the HUD's top-centre stack)
    if (root.current && I) {
      const r = root.current, W = window.innerWidth, H = window.innerHeight, hw = r.offsetWidth / 2;
      const x = b.onScreen ? Math.min(W - hw - 8, Math.max(hw + 8, b.sx)) : W / 2;
      const y = b.onScreen ? Math.min(H - 40, Math.max(r.offsetHeight + 150, b.sy)) : r.offsetHeight + 150;
      r.style.transform = `translate(${(x - hw).toFixed(1)}px, ${(y - r.offsetHeight).toFixed(1)}px)`;
      r.style.opacity = b.onScreen ? '1' : '0.85';
    }
    {   // absorb shield row (light blue, tenths): only for the real boss bar, never an illusion's
      const fsh = !I && B.shield > 0 && B.shieldMax > 0 ? Math.min(1, B.shield / B.shieldMax) : 0;
      if (shRow.current) shRow.current.style.visibility = fsh > 0 ? 'visible' : 'hidden';
      if (shFill.current && fsh > 0) shFill.current.style.width = `${fsh * 100}%`;
    }
    // stacked bars (bosses): `layers` bars of equal size; the front one drains, the one behind it shows its own colour
    const L = I ? 1 : Math.max(1, b.layers | 0), seg = Math.max(1, b.maxHp) / L;
    const layer = L > 1 ? Math.max(1, Math.min(L, Math.ceil(b.hp / seg - 1e-6))) : 1;
    const f = L > 1 ? Math.max(0, Math.min(1, (b.hp - (layer - 1) * seg) / seg)) : Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
    const tot = Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
    if (layer !== s.layer) {
      s.layer = layer;
      if (L > 1) {
        if (hp.current) hp.current.style.background = layerCol(layer - 1);
        if (track.current) { if (layer > 1) track.current.style.setProperty('background', layerCol(layer - 2), 'important'); else track.current.style.removeProperty('background'); }   // (beats the stylesheet's track colour)
        if (lay.current) { lay.current.textContent = `x${layer}`; lay.current.style.display = 'inline'; lay.current.style.color = '#fff'; }
      } else if (lay.current) lay.current.style.display = 'none';
    }
    const fs = f.toFixed(4);
    if (hp.current && fs !== s.hp) { s.hp = fs; hp.current.style.width = `${f * 100}%`; }
    // damage trail: waits, then drains toward real hp (total fraction; mapped into the front bar)
    if (s.trail > tot) s.trail = Math.max(tot, s.trail - dt * 0.18); else s.trail = tot;
    const tl = L > 1 ? Math.max(0, Math.min(1, (s.trail * L - (layer - 1)))) : s.trail;
    const ts = tl.toFixed(4);
    if (trail.current && ts !== s.trailS) { s.trailS = ts; trail.current.style.width = `${tl * 100}%`; }
    if (name.current && b.name !== s.name) { s.name = b.name; name.current.textContent = b.name; }
    if (title.current && b.title !== s.title) { s.title = b.title; title.current.textContent = b.title; }
    const v = Math.ceil(b.hp);
    if (val.current && v !== s.val) { s.val = v; val.current.textContent = `${v.toLocaleString()} / ${Math.ceil(b.maxHp).toLocaleString()}`; }
    const sf = Math.max(0, Math.min(1, b.stagger));
    const sfs = b.staggered ? '1' : sf.toFixed(3);
    if (stag.current && sfs !== s.stag) { s.stag = sfs; stag.current.style.width = `${(b.staggered ? 1 : sf) * 100}%`; }
    if (b.staggered !== s.staggered) {
      s.staggered = b.staggered;
      if (stag.current) stag.current.style.background = b.staggered ? 'linear-gradient(180deg,#ffffff,#ff9a3a)' : 'linear-gradient(180deg,#fff27a,#e0a810)';
      if (stagLbl.current) stagLbl.current.style.opacity = b.staggered ? '1' : '0';
    }
    const ab = !I && b.abilityT > 0 && !!b.ability;
    if (abil.current) {
      if (b.ability !== s.abil) { s.abil = b.ability; abil.current.textContent = b.ability; }
      if (ab !== s.abilOn) { s.abilOn = ab; abil.current.style.opacity = ab ? '1' : '0'; abil.current.style.transform = ab ? 'scale(1)' : 'scale(.8)'; }
    }
    {   // interrupt meter (systems/interrupt.ts): only while the boss casts something stoppable
      const io = !I && b.interruptOn, fi = io ? Math.max(0, Math.min(1, b.interrupt)) : 0, fk = fi.toFixed(3);
      if (io !== s.intOn) { s.intOn = io; if (intRow.current) intRow.current.style.opacity = io ? '1' : '0'; }
      if (io && fk !== s.int) { s.int = fk; if (intFill.current) intFill.current.style.width = `${fi * 100}%`; }
      if (io && b.interruptLabel !== s.intLbl) { s.intLbl = b.interruptLabel; if (intLbl.current) intLbl.current.textContent = `Interrupt · ${b.interruptLabel}`; }
    }
    if (b.phase !== s.phase) {
      s.phase = b.phase;
      pips.current.forEach((el, i) => { if (el) el.dataset.on = i <= b.phase ? '1' : '0'; });
    }
  });

  return (
    <div ref={root} style={{ display: 'none' }} id={illusion === undefined ? 'boss-bar-main' : undefined} data-testid={illusion === undefined ? 'boss-bar' : 'boss-bar-illusion'} className={`bb-slim ${illusion === undefined ? 'bb-top' : 'bb-decoy'}`}>
      <div ref={abil} data-testid="boss-ability" className="bb-ability" style={{ opacity: 0 }} />
      <div className="bb-name"><span ref={name} className="bb-n" /><span ref={title} className="bb-t" /></div>
      <div className="bb-bar">
        <div ref={shRow} className="bb-shield" data-testid="boss-shield" style={{ visibility: 'hidden' }}>
          <div ref={shFill} className="bb-shield-fill" style={{ width: '0%' }} />
        </div>
        <div ref={track} className="bb-track">
          <div ref={trail} className="bb-trail" style={{ width: '100%' }} />
          <div ref={hp} className="bb-fill" style={{ width: '100%' }} />
          <div className="bb-val"><span ref={val} /><span ref={lay} className="bb-layers" style={{ display: 'none' }} /></div>
        </div>
      </div>
      <div className="meter bb-stagger" title="Stagger"><div ref={stag} data-testid="stagger-bar" style={{ width: '0%', background: '#fff6e0' }} /></div>
      <div ref={intRow} className="bb-interrupt" data-testid="boss-interrupt" style={{ opacity: 0 }}>
        <span ref={intLbl} />
        <div className="meter"><div ref={intFill} data-testid="interrupt-bar" style={{ width: '0%', background: '#7fd3ff' }} /></div>
      </div>
      <div ref={stagLbl} className="bb-staggered" style={{ opacity: 0 }}>Staggered</div>
      <div className="bb-pips">{[0, 1, 2].map((i) => <i key={i} ref={(el) => { pips.current[i] = el; }} data-on="0" className="boss-pip" />)}</div>
    </div>
  );
};
