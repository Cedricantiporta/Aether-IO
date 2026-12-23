import { DreamOverlay, DreamVeil } from './screens/DreamOverlay';
import { takeAutoplay } from '../characters';
import React, { useEffect } from 'react';
import { holdTownMusic } from '../engine/audio';
import { AnimatePresence } from 'framer-motion';
import { useGameStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { GameStatus } from '../types';
import { HUD } from './hud/HUD';
import { CurrencyFloat } from './hud/TopBars';
import { TouchControls } from './hud/TouchControls';
import { InteractPrompt } from './hud/InteractPrompt';
import { Dialogue } from './hud/Dialogue';
import { SpeechBubbles } from './hud/SpeechBubbles';
import { TownFade } from './hud/TownFade';
import { device } from '../engine/device';
import { FpsCounter } from './hud/FpsCounter';
import { RotateHint } from './screens/RotateHint';
import { Notifications } from './hud/Overlays';
import { QuestBanner } from './hud/QuestBanner';
import { TitleScreen, VillageHUD } from './screens/MainMenu';
import { CharacterSelect } from './screens/CharacterSelect';
import { useSeen } from './lib/alerts';
import { useUiStore } from './uiStore';
import { WaveReward } from './screens/WaveReward';
import { GameOver } from './screens/GameOver';
import { AnkhPrompt } from './screens/AnkhPrompt';
import { ShipDecks } from './screens/ShipDecks';
import { SetOutWindow } from './screens/SetOut';
import { BossTrialsWindow } from './screens/BossTrials';
import { WishWindow } from './screens/WishWindow';
import { TrialLootPanel } from './screens/TrialLoot';
import { ShowcaseLauncher, ShowcaseOverlay } from './screens/Showcase';
import { DailyPopup } from './screens/DailyPopup';
import { EndingScreen } from './screens/Ending';
import { Prologue, StoryBook } from './screens/Story';
import { PauseMenu, SettingsDialog } from './screens/PauseMenu';
import { CodexDialog } from './screens/Codex';
import { PetCollectionDialog } from './screens/PetCollection';
import { RunUpgradesDialog } from './panels/RunUpgrades';
import { GoalsDialog } from './screens/Goals';
import '../goalsTracker';
import { InventoryPanel } from './panels/Inventory';
import { CharacterSheet } from './panels/CharacterSheet';
import { ShopPanel } from './panels/ShopPanel';
import { SummonWindow } from './panels/SummonWindow';
import { TutorialHint } from './hud/TutorialHint';
import { QuestLog } from './screens/QuestLog';
import { TodoInTown } from './screens/TodoInTown';
import { SellDialog, BuyDialog, GlobalConfirm, SummonReveal } from './panels/Dialogs';
import { GameMenu } from './screens/GameMenu';
import { PlaceWatch } from './hud/PlaceWatch';
import { TooltipLayer, hideTip } from './components/Tooltip';
import { FishingHud } from './hud/FishingHud';

const HUD_STATUSES = new Set<GameStatus>([GameStatus.PLAYING, GameStatus.PAUSED, GameStatus.LEVEL_UP, GameStatus.INVENTORY, GameStatus.SHOP]);

/** UI root. pointer-events none so the canvas still receives clicks; panels opt in with .pe */
export const GameUI: React.FC = () => {
  const { status, inv, shop, bagShop, chr, summonTab, techTab } = useGameStore(useShallow((s) => ({
    status: s.status, inv: s.isInventoryOpen, shop: s.isShopOpen, bagShop: s.isShopOpen && ['SUPPLIES', 'PETS', 'BLACKSMITH', 'ARMORY', 'WAREHOUSE', 'BREWER', 'FISH', 'MINE', 'MERCHANT'].includes(s.activeShopTab), chr: s.isCharacterSheetOpen, summonTab: s.activeShopTab === 'SUMMON' || s.activeShopTab === 'TECH', techTab: s.activeShopTab === 'TECH',
  })));
  const titleDone = useUiStore((s) => s.titleDone);
  const charSelect = useUiStore((s) => s.charSelect);
  const village = status === GameStatus.MENU && titleDone;
  useEffect(() => { holdTownMusic('ui', !titleDone); }, [titleDone]);   // town music only once the hero is in town
  const inGame = HUD_STATUSES.has(status);
  const panels = inGame || village;

  // any window over the game hides the HUD behind it
  const overlay = useUiStore((s) => s.menuOpen || s.settingsOpen || s.runUpgradesOpen || s.codexOpen || s.collectionOpen || s.goalsOpen || s.questLogOpen);
  const win = overlay || (panels && (inv || shop || chr));

  // back from a character switch (page reload): straight into the town
  useEffect(() => { if (takeAutoplay()) useUiStore.getState().setCharSelect(false); }, []);

  // opening the bag / codex clears their red dots
  const codexOpen = useUiStore((s) => s.codexOpen);
  useEffect(() => { if (inv) useSeen.getState().markBag(); }, [inv]);
  useEffect(() => { if (codexOpen) useSeen.getState().markCodex(); }, [codexOpen]);

  // tooltips must never outlive the element that spawned them
  useEffect(() => { hideTip(); }, [status, inv, shop, chr]);

  return (
    // ph-* = which side panels are open (phones split the screen between two of them, see ui/styles/windows.css)
    <div className={`hud-root${win ? ' win-open' : ''}${panels && (inv || bagShop) ? ' ph-bag' : ''}${panels && shop && !summonTab ? ' ph-shop' : ''}${panels && chr ? ' ph-chr' : ''}`} style={{ zIndex: 10 }}>
      {status === GameStatus.MENU && !titleDone && !charSelect && <TitleScreen />}
      {status === GameStatus.MENU && charSelect && <CharacterSelect />}
      {village && <VillageHUD />}
      {inGame && <HUD />}
      {(inGame || village) && device.touch && <TouchControls />}
      {village && <SpeechBubbles />}
      {(village || inGame) && <InteractPrompt />}
      {(village || inGame) && <TutorialHint />}
      <DreamOverlay />
      <DreamVeil />
      {(village || inGame) && <Dialogue />}
      {village && <TownFade />}
      {village && <FishingHud />}
      {(village || inGame) && <CurrencyFloat />}
      <AnimatePresence>
        {panels && (inv || bagShop) && <InventoryPanel key="inv" />}
        {panels && shop && !summonTab && <ShopPanel key="shop" />}
        {panels && shop && summonTab && <SummonWindow key="summon" />}
        {panels && chr && <CharacterSheet key="chr" />}
      </AnimatePresence>
      <AnimatePresence>{status === GameStatus.LEVEL_UP && <WaveReward key="reward" />}</AnimatePresence>
      <AnimatePresence>{status === GameStatus.GAME_OVER && <GameOver key="over" />}</AnimatePresence>
      {status === GameStatus.PLAYING && <AnkhPrompt />}
      {status === GameStatus.PLAYING && <ShipDecks />}
      {village && <SetOutWindow />}
      {village && <BossTrialsWindow />}
      {village && <WishWindow />}
      {inGame && <TrialLootPanel />}
      {village && <ShowcaseLauncher />}
      {village && <DailyPopup />}
      {inGame && <ShowcaseOverlay />}
      <EndingScreen />
      {village && <Prologue />}
      <StoryBook />

      <Notifications />
      <QuestBanner />
      <PauseMenu />
      <SellDialog />
      <BuyDialog />
      <SettingsDialog />
      {inGame && <RunUpgradesDialog />}
      <CodexDialog />
      <PetCollectionDialog />
      <GoalsDialog />
      {village && <GameMenu />}
      <PlaceWatch />
      <QuestLog />
      {village && <TodoInTown />}
      <GlobalConfirm />
      <SummonReveal />
      <TooltipLayer />
      <FpsCounter />
      <RotateHint />
    </div>
  );
};
