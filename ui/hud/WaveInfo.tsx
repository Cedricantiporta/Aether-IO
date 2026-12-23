import React, { useRef, useState } from 'react';
import { Home, ChevronsDown } from '../components/GoldIcons';
import { world } from '../../engine/world';
import { useRaf } from '../hooks/useRaf';
import { Button } from '../components/Button';
import { Panel, Ribbon } from '../components/Frame';
import { BIOMES, biomeOf } from '../../engine/roomDefs';
import { descend, finishRunVictory } from '../../engine/systems/director';
import { useGameStore } from '../../store';
import { GameStatus } from '../../types';

export const RoomFade: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(-1);
  useRaf(() => {
    const f = Math.round(world.room.fade * 100) / 100;
    if (f === last.current || !ref.current) return;
    last.current = f;
    ref.current.style.opacity = String(f);
    ref.current.style.visibility = f > 0 ? 'visible' : 'hidden';
  });
  return <div ref={ref} className="room-fade" style={{ opacity: 1 }} />;
};

/** After a boss: bank the run or descend into the next biome. Shown once the loot has been collected. */
export const BiomeChoice: React.FC = () => {
  const [show, setShow] = useState(false);
  const shown = useRef(false);
  const status = useGameStore((s) => s.status);
  useRaf(() => {
    const on = world.director.phase === 'BIOME_DONE' && world.director.phaseT > 1.6 && world.room.fade < 0.05;
    if (on !== shown.current) { shown.current = on; setShow(on); }
  });
  if (!show || status !== GameStatus.PLAYING) return null;
  const b = world.room.biome;
  const cur = biomeOf(b), next = BIOMES[(b + 1) % BIOMES.length];
  return (
    <div className="absolute inset-0 pe flex items-center justify-center" style={{ zIndex: 90, background: 'radial-gradient(ellipse at center, rgba(20,12,4,.6), rgba(5,3,2,.88))' }} data-testid="biome-choice">
      <div className="flex flex-col items-center" style={{ width: 'min(26rem, 94vw)' }}>
        <div className="z-10 -mb-3"><Ribbon tone="gold" className="!text-[1.05rem]">{cur.name} conquered</Ribbon></div>
        <Panel className="w-full p-5 pt-6">
          <div className="text-center text-sm mb-4" style={{ color: 'var(--text-dim)' }}>The way onward is open. Bank your spoils, or press deeper for better loot.</div>
          <div className="flex flex-col gap-3">
            <Button variant="primary" size="lg" onClick={descend} pulse data-testid="descend"><ChevronsDown size={18} /> Descend to {next.name}</Button>
            <Button size="lg" onClick={finishRunVictory} data-testid="return-town"><Home size={18} /> Return to town</Button>
          </div>
        </Panel>
      </div>
    </div>
  );
};
