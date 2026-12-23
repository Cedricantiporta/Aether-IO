import React, { useRef } from 'react';
import { world } from '../../engine/world';
import { useRaf } from '../hooks/useRaf';
import { BIOMES } from '../../engine/roomDefs';

const TOWN_AREA: Record<string, string> = { TOWN: 'Town', CASTLE: 'Royal Castle', CAVE: 'Crystal Cave', CHURCH: 'Chapel', TAVERN: 'Tavern', HOME: 'Home' };
const areaName = (): string => (world.room.active ? BIOMES[world.room.biome]?.name ?? 'The Wilds' : TOWN_AREA[world.village.area] ?? 'Town');

/** Pill under the minimap: place (town area / run biome) and the town clock. Written to the DOM from the rAF hook. */
export const TownClock: React.FC = () => {
  const el = useRef<HTMLDivElement>(null), last = useRef('');
  useRaf(() => {
    const t = world.townTime, h = (6 + t * 24) % 24, min = Math.floor(h * 60);
    const txt = `${areaName()}, ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    if (txt !== last.current && el.current) { last.current = txt; el.current.textContent = txt; }
  });
  return <div ref={el} data-testid="town-clock" className="area-pill pointer-events-none" />;
};
