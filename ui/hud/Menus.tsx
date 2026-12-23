// The menu buttons: the four kept on screen while adventuring (top-right) and the labelled dock of the town.
import React from 'react';
import { GameStatus } from '../../types';
import { useGameStore } from '../../store';
import { useUiStore } from '../uiStore';
import { keyHint } from '../lib/inputMode';
import { PadHint } from '../components/PadBtn';
import { tip } from '../components/Tooltip';
import { attrPointsTotal, attrSpent } from '../../attributes';
import { useBagAlert, useSkillAlert, useGoalsAlert, useQuestAlert, usePetCollectionAlert } from '../lib/alerts';
import { UNLOCK_LV } from '../../unlocks';
import { dayKey } from '../../dailyChallenge';
import { interact } from '../../engine/systems/village';
import { offerTeleport } from './QuestTracker';
import { reachable } from './UpgradeNotice';

export const ART_BASE = ((import.meta as any).env?.BASE_URL as string) || '/';
const HINT_CODE: Record<string, string> = { C: 'KeyC', I: 'KeyI', J: 'KeyJ', O: 'KeyO', Esc: 'Escape' };

/** Painted icon + label, red dot, pad badge. `art` = a file under public/art (no extension). */
export const MenuBtn: React.FC<{ art: string; label: string; hint?: string; onClick: () => void; dot?: boolean; testid?: string }> = ({ art, label, hint = '', onClick, dot, testid }) => (
  <button type="button" data-testid={testid} className="menu-btn pe" onClick={onClick} aria-label={label} {...tip(<div className="tip-pill">{label}{hint && <kbd>{keyHint(hint)}</kbd>}</div>)}>
    <span className="menu-ic"><img src={`${ART_BASE}art/${art}.webp`} alt="" draggable={false} decoding="async" />{dot && <i className="red-dot" />}</span>
    <span className="menu-lbl">{label}</span>
    {HINT_CODE[hint] && <PadHint code={HINT_CODE[hint]} className="pad-corner" />}
  </button>
);

/** Opens a town service from anywhere: straight away in town / at a camp, otherwise offers the trip home first. */
export function openTownShop(tab: 'SKILLS' | 'SUMMON'): void {
  const g = useGameStore.getState();
  const open = () => useGameStore.getState().openSpecificShop(tab);
  if (g.status === GameStatus.MENU || (tab === 'SKILLS' && reachable('skill'))) open(); else offerTeleport(open);
}

/** Red dots of everything that sits behind the Menu button (modes, collections). */
export function useMenuDots() {
  const daily = useGameStore((s) => s.level >= UNLOCK_LV.DAILY && s.progress.daily.claimed !== dayKey());
  const tower = useGameStore((s) => {   // a floor prize is ready to claim
    if (s.progress.endings <= 0) return false;
    const b = s.progress.towerBest[s.hero] ?? 0, c = s.progress.towerClaimed?.[s.hero] ?? [];
    for (let f = 10; f <= b; f += 10) if (!c.includes(f)) return true;
    return false;
  });
  const pets = usePetCollectionAlert(), goals = useGoalsAlert(), quests = useQuestAlert();
  return { daily, tower, pets, goals, quests };
}

const useAttrDot = () => useGameStore((s) => attrPointsTotal(s.classProg[s.hero]?.lv ?? 1) > attrSpent(s.attrs[s.hero]));

const HeroBagSkills: React.FC<{ prefix: string }> = ({ prefix }) => {
  const attrDot = useAttrDot(), bagDot = useBagAlert(), skillDot = useSkillAlert();
  return (<>
    <MenuBtn testid={`${prefix}-hero`} art="ui/menu_hero" label="Hero" hint="C" onClick={() => useGameStore.getState().toggleCharacterSheet()} dot={attrDot} />
    <MenuBtn testid={`${prefix}-bag`} art="items/bag" label="Bag" hint="I" onClick={() => useGameStore.getState().toggleInventory()} dot={bagDot} />
    <MenuBtn testid={`${prefix}-skills`} art="ui/menu_skills" label="Skills" onClick={() => openTownShop('SKILLS')} dot={skillDot} />
  </>);
};

/** Top-right while adventuring (and in a town fight): Hero, Bag, Skills, Menu. In a run, Menu is the pause menu. */
export const MenuButtons: React.FC = () => {
  const d = useMenuDots();
  return (
    <div className="menu-row" data-testid="menu-row">
      <HeroBagSkills prefix="hb" />
      <MenuBtn testid="hb-menu" art="ui/menu_settings" label="Menu" hint="Esc" dot={d.pets || d.goals || d.quests}
        onClick={() => (useGameStore.getState().status === GameStatus.PLAYING ? useGameStore.getState().togglePause() : useUiStore.getState().openMenu(true))} />
    </div>
  );
};

/** The town's labelled menu dock (it takes the skill bar's place). */
export const Dock: React.FC = () => {
  const d = useMenuDots();
  return (
    <div className="dock" data-testid="dock">
      <HeroBagSkills prefix="dock" />
      <MenuBtn testid="dock-quests" art="ui/menu_quests" label="Quests" hint="J" onClick={() => useUiStore.getState().openQuestLog(true)} dot={d.quests} />
      <MenuBtn testid="dock-goals" art="ui/menu_achievements" label="Goals" hint="O" onClick={() => useUiStore.getState().openGoals(true, 'ACHIEVEMENTS')} dot={d.goals} />
      <MenuBtn testid="dock-shop" art="items/gem" label="Shop" onClick={() => openTownShop('SUMMON')} />
      <MenuBtn testid="dock-menu" art="ui/menu_settings" label="Menu" onClick={() => useUiStore.getState().openMenu(true)} dot={d.daily || d.tower || d.pets} />
    </div>
  );
};

/** The town's one yellow button: the same as pressing E at the Adventure Portal (same lock, co-op guests wait). */
export const AdventureButton: React.FC = () => (
  <button type="button" className="adventure-btn pe" data-testid="adventure-btn" onClick={() => interact({ act: 'gate', node: -1 } as any)}>Adventure</button>
);
