// The Menu window: every mode, record and collection that has no button of its own, with its lock and red-dot state.
import React from 'react';
import { events } from '../../engine/events';
import { useGameStore } from '../../store';
import { useUiStore } from '../uiStore';
import { useCoop } from '../../net/coopStore';
import { UNLOCK_LV } from '../../unlocks';
import { Modal } from '../components/Modal';
import { CuteCalendar, CuteTower, CuteWaves, CutePaw, CuteBook, CuteTrophy, CuteGear } from '../components/CuteIcons';
import { Crown, Swords } from '../components/GoldIcons';
import { useMenuDots } from '../hud/Menus';

const Entry: React.FC<{ icon: React.ReactNode; label: string; sub: string; onClick: () => void; dot?: boolean; locked?: boolean; testid: string }> = ({ icon, label, sub, onClick, dot, locked, testid }) => (
  <button type="button" className={`menu-tile pe ${locked ? 'is-locked' : ''}`} data-testid={testid} data-locked={locked ? '1' : undefined} onClick={onClick}>
    <span className="menu-tile-ic">{icon}</span>
    <span className="menu-tile-txt"><b>{label}</b><em>{sub}</em></span>
    {dot && !locked && <i className="red-dot" />}
  </button>
);

const Body: React.FC = () => {
  const level = useGameStore((s) => s.level), endings = useGameStore((s) => s.progress.endings);
  const coopUp = useCoop((c) => c.state !== 'idle');
  const d = useMenuDots();
  const close = () => useUiStore.getState().openMenu(false);
  const then = (fn: () => void) => () => { close(); fn(); };
  const setOut = (tab: 'RUN' | 'DAILY' | 'WAVES' | 'ASC') => then(() => events.emit('openSetOut', { mode: 'TOWER', tab, remote: true }));
  const dLock = level < UNLOCK_LV.DAILY, wLock = level < UNLOCK_LV.WAVES, tLock = endings <= 0;
  return (
    <div className="menu-grid" data-testid="game-menu">
      <Entry testid="cb-daily" icon={<CuteCalendar size={30} />} label="Daily Trial" sub={dLock ? `Unlocks at Lv ${UNLOCK_LV.DAILY}` : "Today's challenge"} locked={dLock} dot={d.daily} onClick={setOut('DAILY')} />
      <Entry testid="cb-tower" icon={<CuteTower size={30} />} label="Endless Tower" sub={tLock ? 'Finish one adventure first' : 'Climb floor by floor'} locked={tLock} dot={d.tower} onClick={setOut('RUN')} />
      <Entry testid="cb-waves" icon={<CuteWaves size={30} />} label="Endless Waves" sub={wLock ? `Unlocks at Lv ${UNLOCK_LV.WAVES}` : 'Hold the arena'} locked={wLock} onClick={setOut('WAVES')} />
      {endings > 0 && <Entry testid="cb-asc" icon={<Crown size={30} />} label="Ascension" sub="Pick your adventure level" onClick={setOut('ASC')} />}
      <Entry testid="cb-coop" icon={<Swords size={30} />} label="Co-op" sub={coopUp ? 'Connected / waiting' : 'Play with a friend'} onClick={then(() => events.emit('openSetOut', { mode: 'ADVENTURE', remote: true }))} />
      <Entry testid="menu-goals" icon={<CuteTrophy size={30} />} label="Goals" sub="Daily, weekly, achievements" dot={d.goals} onClick={then(() => useUiStore.getState().openGoals(true, 'ACHIEVEMENTS'))} />
      <Entry testid="menu-codex" icon={<CuteBook size={30} />} label="Codex" sub="Bestiary and finds" onClick={then(() => useUiStore.getState().openCodex(true))} />
      <Entry testid="cb-collection" icon={<CutePaw size={30} />} label="Pet Collection" sub="Every companion" dot={d.pets} onClick={then(() => useUiStore.getState().openCollection(true))} />
      <Entry testid="menu-settings" icon={<CuteGear size={30} />} label="Settings" sub="Sound, controls, character" onClick={then(() => useUiStore.getState().openSettings(true))} />
    </div>
  );
};

export const GameMenu: React.FC = () => {
  // (hidden while a window opened from it is up: the glass would show the menu through it; it is back when that closes)
  const open = useUiStore((s) => s.menuOpen && !(s.settingsOpen || s.codexOpen || s.collectionOpen || s.goalsOpen || s.questLogOpen));
  return (
    <Modal open={open} onClose={() => useUiStore.getState().openMenu(false)} title="Menu" width="min(40rem, 94vw)" z={140}>
      <Body />
    </Modal>
  );
};
