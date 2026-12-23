// Run Upgrades: every reward card picked this run, the stat totals they add up to, and the abilities they grant.
// Opens with Tab / the HUD button / the pause menu; Esc closes (ui/uiStore closeTopOverlay). Re-renders only when a card is picked.
import React, { useMemo } from 'react';
import { useGameStore, HP_INFLATE, STAT_CAPS } from '../../store';
import { useUiStore } from '../uiStore';
import { Modal } from '../components/Modal';
import { Layers } from '../components/GoldIcons';
import { RARITY_COLOR, RARITY_LIGHT, RARITY_NAME } from '../theme';
import { DASH_MODS } from '../../dashMods';
import { ARCANA_NUMERAL, DASH_CARD_MAX, DEFIANCE_MAX, POTION_CD_CAP } from '../../engine/runCards';
import type { Upgrade, UpgradeType } from '../../types';

const ABILITY_TYPES = new Set<UpgradeType>(['SPECIAL', 'DEATH_DEFIANCE', 'AEGIS', 'RESTORE', 'ULT_FILL']);
const pct = (v: number): string => `${Math.round(v * 1000) / 10}%`;

interface Line { key: string; text: string; note?: string }

/** Sums the picked cards with the same formulas / caps the game applies (store.selectUpgrade, calculateStats STAT_CAPS, runCards). */
export function runTotals(picks: Upgrade[]): Line[] {
  const add: Partial<Record<UpgradeType, number>> = {};
  const mul: Partial<Record<UpgradeType, number>> = {};   // damage / speed / attack speed / knockback compound: base += base * v
  const n: Partial<Record<UpgradeType, number>> = {};
  for (const u of picks) {
    n[u.type] = (n[u.type] ?? 0) + 1;
    add[u.type] = (add[u.type] ?? 0) + u.value;
    mul[u.type] = (mul[u.type] ?? 1) * (1 + u.value);
  }
  const out: Line[] = [];
  const has = (t: UpgradeType) => (n[t] ?? 0) > 0;
  const m = (t: UpgradeType, label: string) => { if (has(t)) out.push({ key: t, text: `+${pct((mul[t] ?? 1) - 1)} ${label}` }); };
  const a = (t: UpgradeType, label: string, fmt: (v: number) => string = (v) => `+${pct(v)}`) => { if (has(t)) out.push({ key: t, text: `${fmt(add[t] ?? 0)} ${label}` }); };
  const capped = (t: UpgradeType, label: string, cap: number, sign: '+' | '-', note: string) => {
    if (!has(t)) return;
    const v = add[t] ?? 0, over = v > cap + 1e-9;
    out.push({ key: t, text: `${sign}${pct(Math.min(cap, v))} ${label}`, note: over ? `${note} cap ${pct(cap)}` : undefined });
  };
  m('DAMAGE', 'damage');
  if (has('HEALTH')) out.push({ key: 'HEALTH', text: `+${Math.round((add.HEALTH ?? 0) * HP_INFLATE)} max HP` });
  a('DEFENSE', 'defense', (v) => `+${v}`);
  m('FIRE_RATE', 'attack speed');
  m('SPEED', 'move speed');
  a('CRIT_RATE', 'crit chance');
  a('CRIT_DAMAGE', 'crit damage');
  capped('COOLDOWN', 'skill CD', STAT_CAPS.cooldownReduction, '-', 'total');
  m('KNOCKBACK', 'knockback');
  capped('LIFESTEAL', 'lifesteal', STAT_CAPS.lifeSteal, '+', 'total');
  capped('DMG_REDUCE', 'damage taken', 0.8, '-', 'total');
  a('MAX_MANA', 'max mana', (v) => `+${v}`);
  a('MANA_REGEN', 'mana / s', (v) => `+${Math.round(v * 10) / 10}`);
  if (has('DASH_COOLDOWN')) {
    const st = Math.min(DASH_CARD_MAX, n.DASH_COOLDOWN ?? 0);
    out.push({ key: 'DASH_COOLDOWN', text: `Dash CD -${st * 10}%`, note: st >= DASH_CARD_MAX ? `max ${DASH_CARD_MAX * 10}%` : undefined });
  }
  if (has('DASH_CHARM')) out.push({ key: 'DASH_CHARM', text: `Dash Charm: ${DASH_MODS[add.DASH_CHARM ?? 0]?.name ?? '?'}`, note: 'one per run' });
  if (has('POTION_CD')) {
    const v = add.POTION_CD ?? 0;
    out.push({ key: 'POTION_CD', text: `Potion CD -${pct(Math.min(POTION_CD_CAP, v))}`, note: v >= POTION_CD_CAP - 1e-6 ? `max ${pct(POTION_CD_CAP)}` : undefined });
  }
  if (has('DEATH_DEFIANCE')) out.push({ key: 'DEATH_DEFIANCE', text: `Death Defiance x${Math.min(DEFIANCE_MAX, n.DEATH_DEFIANCE ?? 0)}`, note: (n.DEATH_DEFIANCE ?? 0) >= DEFIANCE_MAX ? 'max' : undefined });
  if (has('AEGIS')) out.push({ key: 'AEGIS', text: `Aegis x${n.AEGIS}` });
  return out;
}

interface Group { key: string; card: Upgrade; count: number }
function groupPicks(picks: Upgrade[]): Group[] {
  const map = new Map<string, Group>();
  for (const u of picks) {
    const key = `${u.type}|${u.special ?? ''}|${u.tier ?? u.rarity}`;
    const g = map.get(key);
    if (g) g.count++; else map.set(key, { key, card: u, count: 1 });
  }
  return [...map.values()];
}

const CardRow: React.FC<{ g: Group }> = ({ g }) => {
  const c = g.card, col = RARITY_COLOR[c.rarity];
  const numeral = ARCANA_NUMERAL[c.special ?? c.type];
  return (
    <div className="row" data-testid="run-card">
      <div className="ru-mark" style={{ background: `${col}55` }}>{numeral ?? '★'}</div>
      <div className="row-main">
        <div className="row-name" style={{ color: RARITY_LIGHT[c.rarity] }}>{c.name}{g.count > 1 && ` x${g.count}`}</div>
        <div className="row-sub">{c.description}</div>
      </div>
      <span className="tag">{RARITY_NAME[c.rarity]}</span>
    </div>
  );
};

export const RunUpgradesDialog: React.FC = () => {
  const open = useUiStore((s) => s.runUpgradesOpen);
  const close = useUiStore((s) => s.openRunUpgrades);
  const picks = useGameStore((s) => s.runPicks);
  const totals = useMemo(() => runTotals(picks), [picks]);
  const { stats, abilities } = useMemo(() => {
    const all = groupPicks(picks);
    return { stats: all.filter((g) => !ABILITY_TYPES.has(g.card.type)), abilities: all.filter((g) => ABILITY_TYPES.has(g.card.type)) };
  }, [picks]);
  return (
    <Modal open={open} onClose={() => close(false)} title="Run Upgrades" icon={<Layers size={30} />} width="36rem" z={250} full>
      {picks.length === 0 ? (
        <div className="soft text-center py-8" data-testid="run-upgrades-empty">No upgrades yet</div>
      ) : (
        <div className="ru" data-testid="run-upgrades">
          <div className="sec">Totals <small>{picks.length} card{picks.length === 1 ? '' : 's'}</small></div>
          <div className="ru-totals" data-testid="run-totals">
            {totals.map((l) => <div key={l.key}>{l.text} {l.note && <em>({l.note})</em>}</div>)}
          </div>
          {stats.length > 0 && (<>
            <div className="sec">Cards</div>
            {stats.map((g) => <CardRow key={g.key} g={g} />)}
          </>)}
          {abilities.length > 0 && (<>
            <div className="sec">Abilities</div>
            <div className="ru" data-testid="run-abilities">{abilities.map((g) => <CardRow key={g.key} g={g} />)}</div>
          </>)}
        </div>
      )}
    </Modal>
  );
};
