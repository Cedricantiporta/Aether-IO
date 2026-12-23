import React, { useEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ELIXIRS, ELIXIR_IDS, elixirItem, type ElixirId } from '../../elixirs';
import { ItemArt } from '../components/ItemArt';
import { StatusIcon } from '../components/StatusIcon';
import type { LucideIcon } from '../components/GoldIcons';
import { Crosshair, Wand2, Axe, Sword, Swords, Wind, Megaphone, Mountain, Star, Anchor, VolumeX, ShieldOff, EyeOff, Flame, Droplet, Skull, ChevronsDown } from '../components/GoldIcons';
import { envSlow } from '../../engine/systems/zones';
import { titleOf } from '../../achievements';
import { useUiStore } from '../uiStore';
import { useGameStore } from '../../store';
import { world } from '../../engine/world';
import { useRaf } from '../hooks/useRaf';
import { tip } from '../components/Tooltip';
import { SimpleTip } from '../components/ItemTip';
import type { HeroClass, Item } from '../../types';

export const HERO_ICON: Record<HeroClass, LucideIcon> = { ARCHER: Crosshair, WIZARD: Wand2, BARBARIAN: Axe, KNIGHT: Sword, NECROMANCER: Skull };

const BuffSlot: React.FC<{ id: string; icon: React.ReactNode; label: string; color: string; refs: React.MutableRefObject<Record<string, HTMLElement | null>> }> = ({ id, icon, label, color, refs }) => (
  <div ref={(el) => { refs.current[id] = el; }} className="buff-slot" data-on="0" style={{ color }} {...tip(<SimpleTip title={label} sub="Active buff" color={color} />)}>
    <span data-ic style={{ display: 'grid', width: '100%', height: '100%', placeItems: 'center' }}><StatusIcon type={id} size="88%" fallback={icon} /></span><span data-t />
  </div>
);

const DEBUFFS: { id: string; icon: React.ReactNode; color: string; label: string; body: string; get: () => number }[] = [
  { id: 'stun', icon: <Star size={14} />, color: '#ffd23a', label: 'Stunned', body: 'Cannot move, attack or use skills.', get: () => world.player.stunT },
  { id: 'root', icon: <Anchor size={14} />, color: '#c8a050', label: 'Rooted', body: 'Cannot move. Dash cleanses it.', get: () => world.player.rootT },
  { id: 'silence', icon: <VolumeX size={14} />, color: '#c084fc', label: 'Silenced', body: 'Skills and ultimate disabled. Basic attacks still work.', get: () => world.player.silenceT },
  { id: 'defdown', icon: <ShieldOff size={14} />, color: '#a855f7', label: 'Cursed', body: 'Defense reduced by 30%.', get: () => world.player.defDownT },
  { id: 'blind', icon: <EyeOff size={14} />, color: '#9ca3af', label: 'Blinded', body: 'Your vision is darkened.', get: () => world.player.blindT },
  { id: 'burn', icon: <Flame size={14} />, color: '#ff7a1a', label: 'Burning', body: 'Taking fire damage over time.', get: () => world.player.burnT },
  { id: 'poison', icon: <Skull size={14} />, color: '#84cc16', label: 'Poisoned', body: 'Taking poison damage over time.', get: () => world.player.poisonT },
  { id: 'bleed', icon: <Droplet size={14} />, color: '#ef4444', label: 'Bleeding', body: 'Taking bleed damage over time.', get: () => world.player.bleedT },
  { id: 'atkdown', icon: <Swords size={14} />, color: '#cbd5e1', label: 'Weakened', body: 'Your attack is reduced.', get: () => (world.player.buffDmg < 0 ? world.player.buffT : 0) },
  { id: 'slow', icon: <ChevronsDown size={14} />, color: '#60a5fa', label: 'Slowed', body: 'Movement speed cut by 45% (60% from bosses). Dash cleanses it. Frost resistance shortens it.', get: () => (world.player.slowT > 0 ? world.player.slowT : envSlow < 0.99 ? 0.01 : 0) },
];

/** Debuff icons with remaining-time under the HP strip (compact on phones). */
const DebuffRow: React.FC = () => {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const last = useRef<Record<string, string>>({});
  useRaf(() => {
    for (const d of DEBUFFS) {
      const el = refs.current[d.id]; if (!el) continue;
      const v = d.get();
      const text = v > 0.05 ? v.toFixed(1) : v > 0 ? '' : '';
      const key = v > 0 ? `1${text}` : '0';
      if (last.current[d.id] === key) continue;
      last.current[d.id] = key;
      el.dataset.on = v > 0 ? '1' : '0';
      const t = el.querySelector('[data-t]'); if (t) t.textContent = text;
    }
  });
  return (
    <div className="debuff-row" data-testid="debuff-row">
      {DEBUFFS.map((d) => (
        <div key={d.id} ref={(el) => { refs.current[d.id] = el; }} className="debuff-slot" data-on="0" data-debuff={d.id} style={{ ['--dc' as any]: d.color }} {...tip(<SimpleTip title={d.label} sub="Debuff" color={d.color} body={d.body} />)}>
          <span style={{ display: 'grid', width: '100%', height: '100%', placeItems: 'center' }}><StatusIcon type={d.id} size="100%" fallback={d.icon} /></span><span data-t />
        </div>
      ))}
    </div>
  );
};

export const PlayerPlate: React.FC = () => {
  const title = useGameStore((s) => titleOf(s.meta.title));
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const last = useRef<Record<string, string>>({});
  useRaf(() => {
    const p = world.player;
    const vals: Record<string, number> = { cry: p.cryT, rage: p.rageT, whirl: p.whirlT, titan: p.titanT };
    for (const k in vals) {
      const el = refs.current[k]; if (!el) continue;
      const v = vals[k];
      const text = v > 0 ? v.toFixed(1) : '';
      if (last.current[k] === text) continue;
      last.current[k] = text;
      el.dataset.on = v > 0 ? '1' : '0';
      const t = el.querySelector('[data-t]'); if (t) t.textContent = text;
    }
  });
  return (
    <div className="pplate">
      <BuffSlot id="cry" refs={refs} color="#ffb04a" label="Battle Cry (+30% damage)" icon={<Megaphone size={15} />} />
      <BuffSlot id="rage" refs={refs} color="#ff6a5a" label="Rage" icon={<Swords size={15} />} />
      <BuffSlot id="whirl" refs={refs} color="#ffd27a" label="Whirlwind" icon={<Wind size={15} />} />
      <BuffSlot id="titan" refs={refs} color="#ff8a3a" label="Titan's Wrath" icon={<Mountain size={15} />} />
      <DebuffRow />
      <ElixirRow />
      {title && <span className="tp-title" data-testid="hero-title">{title}</span>}
    </div>
  );
};

/** Elixir buffs: active this run (solid) and drunk in town, waiting for the next run (dashed). Changes rarely (selectors only). */
const ElixirRow: React.FC = () => {
  const { run, next } = useGameStore(useShallow((s) => ({ run: s.elixirsRun, next: s.elixirsNext })));
  const samples = useMemo(() => Object.fromEntries(ELIXIR_IDS.map((k) => [k, elixirItem(k)])) as Record<ElixirId, Item>, []);
  if (!run.length && !next.length) return null;
  return (
    <div className="elixir-hud" data-testid="elixir-hud">
      {run.map((k) => <span key={'r' + k} {...tip(<SimpleTip title={ELIXIRS[k].name} sub="Active this run" color={ELIXIRS[k].color} body={ELIXIRS[k].effect} />)}><ItemArt item={samples[k]} size={22} /></span>)}
      {next.map((k) => <span key={'n' + k} className="next" {...tip(<SimpleTip title={ELIXIRS[k].name} sub="Next run" color={ELIXIRS[k].color} body={`${ELIXIRS[k].effect} when your next run starts`} />)}><ItemArt item={samples[k]} size={22} /></span>)}
    </div>
  );
};

const Counter: React.FC<{ art: string; value: number; label: string }> = ({ art, value, label }) => {
  const el = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const e = el.current; if (!e) return;
    e.classList.remove('num-pop'); void e.offsetWidth; e.classList.add('num-pop');
  }, [value]);
  return (
    <div className="cpill pe" {...tip(<SimpleTip title={label} />)}>
      <img src={`${ART_BASE}art/ui/${art}.webp`} alt={label} draggable={false} />
      <span ref={el} className="val">{value.toLocaleString()}</span>
    </div>
  );
};
const ART_BASE = ((import.meta as any).env?.BASE_URL as string) || '/';

export const Currency: React.FC = () => {
  const gold = useGameStore((s) => s.gold);
  const gems = useGameStore((s) => s.gems);
  return (
    <div className="cur-row">
      <Counter art="hud_gold" value={gold} label="Gold" />
      <Counter art="hud_gem" value={gems} label="Gems" />
    </div>
  );
};

/** (owner) Gold / gems stay visible above any open window, shop, popup or summon (the HUD copy is hidden behind them). */
export const CurrencyFloat: React.FC = () => {
  const panel = useGameStore((s) => s.isShopOpen || s.isInventoryOpen || s.isCharacterSheetOpen);
  const overlay = useUiStore((s) => s.settingsOpen || s.codexOpen || s.collectionOpen || s.goalsOpen || s.questLogOpen || !!s.confirm || !!s.sellItem || !!s.buyItem || !!s.summonResults);
  if (!panel && !overlay) return null;
  return <div className="cur-float pe"><Currency /></div>;
};
