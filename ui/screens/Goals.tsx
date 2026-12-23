// Goals panel (centred modal): Daily / Weekly goals with claim buttons + reset timers, and the permanent Achievements
// list with reward claiming and "Equip title". All state lives in store.meta (goals.ts); actions in goalsTracker.ts.
import React, { useEffect, useState } from 'react';
import { Modal } from '../components/Modal';
import { Tabs } from '../components/Tabs';
import { useUiStore } from '../uiStore';
import { useGameStore } from '../../store';
import { GoalGlyph } from '../components/MenuGlyphs';
import { CoinGlyph, GemGlyph } from '../components/SkillIcons';
import { DAILY_BONUS_GEMS, DAILY_BONUS_CRYSTALS, achCrystals, WEEKLY_BONUS, allClaimed, fmtDuration, goalClaimable, goalText, msToNextDay, msToNextWeek, rewardText, type GoalInst } from '../../goals';
import { ACHIEVEMENTS, type Achievement } from '../../achievements';
import { bonusReady, claimAchievement, claimBonus, claimGoal, equipTitle, flush } from '../../goalsTracker';

const TABS = ['DAILY', 'WEEKLY', 'ACHIEVEMENTS'] as const;
type Tab = typeof TABS[number];
const fmt = (n: number) => Math.floor(n).toLocaleString();

const Bar: React.FC<{ f: number }> = ({ f }) => <div className="meter sun"><div style={{ width: `${Math.min(1, Math.max(0, f)) * 100}%` }} /></div>;
const Claimed = () => <span className="soft">Claimed</span>;

const GoalRow: React.FC<{ g: GoalInst; weekly: boolean }> = ({ g, weekly }) => {
  const ready = goalClaimable(g);
  return (
    <div className={`row ${ready ? 'is-sel' : ''} ${g.claimed ? 'claimed' : ''}`} data-testid="goal-row">
      <div className={`mark ${g.claimed ? 'good' : ready ? 'sun' : ''}`}>{g.claimed ? '✓' : ready ? '!' : '◆'}</div>
      <div className="row-main">
        <div className="row-name">{goalText(g)}</div>
        <Bar f={g.progress / g.target} />
        <div className="row-sub">{fmt(g.progress)} / {fmt(g.target)}</div>
      </div>
      <div className="row-end">
        <span className="gl-reward">{g.reward.gold ? <CoinGlyph size={16} /> : g.reward.gems ? <GemGlyph size={16} /> : null}{rewardText(g.reward)}</span>
        {g.claimed ? <Claimed /> : <button className="rpg-btn rpg-btn-sm pe" disabled={!ready} onClick={() => claimGoal(weekly, g.id)} data-testid="goal-claim">Claim</button>}
      </div>
    </div>
  );
};

const GoalList: React.FC<{ weekly: boolean }> = ({ weekly }) => {
  const m = useGameStore((s) => s.meta);
  const list = weekly ? m.weekly : m.daily;
  const bonusDone = weekly ? m.weeklyBonus : m.dailyBonus;
  const ready = bonusReady(m, weekly), got = list.filter((g) => g.claimed).length;
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 15000); return () => clearInterval(t); }, []);
  const left = weekly ? msToNextWeek() : msToNextDay();
  const bonus = weekly ? rewardText(WEEKLY_BONUS) : rewardText({ crystals: DAILY_BONUS_CRYSTALS });
  return (
    <div className="gl" data-testid={weekly ? 'goals-weekly' : 'goals-daily'}>
      <div className="gl-head">
        <span>{got} / {list.length} claimed</span>
        <span data-testid="goals-reset">Resets in {fmtDuration(left)}</span>
      </div>
      {list.map((g) => <GoalRow key={g.id} g={g} weekly={weekly} />)}
      <div className={`row ${ready ? 'is-sel' : ''} ${bonusDone ? 'claimed' : ''}`} data-testid="goal-bonus">
        <div className={`mark ${bonusDone ? 'good' : 'sun'}`}>{bonusDone ? '✓' : '★'}</div>
        <div className="row-main">
          <div className="row-name">Bonus chest</div>
          <div className="row-sub">Claim all three {weekly ? 'weekly' : 'daily'} goals to open it</div>
        </div>
        <div className="row-end">
          <span className="gl-reward">{bonus}</span>
          {bonusDone ? <Claimed /> : <button className="rpg-btn rpg-btn-sm pe" disabled={!ready || !allClaimed(list)} onClick={() => claimBonus(weekly)} data-testid="bonus-claim">Open</button>}
        </div>
      </div>
    </div>
  );
};

const AchRow: React.FC<{ a: Achievement; value: number; unlocked: boolean; claimed: boolean; equipped: boolean }> = ({ a, value, unlocked, claimed, equipped }) => (
  <div className={`row ${unlocked && !claimed ? 'is-sel' : ''}`} data-testid="ach-row" data-unlocked={unlocked}>
    <div className={`mark ${unlocked ? (claimed ? 'good' : 'sun') : ''}`}>{unlocked ? '★' : '◆'}</div>
    <div className="row-main">
      <div className="row-name">{a.secret && !unlocked ? '???' : a.name}</div>
      <div className="row-sub">{a.secret && !unlocked ? 'A secret achievement.' : a.desc}{a.title && !(a.secret && !unlocked) && <> · Title: {a.title}</>}</div>
      {!unlocked && <><Bar f={value / a.target} /><div className="row-sub">{fmt(Math.min(value, a.target))} / {fmt(a.target)}</div></>}
    </div>
    <div className="row-end">
      <span className="gl-reward">{achCrystals(a.gems)} Aether Crystals</span>
      {unlocked && !claimed && <button className="rpg-btn rpg-btn-sm pe" onClick={() => claimAchievement(a.id)} data-testid="ach-claim">Claim</button>}
      {unlocked && a.title && (equipped
        ? <button className="rpg-btn rpg-btn-sm is-active pe" onClick={() => equipTitle(null)} data-testid="title-unequip">Unequip title</button>
        : <button className="rpg-btn rpg-btn-sm pe" onClick={() => equipTitle(a.id)} data-testid="title-equip">Equip title</button>)}
      {equipped && <span className="tag good">Equipped</span>}
      {unlocked && claimed && !a.title && <Claimed />}
    </div>
  </div>
);

const Achievements: React.FC = () => {
  const m = useGameStore((s) => s.meta);
  const rank = useGameStore((s) => s.heroRank);
  const wh = useGameStore((s) => s.warehouse.length);
  const mythic = useGameStore((s) => s.inventory.some((i) => i.rarity === 'MYTHIC') || s.warehouse.some((i) => i.rarity === 'MYTHIC') || Object.values(s.equipment).some((i) => i && i.rarity === 'MYTHIC'));
  const ctx = { meta: m, rank, mythic, warehouse: wh };
  const n = m.unlocked.length;
  // unlocked + unclaimed first, then in progress, then finished
  const order = ACHIEVEMENTS.map((a, i) => ({ a, i, k: m.unlocked.includes(a.id) ? (m.claimed.includes(a.id) ? 2 : 0) : 1 })).sort((x, y) => x.k - y.k || x.i - y.i);
  return (
    <div className="gl" data-testid="goals-achievements">
      <div className="gl-head">
        <span>{n} / {ACHIEVEMENTS.length} achievements</span>
        <span>Title: <b>{ACHIEVEMENTS.find((a) => a.id === m.title)?.title ?? 'none'}</b></span>
      </div>
      {order.map(({ a }) => <AchRow key={a.id} a={a} value={a.value(ctx)} unlocked={m.unlocked.includes(a.id)} claimed={m.claimed.includes(a.id)} equipped={m.title === a.id} />)}
    </div>
  );
};

export const GoalsDialog: React.FC = () => {
  const open = useUiStore((s) => s.goalsOpen);
  const close = useUiStore((s) => s.openGoals);
  const [tab, setTab] = useState<Tab>(() => useUiStore.getState().goalsTab as Tab);
  const wantTab = useUiStore((s) => s.goalsTab);
  useEffect(() => { if (open) setTab(wantTab as Tab); }, [open, wantTab]);
  const m = useGameStore((s) => s.meta);
  useEffect(() => { if (open) flush(); }, [open]);   // roll an expired day / week and merge buffered counts before showing
  const dot = (t: Tab) => t === 'DAILY' ? m.daily.some(goalClaimable) || (!m.dailyBonus && allClaimed(m.daily))
    : t === 'WEEKLY' ? m.weekly.some(goalClaimable) || (!m.weeklyBonus && allClaimed(m.weekly))
      : m.unlocked.some((id) => !m.claimed.includes(id));
  return (
    <Modal open={open} onClose={() => close(false)} title="Goals" icon={<GoalGlyph size={30} />} width="42rem" z={250} full>
      <Tabs<Tab> className="mb-3" value={tab} onChange={setTab} items={TABS.map((t) => ({ id: t, label: t === 'ACHIEVEMENTS' ? 'Achievements' : t.charAt(0) + t.slice(1).toLowerCase(), dot: dot(t), testid: `goals-tab-${t.toLowerCase()}` }))} />
      <div className="rpg-scroll" style={{ height: 'min(26rem, calc(100dvh - 14rem))', paddingRight: '.3rem' }}>
        {tab === 'ACHIEVEMENTS' ? <Achievements /> : <GoalList weekly={tab === 'WEEKLY'} />}
      </div>
    </Modal>
  );
};
