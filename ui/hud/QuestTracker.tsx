// Quest card under the vitals: the tracked quest, the others behind a "+N side quests" pill (objective, progress and,
// in town, the distance to where it continues).
// Click = auto-path to where the quest continues (trackAndGo); a tracked, not yet accepted side quest shows "Talk to <giver>".
import { GameStatus } from '../../types';
import { useUiStore } from '../uiStore';
import React, { useRef } from 'react';
import { stepCount, STORY, type StoryStep } from '../../story';
import { useGameStore } from '../../store';
import { walkAfterArrive, walkToMain, walkToNpcObjective, walkToNpcQuest } from '../../engine/systems/village';
import { NPC_QUESTS, NPC_QUEST_BY_ID, npcQuestProgress, npcQuestReady, npcQuestStatus, npcQuestTurnIn, bagCount, type NpcQuestDef } from '../../npcQuests';
import { LOOT_BY_ID } from '../../loot';
import { mainNav, npcQuestNav, navNpc, navDist, type NavTarget } from '../../engine/systems/questNav';
import { world } from '../../engine/world';
import { useRaf } from '../hooks/useRaf';
import { liveStep, pendingBeats, type Beat } from '../../questUnlocks';
import { NPCS } from '../../engine/townData';

/** In a run, a quest that is ready to hand in (or a main-quest step that waits on someone in town) offers a trip home. */
export function offerTeleport(then?: () => void): boolean {
  const st = useGameStore.getState();
  if (st.status !== GameStatus.PLAYING) return false;
  useUiStore.getState().askConfirm({
    title: 'Teleport to town?', body: 'This quest continues in town. Head back now? The run ends here: your loot and xp are kept.',
    confirmLabel: 'Teleport', onConfirm: () => { if (then) walkAfterArrive(then); st.abandonRun(); },
  });
  return true;
}
/** Walk target of an NPC by name (an offered side quest's giver, the NPC a woken-up beat sent you to). */
const whoNav = (who: string): NavTarget | null => { const i = NPCS.findIndex((n) => n.name === who); return i >= 0 ? navNpc(i) : null; };
const offerNav = (d: NpcQuestDef): NavTarget | null => whoNav(d.giver);
/** Tap on a "Talk to <who>" row: walk there (in a run, offers the trip home first). */
function goTalk(who: string): void { const go = () => walkToNpcQuest(who); if (useGameStore.getState().status === GameStatus.PLAYING) offerTeleport(go); else go(); }
/** "Track" in the quest window / a click on a tracker row: auto-path to the quest (in a run, a town target offers the trip home first). */
export function trackAndGo(key: string): void {
  const inRun = useGameStore.getState().status === GameStatus.PLAYING;
  if (key === 'main') {
    if (inRun) { const t = mainNav(); if (t && !t.field) offerTeleport(walkToMain); return; }
    walkToMain(); return;
  }
  const d = NPC_QUEST_BY_ID[key.slice(5)]; if (!d) return;
  const st = useGameStore.getState(), s = npcQuestStatus(d, st.npcQuests, st.heroRank);
  if (s === 'AVAILABLE') { const go = () => walkToNpcQuest(d.giver); if (inRun) offerTeleport(go); else go(); return; }
  if (s !== 'ACTIVE') return;
  const go = () => walkToNpcObjective(d);
  if (inRun) { const t = npcQuestNav(d); if (t && !t.field) offerTeleport(go); return; }
  go();
}
/** Distance readout of one tracker row ("42 m", "castle", "here"), written by the shared rAF loop (no React renders). */
function useDistance(get: () => NavTarget | null) {
  const ref = useRef<HTMLSpanElement>(null), acc = useRef(1), last = useRef('');
  useRaf((dt) => {
    acc.current += dt;
    if (acc.current < 0.3 || !ref.current) return;
    acc.current = 0;
    let txt = '';
    if (useGameStore.getState().status === GameStatus.MENU) {
      const t = get();
      if (t) {
        const d = navDist(t);
        txt = t.hop ? (world.village.area === 'CASTLE' ? 'leave castle' : world.village.area === 'CHURCH' ? 'leave chapel' : world.village.area === 'TAVERN' ? 'leave tavern' : world.village.area === 'HOME' ? 'leave house' : world.village.area === 'CAVE' ? 'leave cave' : t.act === 'cave' ? 'in the cave' : 'in the castle') : t.field ? (d < 12 ? 'portal' : `portal ${Math.round(d)} m`) : d <= t.reach + 1 ? 'here' : `${Math.round(d)} m`;
      }
    }
    if (txt !== last.current) { last.current = txt; ref.current.textContent = txt; }
  });
  return ref;
}

const MainRow: React.FC<{ main: StoryStep }> = ({ main }) => {
  const ms = useGameStore((s) => s.story), inv = useGameStore((s) => s.inventory);
  const dist = useDistance(mainNav);
  const c = stepCount(main), have = main.deliver ? Math.min(c, bagCount(inv, main.deliver.id)) : Math.min(ms.p, c);
  // (owner) click = auto-path there again; in a run, a step that waits in town offers a teleport home, else the quest log opens
  const click = () => {
    if (useGameStore.getState().status === GameStatus.PLAYING) { const t = mainNav(); if (!(t && !t.field && offerTeleport(walkToMain))) useUiStore.getState().openQuestLogOn('main'); return; }
    walkToMain();
  };
  const goods = main.deliver ? LOOT_BY_ID[main.deliver.id]?.name : '';
  return (
    <div className="qt-row main" data-k="main" data-s={main.deliver && have >= c ? 'done' : undefined} data-testid="main-quest-row" role="button" title="Click: auto-path" onClick={click}>
      <div className="qt-head"><span>Main Quest</span><span className="qt-dist" ref={dist} /></div>
      {/* (owner: no progress bars - the count sits on the title line, the list stays short) */}
      <div className="qt-title">{main.title}{c > 1 || main.deliver ? <b className="qt-n">{have} / {c}{goods ? ` ${goods}` : ''}</b> : null}</div>
      <div className="qt-line"><b style={{ fontWeight: 500, opacity: 0.85 }}>{main.deliver && have >= c ? `Bring them to ${main.npc}` : main.line}</b></div>
    </div>
  );
};

const SideRow: React.FC<{ d: NpcQuestDef }> = ({ d }) => {
  const nq = useGameStore((s) => s.npcQuests), inv = useGameStore((s) => s.inventory);
  const ready = npcQuestReady(d, nq, inv), n = npcQuestProgress(d, nq, inv), c = d.objective.count;
  const dist = useDistance(() => npcQuestNav(d));
  const o = d.objective;
  return (
    <div data-k="npc" data-s={ready ? 'done' : undefined} className={`qt-row npc ${ready ? 'done' : ''}`} data-testid="npc-quest-row" role="button" title="Click: auto-path"
      onClick={() => {
        const go = () => walkToNpcObjective(d);
        if (useGameStore.getState().status === GameStatus.PLAYING) { if (!(ready && offerTeleport(go))) useUiStore.getState().openQuestLogOn('side:' + d.id); return; }
        go();
      }}>
      <div className="qt-head"><span>{ready ? `Return to ${npcQuestTurnIn(d)}` : d.giver}</span><span className="qt-dist" ref={dist} /></div>
      <div className="qt-title">{d.title}{o.type !== 'TALK' && o.type !== 'LISTEN' && <b className="qt-n">{n} / {c}</b>}</div>
      {o.type === 'TALK' || o.type === 'LISTEN'
        ? <div className="qt-line"><b>{ready ? 'Done' : d.summary}</b></div>
        : !ready && <div className="qt-line"><b style={{ fontWeight: 500, opacity: 0.75 }}>{d.summary}</b></div>}
    </div>
  );
};

/** A side quest that is open but not accepted yet: "Talk to <giver>" (tap = auto-path there; talking starts it). */
const OfferRow: React.FC<{ d: NpcQuestDef }> = ({ d }) => {
  const dist = useDistance(() => offerNav(d));
  return (
    <div data-k="npc" className="qt-row npc" data-testid="npc-offer-row" role="button" title="Click: auto-path" onClick={() => goTalk(d.giver)}>
      <div className="qt-head"><span>{d.giver}</span><span className="qt-dist" ref={dist} /></div>
      <div className="qt-title">{d.title}</div>
      <div className="qt-line"><b>{`Talk to ${d.giver}`}</b></div>
    </div>
  );
};

/** (owner 2026-10-25) A beat the hero woke up to: its quests start once he talks to `who` (no quests by telepathy). */
const MeetRow: React.FC<{ b: Beat }> = ({ b }) => {
  const dist = useDistance(() => whoNav(b.who));
  const main = !!b.story;
  return (
    <div data-k={main ? 'main' : 'npc'} className={`qt-row ${main ? 'main' : 'npc'}`} data-testid="meet-row" role="button" title="Click: auto-path" onClick={() => goTalk(b.who)}>
      <div className="qt-head"><span>{main ? 'Main Quest' : b.who}</span><span className="qt-dist" ref={dist} /></div>
      <div className="qt-title">{b.title}</div>
      <div className="qt-line"><b>{`Talk to ${b.who}`}</b></div>
    </div>
  );
};

export const QuestTracker: React.FC = () => {
  const nq = useGameStore((s) => s.npcQuests), unlocks = useGameStore((s) => s.unlocks);
  const story = NPC_QUESTS.filter((d) => npcQuestStatus(d, nq, 1) === 'ACTIVE');
  const main = useGameStore((s) => liveStep(s));   // (a still-locked main step is hidden: questUnlocks.ts)
  const heroRank = useGameStore((s) => s.heroRank);
  const tracked = useUiStore((s) => s.trackedQuest);
  const [open, setOpen] = React.useState(false);
  const meet = pendingBeats(unlocks);
  const offers = NPC_QUESTS.filter((d) => npcQuestStatus(d, nq, heroRank) === 'AVAILABLE');   // open, waiting for a talk with the giver
  const inv = useGameStore.getState().inventory;
  // one card (the tracked quest, else the main quest, else the first one); the others sit behind "+N side quests"
  const rows: { key: string; node: React.ReactNode }[] = [];
  const mainMeet = meet.filter((b) => b.story);
  if (main) rows.push({ key: 'main', node: <MainRow key="main" main={main} /> });
  else if (mainMeet[0]) rows.push({ key: 'main', node: <MeetRow key="main" b={mainMeet[0]} /> });
  for (const b of meet) if (!b.story) rows.push({ key: 'meet:' + b.id, node: <MeetRow key={b.id} b={b} /> });
  for (const d of [...story.filter((x) => npcQuestReady(x, nq, inv)), ...story.filter((x) => !npcQuestReady(x, nq, inv))]) rows.push({ key: 'side:' + d.id, node: <SideRow key={d.id} d={d} /> });
  for (const d of offers) rows.push({ key: 'side:' + d.id, node: <OfferRow key={d.id} d={d} /> });
  if (!rows.length) return null;
  const first = rows.find((r) => r.key === tracked) ?? rows[0];
  const rest = rows.filter((r) => r !== first);
  return (
    <div className="qt pe" data-testid="quest-tracker">
      {first.node}
      {rest.length > 0 && <button type="button" className="qt-more" data-testid="quest-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Hide' : `+${rest.length} side quest${rest.length > 1 ? 's' : ''}`}</button>}
      {open && <div className="qt-list">{rest.map((r) => r.node)}<button type="button" className="qt-more" onClick={() => useUiStore.getState().openQuestLog(true)}>Open quest log</button></div>}
    </div>
  );
};
