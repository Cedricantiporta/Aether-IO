// Writes where the hero is onto <html> for the stylesheets: --t (the glass tint of the place), data-fight (enemies alive /
// boss / objective running, cave floors below the first), data-town and data-area. Checked a few times a second; the DOM is only touched when something changes.
import { device } from '../../engine/device';
import React, { useEffect, useRef } from 'react';
import { world } from '../../engine/world';
import { BIOMES } from '../../engine/roomDefs';
import { runInfo } from '../../engine/runMods';
import { useGameStore } from '../../store';
import { GameStatus } from '../../types';

/** Dark, slightly desaturated RGB per place (white text must stay readable on the light ones too). */
const TOWN = '44,50,34';
const AREA_TINT: Record<string, string> = { TOWN, CASTLE: '56,44,38', CAVE: '30,36,56', CHURCH: '46,42,58', TAVERN: '60,42,28', HOME: '58,44,32' };
const BIOME_TINT: Record<string, string> = {
  Greenwood: TOWN, 'Marble Halls': '52,48,42', 'Sunscorch Desert': '84,54,28', 'Coral Isles': '20,66,72', Frostpeak: '22,56,98',
};
const OTHER_TINT = ['70,34,28', '44,32,68'];   // ember and void realms, by order

function biomeTint(i: number): string {
  const b = BIOMES[i % BIOMES.length];
  const t = BIOME_TINT[b.name];
  if (t) return t;
  return /void|abyss|shadow|hollow/i.test(b.name) ? OTHER_TINT[1] : OTHER_TINT[0];
}

/** A hostile close enough to matter (town outskirts and cave floors). */
function hostileNear(): boolean {
  const p = world.player.pos;
  for (const e of world.enemies) if (e.active && e.state !== 'DYING' && (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2 < 17 * 17) return true;
  return false;
}

export const PlaceWatch: React.FC = () => {
  // frosted glass behind the panels (ui/styles/shell.css): not on touch devices, Low graphics or battery saver (blur is a GPU cost every frame)
  const blur = useGameStore((s) => !device.touch && s.settings.quality !== 'LOW' && !s.settings.batterySaver);
  useEffect(() => { document.documentElement.dataset.blur = blur ? '1' : '0'; }, [blur]);
  const last = useRef({ t: '', f: '', town: '', area: '' });
  useEffect(() => {
    const root = document.documentElement;
    const tick = () => {
      const town = useGameStore.getState().status === GameStatus.MENU;
      const room = world.room, d = world.director;
      let tint = TOWN, fight = false;
      if (!town && room.active) {
        tint = runInfo.mode === 'TOWER' ? '46,34,62' : room.plan.type === 'HALL' ? '46,34,62' : biomeTint(room.biome);
        fight = world.boss.active || d.phase === 'FIGHT' || (d.phase === 'LEAVING' && last.current.f === '1');
      } else {
        tint = AREA_TINT[world.village.area] ?? TOWN;
        fight = (world.village.area === 'CAVE' && world.village.cave.floor > 1) || hostileNear();
      }
      const l = last.current, f = fight ? '1' : '0', tn = town ? '1' : '0';
      if (tint !== l.t) { l.t = tint; root.style.setProperty('--t', tint); }
      if (f !== l.f) { l.f = f; root.dataset.fight = f; }
      if (tn !== l.town) { l.town = tn; root.dataset.town = tn; }
      const area = world.village.area;
      if (area !== l.area) { l.area = area; root.dataset.area = area; }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, []);
  return null;
};
