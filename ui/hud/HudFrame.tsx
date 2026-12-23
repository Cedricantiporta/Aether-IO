// The one HUD layout, used in town and on adventures: a grid with reserved places, so blocks can never overlap.
//   top-left vitals + tracked quest · top-centre boss / target / objective stack · top-right menu, gold, minimap, combo
//   bottom-left loot feed space · bottom-centre skill bar or town dock · bottom-right AUTO or Adventure
// What shows is decided by <html data-town / data-fight> (PlaceWatch) in ui/styles/hud.css.
import React, { useEffect, useRef } from 'react';
import { useGameStore } from '../../store';
import { useUiStore } from '../uiStore';
import { GameStatus } from '../../types';
import { device } from '../../engine/device';
import { Vitals } from './Vitals';
import { QuestTracker } from './QuestTracker';
import { UpgradeNotice } from './UpgradeNotice';
import { BossBar } from './BossBar';
import { BossStack } from './BossStack';
import { TargetFrame } from './TargetFrame';
import { RoomEventHud } from './RoomEventHud';
import { BossPhaseHud } from './BossPhaseHud';
import { StageTimer } from './StageTimer';
import { DailyBadge } from './DailyBadge';
import { WishChips } from './WishChips';
import { CoopHud } from './CoopHud';
import { CaveHud } from './CaveHud';
import { Currency } from './TopBars';
import { MenuButtons, Dock, AdventureButton, MenuBtn } from './Menus';
import { Minimap } from './Minimap';
import { TownClock } from './TownClock';
import { ComboMeter } from './ComboMeter';
import { ActionBar } from './ActionBar';
import { CornerButtons } from './CornerButtons';

/** Run Upgrades (every card picked this run; also Tab). */
const UpgradesButton: React.FC = () => {
  const n = useGameStore((s) => s.runPicks.length);
  return <div className="hud-runup"><MenuBtn testid="hud-upgrades" art="ui/menu_runupgrades" label={`Upgrades${n ? ` ${n}` : ''}`} hint="Tab" onClick={() => { const u = useUiStore.getState(); u.openRunUpgrades(!u.runUpgradesOpen); }} /></div>;
};

export const HudFrame: React.FC<{ town?: boolean }> = ({ town }) => {
  const showMap = useGameStore((s) => s.settings.showMinimap !== false);
  const inRun = useGameStore((s) => s.status !== GameStatus.MENU);
  // the height of the top-centre stack: banners and toasts start below it (--stack)
  const stack = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stack.current; if (!el) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--stack', `${Math.ceil(el.getBoundingClientRect().bottom)}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="hud" data-testid={town ? 'village-hud' : 'run-hud'}>
      <div className="hud-tl">
        <Vitals />
        {device.touch && <ComboMeter />}   {/* (touch: the right side belongs to the thumb cluster) */}
        <div className="hud-quests"><QuestTracker /></div>
        <div className="hud-notices"><UpgradeNotice /></div>
      </div>
      <div className="hud-tc" ref={stack}>
        {!town && <><BossBar /><BossStack /></>}
        <TargetFrame docked />
        <CoopHud />
        {!town && <><RoomEventHud /><StageTimer /><DailyBadge /><BossPhaseHud /></>}
        {town && <CaveHud />}
        <WishChips />
      </div>
      <div className="hud-tr">
        <div className="hud-tr-top">
          <div className="hud-tr-left">
            <div className="hud-menu">{device.touch && inRun && <UpgradesButton />}<MenuButtons /></div>
            <div className="hud-cur"><Currency /></div>
          </div>
          <div className="hud-map">
            {showMap && <div className="hud-mm"><Minimap /></div>}
            <TownClock />
          </div>
        </div>
        {!device.touch && inRun && <UpgradesButton />}
        {!device.touch && <ComboMeter />}
      </div>
      <div className="hud-bc">
        {!device.touch && <div className="hud-bar"><ActionBar /></div>}
        {town && <div className="hud-dock"><Dock /></div>}
      </div>
      <div className="hud-br">
        {town && <div className="hud-adv"><AdventureButton /></div>}
        {!device.touch && <div className="hud-auto"><CornerButtons /></div>}
      </div>
    </div>
  );
};
