import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Shield, Trophy, Layers } from '../components/GoldIcons';
import { useGameStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { TitleLogo } from '../components/TitleLogo';
import { LanternPanel } from '../panels/LanternPanel';
import { HudFrame } from '../hud/HudFrame';
import { RankPlate } from '../hud/Rank';
import { Panel } from '../components/Frame';
import { Button } from '../components/Button';
import { HERO_META, HERO_ORDER } from '../lib/heroes';
import { HERO_COLOR } from '../lib/game';
import { useUiStore } from '../uiStore';

/** First-load title: the cinematic orbit camera shows the village behind it. */
export const TitleScreen: React.FC = () => {
  const setCharSelect = useUiStore((s) => s.setCharSelect);
  const setTitleDone = (_: boolean) => setCharSelect(true);   // title -> class selection -> village
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Enter') setTitleDone(true); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [setCharSelect]);
  return (
    <div className="absolute inset-0 pe title-root" style={{ zIndex: 50 }}>
      <div className="absolute inset-x-0 bottom-0 h-[40%] lobby-fade-b pointer-events-none" />
      <div className="absolute inset-0 title-shade pointer-events-none" />
      <motion.div initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 16 }}
        className="absolute left-0 right-0 top-[1.6rem] flex flex-col items-center pointer-events-none">
        <TitleLogo sub="Guardians of the Font" />
      </motion.div>
      <div className="absolute left-0 right-0 bottom-[2.2rem] flex flex-col items-center gap-3">
        <Button variant="primary" size="lg" pulse onClick={() => setTitleDone(true)} data-testid="enter-village"><Shield size={22} /> Enter</Button>
        <div className="text-[.68rem] text-outline" style={{ color: '#e8d9b0', opacity: .85 }}>3D characters by KayKit (CC0) · Trees by Kenney (CC0) · Nature models: Quaternius (CC0)</div>
      </div>
    </div>
  );
};

export const RecordsPanel: React.FC = () => {
  const { stats, rank } = useGameStore(useShallow((s) => ({ stats: s.gameStats, rank: s.heroRank })));
  return (
    <Panel className="p-4" data-testid="records">
      <div className="rpg-title text-base mb-2 flex items-center gap-2"><Trophy size={16} /> Records</div>
      <RankPlate className="mb-3" />
      <div className="grid grid-cols-4 gap-2 mb-3">
        {[['Level', rank], ['Runs', stats.totalRuns], ['Best Wave', stats.highestWave], ['Best CP', stats.highestCP]].map(([l, v]) => (
          <div key={l as string} className="rpg-frame text-center py-1.5">
            <div className="rpg-num text-lg text-[var(--gold-light)]">{(v as number).toLocaleString()}</div>
            <div className="rpg-label !text-[.5rem]">{l}</div>
          </div>
        ))}
      </div>
      <div className="rpg-label mb-1 flex items-center gap-1"><Layers size={11} /> By class{stats.bestRunClass ? ` · best: ${stats.bestRunClass}` : ''}</div>
      <div className="flex flex-col gap-1">
        {HERO_ORDER.map((h) => (
          <div key={h} className="flex items-center justify-between text-xs rpg-frame px-2 py-1">
            <span className="font-bold" style={{ color: HERO_COLOR[h] }}>{HERO_META[h].title}</span>
            <span className="text-[var(--text-dim)]">{stats.classRuns[h]} runs · wave <b className="text-white">{stats.classHighestWave[h]}</b></span>
          </div>
        ))}
      </div>
    </Panel>
  );
};

/** The peaceful village HUD (the same frame as in runs, with the dock and Adventure), plus the Crystal Cave lantern bench. */
export const VillageHUD: React.FC = () => (
  <>
    <HudFrame town />
    <LanternPanel />
  </>
);
