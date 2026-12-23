import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Skull, Home, Swords, Clock, Coins, Crown, Zap, Flame, ArrowUpCircle, Trophy, Medal } from '../components/GoldIcons';
import { useGameStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '../components/Button';
import { timeMMSS } from '../lib/game';
import { FALL_LINES } from '../../lore';
import { DailyResultRows } from './DailyCard';
import { WavesResultRows } from './WavesCard';
import { useUiStore } from '../uiStore';
import { leaveRun } from '../../engine/deathFlow';

const Row: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; record?: boolean; delay: number }> = ({ icon, label, value, record, delay }) => (
  <motion.div initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay }} className="go-row">
    <span className="text-[var(--gold-light)]">{icon}</span>
    <span className="soft">{label}</span>
    {record && <span className="tag sun">Record</span>}
    <b>{value}</b>
  </motion.div>
);

export const GameOver: React.FC = () => {
  const { run, stats, resetGame: reset, hero } = useGameStore(useShallow((s) => ({ run: s.lastRun, stats: s.gameStats, resetGame: s.resetGame, hero: s.hero })));
  const ankhsLeft = useGameStore((s) => s.inventory.reduce((n, i) => (i.type === 'REVIVE' ? n + (i.quantity ?? 1) : n), 0));
  const victory = !!run?.victory;
  // after a defeat (not a victory) the town shows the "To do in town" popup once the hero spawns there
  // (owner, Hades-style) an adventure death never lands in the town square: straight into the dream (if due) or awake in bed at home
  // (engine/deathFlow.ts, which also rolls the quest unlock); Tower / Daily / Waves keep the old return + the "To do in town" popup
  const resetGame = React.useCallback(() => { if (leaveRun(victory)) return; useUiStore.getState().setTodoPending(!victory); reset(); }, [reset, victory]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Enter') resetGame(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [resetGame]);

  const waveRecord = !!run && stats.totalRuns > 1 && run.wave >= stats.highestWave && run.wave > 1;
  const cpRecord = !!run && stats.totalRuns > 1 && run.cp >= stats.highestCP && run.cp > 0;
  const gold = run ? run.goldEarned + run.waveGoldBonus : 0;

  return (
    <motion.div className="win-shade pe go-root" style={{ zIndex: 120, padding: '.6rem' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .8 }}>
      <div className="rpg-panel go-card">
        <div>
          <div className="go-title">{run?.victory ? 'Spoils banked' : 'You have fallen'}</div>
          {!run?.victory && <div className="go-fall">{FALL_LINES[(run?.kills ?? 0) % FALL_LINES.length]}</div>}
        </div>
        <div className="go-scroll">
          {run && (
            <>
              <div><span className="tag">Depth {run.wave} · Level {run.level}</span></div>
              <DailyResultRows />
              <WavesResultRows />
              <div className="go-rows">
                {run.towerFloor ? <Row delay={.46} icon={<Crown size={16} />} label="Tower floor cleared" value={run.towerFloor} /> : null}
                <Row delay={.5} icon={<Crown size={16} />} label="Depth reached" value={run.wave} record={waveRecord} />
                <Row delay={.54} icon={<Zap size={16} />} label="Ankhs of Life left" value={ankhsLeft} />
                <Row delay={.58} icon={<Swords size={16} />} label="Enemies slain" value={run.kills.toLocaleString()} />
                <Row delay={.66} icon={<Flame size={16} />} label="Elites / bosses" value={`${run.eliteKills} / ${run.bossKills}`} />
                <Row delay={.74} icon={<Zap size={16} />} label="Damage dealt" value={Math.round(run.damageDealt).toLocaleString()} />
                <Row delay={.82} icon={<Clock size={16} />} label="Time survived" value={timeMMSS(run.time)} />
                <Row delay={.9} icon={<Trophy size={16} />} label="Combat power" value={run.cp.toLocaleString()} record={cpRecord} />
                <Row delay={.98} icon={<Coins size={16} />} label={`Gold earned (+${run.waveGoldBonus} wave bonus)`} value={`+${gold.toLocaleString()}`} />
                <Row delay={1.02} icon={<Medal size={16} />} label={run.rankUps > 0 ? `XP earned (LEVEL UP! now Lv ${run.rank})` : 'XP earned'} value={`+${run.rankXpGained.toLocaleString()}`} />
                <Row delay={1.06} icon={<ArrowUpCircle size={16} />} label="Runs completed" value={stats.totalRuns} />
              </div>
            </>
          )}
        </div>
        <Button className="w-full" variant="primary" size="lg" onClick={resetGame} data-testid="to-village"><Home size={18} /> Return to town</Button>
        <div className="soft" style={{ fontSize: 'var(--fs-s)' }}>Playing as {hero.charAt(0) + hero.slice(1).toLowerCase()}<span className="kbd-hint"> · press Enter to return to town</span></div>
      </div>
    </motion.div>
  );
};
