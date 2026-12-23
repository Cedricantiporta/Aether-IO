import React from 'react';
import { HudFrame } from './HudFrame';
import { RoomFade } from './WaveInfo';
import { SquadBars } from './SquadBars';
import { BossBar } from './BossBar';
import { BossFloaters } from './BossStack';
import { LevelUpBurst } from './LevelUpBurst';
import { Announcer, Vignettes } from './Overlays';
import { UltOverlay } from './UltOverlay';
import { BlindOverlay } from './BlindOverlay';
import { CpNotice } from './CpNotice';

/** In-game HUD. Re-renders only on store changes; per-frame values go through refs. */
export const HUD: React.FC = () => (
  <>
    <UltOverlay />
    <BlindOverlay />
    <Vignettes />
    <RoomFade />
    {/* world-anchored bars: the Herald's decoy bars, bars over several bosses' heads, allies */}
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 3 }}><BossBar illusion={0} /><BossBar illusion={1} /><BossBar illusion={2} /><BossBar illusion={3} /><BossFloaters /><SquadBars /></div>
    <HudFrame />
    <CpNotice />
    <LevelUpBurst />
    <Announcer />
  </>
);
