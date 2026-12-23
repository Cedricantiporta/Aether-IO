import { betterGearIds } from '../lib/alerts';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown } from '../components/GoldIcons';
import { useGameStore, calculateTotalCP, calculateItemCP, RANK_REQ, itemReq, RARITY_COLOR } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import type { Item } from '../../types';
import type { EquipSlot } from '../../storeTypes';
import { Panel, PanelHead, CurrencyPill } from '../components/Frame';
import { BagGlyph } from '../components/ItemArt';
import { ItemSlot } from '../components/ItemSlot';
import { ItemTipCard } from '../components/ItemTip';
import { Tabs } from '../components/Tabs';
import { heroArt } from '../lib/heroArt';
import { useUiStore } from '../uiStore';
import { SORTS, isGear, sortedItems, sellPrice, RARITY_TEXT } from '../lib/game';
import { canUseClass } from '../../itemClass';
import { recycleYieldAll } from '../../crafting';
import { useDrop, reorder } from '../lib/dnd';
import { DropCell } from '../components/DropCell';
import { device } from '../../engine/device';

const TYPE_RANK: Record<string, number> = { WEAPON: 9, HELMET: 8, ARMOR: 7, GLOVES: 6, BOOTS: 5, ACCESSORY: 4, PET: 3, POTION: 2, CORE: 1, REVIVE: 0, LOOT: 0 };

/** Paper-doll slot: click to unequip, drag out to the bag, drop a matching bag item on it to equip. */
const RANK: Record<string, number> = { COMMON: 0, RARE: 1, EPIC: 2, LEGENDARY: 3, MYTHIC: 4 };

const DollSlot: React.FC<{ slot: EquipSlot; label: string; item: Item | null; onClick: () => void }> = ({ slot, label, item, onClick }) => {
  const equip = useGameStore((s) => s.equipItem);
  const { hot, props } = useDrop((d) => d.from === 'BAG' && d.item.type.toLowerCase() === slot, (d) => equip(d.item));
  return (
    <div className={`flex flex-col items-center gap-1 drop-zone ${hot ? 'drop-hot' : ''}`} {...props}>
      <ItemSlot item={item} size="var(--cell)" iconSize="78%" fluid={false} onClick={item ? onClick : undefined} emptyLabel=" " tooltip="sell" compare={false} className={item ? '' : 'hoverable'}
        drag={item ? { from: 'EQUIP', item, slot } : null} />
      <span className="doll-lbl">{label}</span>
    </div>
  );
};

type Cat = 'ALL' | 'WEAPON' | 'ARMOR' | 'ACCESSORY' | 'CONSUMABLE' | 'MATERIAL' | 'PET' | 'ETC';
// four top tabs (MMO style): everything / weapons and armour / accessories and pets / consumables, materials, goods
const CATS: { id: Cat; label: string }[] = [
  { id: 'ALL', label: 'All' }, { id: 'WEAPON', label: 'Gear' }, { id: 'ACCESSORY', label: 'Trinkets' }, { id: 'ETC', label: 'Other' },
];
const catOf = (it: Item): Cat => it.type === 'WEAPON' || it.type === 'ARMOR' || it.type === 'HELMET' || it.type === 'GLOVES' || it.type === 'BOOTS' ? 'WEAPON'
  : it.type === 'ACCESSORY' || it.type === 'PET' || it.type === 'TOOL' ? 'ACCESSORY' : 'ETC';

export const InventoryPanel: React.FC = () => {
  const { inventory, max, equipment, level, rank, materials, hero, stats } = useGameStore(useShallow((s) => ({
    inventory: s.inventory, max: s.maxInventorySlots, equipment: s.equipment, level: s.level, rank: s.heroRank, materials: s.materials, hero: s.hero, stats: s.stats,
  })));
  const { equipItem, unequipItem, autoEquip, toggleInventory, closeAllUI, invOpen } = useGameStore(useShallow((s) => ({
    equipItem: s.equipItem, unequipItem: s.unequipItem, autoEquip: s.autoEquip, toggleInventory: s.toggleInventory, closeAllUI: s.closeAllUI, invOpen: s.isInventoryOpen,
  })));
  const shopTab = useGameStore((s) => (s.isShopOpen ? s.activeShopTab : null));
  const { selected, setSelected, setSell } = useUiStore(useShallow((s) => ({ selected: s.selectedItem, setSelected: s.setSelectedItem, setSell: s.setSellItem })));
  const recycleItems = useGameStore((s) => s.recycleItems);
  const drinkElixir = useGameStore((s) => s.drinkElixir);
  const askConfirm = useUiStore((s) => s.askConfirm);
  const [delMode, setDelMode] = useState(false);
  // bulk sell (any shop but the warehouse): pick items, then sell them together; Epic+ gear asks first
  const [sellMode, setSellMode] = useState(false);
  const { sellItem, sellItems, sellAllLoot } = useGameStore(useShallow((s) => ({ sellItem: s.sellItem, sellItems: s.sellItems, sellAllLoot: s.sellAllLoot })));
  const canSell = !!shopTab && shopTab !== 'WAREHOUSE';
  const [delSel, setDelSel] = useState<string[]>([]);
  const toggleDel = (id: string) => setDelSel((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const exitDel = () => { setDelMode(false); setSellMode(false); setDelSel([]); };
  const sellValue = (it: Item) => sellPrice(it) * (it.quantity || 1);
  const bulkSell = () => {
    const picked = inventory.filter((i) => delSel.includes(i.id));
    if (!picked.length) return;
    const go = () => {
      const stacks = picked.filter((i) => (i.quantity || 1) > 1 || i.type === 'LOOT' || i.type === 'SHARD');
      const rest = picked.filter((i) => !stacks.includes(i));
      for (const st of stacks) sellItem(st, st.quantity || 1);
      if (rest.length) sellItems(rest);
      exitDel();
    };
    const precious = picked.filter((i) => i.type !== 'LOOT' && i.type !== 'SHARD' && RANK[i.rarity] >= 2);
    if (precious.length) askConfirm({ title: `Sell ${picked.length} item${picked.length > 1 ? 's' : ''}?`, body: `${precious.length} of them ${precious.length > 1 ? 'are' : 'is'} Epic or better (${precious.slice(0, 3).map((i) => i.name).join(', ')}${precious.length > 3 ? '...' : ''}). Sell anyway?`, confirmLabel: 'Sell', tone: 'danger', onConfirm: go });
    else go();
  };
  const [sortIdx, setSortIdx] = useState(-1);   // last Sort applied (the bag keeps its manual order otherwise)
  const reorderItems = useGameStore((s) => s.reorderItems);
  const [cat, setCat] = useState<Cat>('ALL');
  // phones: beside a shop the bag gets half the screen, so there the paper doll is folded by default (more room for the grid)
  const [equipWide, setEquipWide] = useState(true);
  const [equipSplit, setEquipSplit] = useState(false);
  const split = !!shopTab && document.documentElement.classList.contains('compact');
  const equipOpen = split ? equipSplit : equipWide;
  const setEquipOpen = split ? setEquipSplit : setEquipWide;
  const armed = useRef<string | null>(null);   // touch: the first tap shows the item's tooltip, a second tap equips / drinks
  const chrOpen = useGameStore((s) => s.isCharacterSheetOpen);
  const solo = !shopTab && !chrOpen;   // alone: the centred window with a detail pane; beside a shop / the hero sheet: the side panel
  const [pick, setPick] = useState<string | null>(null);

  const sorted = inventory;   // manual order: drag items onto each other to swap them, Sort orders the bag once

  const selectedLive = selected ? (inventory.find((i) => i === selected) ?? inventory.find((i) => i.id === selected.id)) : null;

  const lockedFor = (it: Item) => isGear(it) && (itemReq(it) > rank || !canUseClass(it, hero));
  const { deposit, withdraw } = useGameStore(useShallow((s) => ({ deposit: s.depositItem, withdraw: s.withdrawItem })));
  // the bag accepts equipped items (unequip) and warehouse items (withdraw)
  const bagDrop = useDrop((d) => d.from === 'EQUIP' || d.from === 'WAREHOUSE', (d) => { if (d.from === 'EQUIP' && d.slot) unequipItem(d.slot); else withdraw(d.item.id); });
  const upgradeOpen = useUiStore((s) => s.blacksmithTab === 'UPGRADE') && shopTab === 'BLACKSMITH';
  // blacksmith Upgrade tab open: clicking a worn piece selects it for upgrade instead of unequipping it
  const clickWorn = (slot: EquipSlot) => { const it = equipment[slot]; if (it && upgradeOpen && isGear(it) && it.type !== 'PET') setSelected(it); else unequipItem(slot); };
  const click = (it: Item) => {
    if (delMode || sellMode) { toggleDel(it.id); return; }
    if (shopTab === 'WAREHOUSE') { deposit(it.id); return; }
    if (shopTab === 'BLACKSMITH') { setSelected(it); return; }
    if (shopTab === 'SUPPLIES' || shopTab === 'PETS') { setSell(it); return; }
    if (solo) { if (pick !== it.id) { setPick(it.id); return; } }   // first click shows it on the right, the second one uses it
    else if (device.touch && armed.current !== it.id) { armed.current = it.id; return; }
    armed.current = null;
    use(it);
  };
  const use = (it: Item) => {
    if (it.type === 'ELIXIR') { drinkElixir(it); return; }   // drink: buff for the next run (or the rest of this one)
    if ((isGear(it) && !lockedFor(it)) || it.type === 'TOOL') equipItem(it);
  };
  const shown = useMemo(() => (cat === 'ALL' ? sorted : sorted.filter((i) => catOf(i) === cat)), [sorted, cat]);
  // better gear than what is worn: red dot on the item and on its category tab (and ALL)
  const seeItem = useGameStore((s) => s.seeItem);
  // (owner) opening the bag once is enough: when it closes, every "new" dot goes (no hovering each item)
  useEffect(() => () => {
    const st = useGameStore.getState();
    if (st.inventory.some((i) => i.isNew)) useGameStore.setState({ inventory: st.inventory.map((i) => (i.isNew ? { ...i, isNew: false } : i)) });
  }, []);
  const better = useMemo(() => betterGearIds(inventory, equipment, hero, rank), [inventory, equipment, hero, rank]);
  const betterCats = useMemo(() => { const c = new Set<string>(); for (const i of inventory) if (better.has(i.id)) { c.add(catOf(i)); c.add('ALL'); } return c; }, [inventory, better]);
  const empty = cat === 'ALL' ? Math.max(0, max - inventory.length) : Math.max(0, Math.max(12, Math.ceil(shown.length / 4) * 4 + 4) - shown.length);
  const chips: [string, string][] = [
    ['Health', String(Math.round(stats.maxHealth))], ['Attack', String(Math.round(stats.damage))],
    ['Defense', stats.defense.toFixed(0)], ['Speed', stats.moveSpeed.toFixed(1)],
  ];
  const picked = solo && pick ? inventory.find((i) => i.id === pick) ?? null : null;
  const usable = !!picked && (picked.type === 'ELIXIR' || picked.type === 'TOOL' || (isGear(picked) && !lockedFor(picked)));
  const tabs = <Tabs<Cat> className="bag-tabs" value={cat} onChange={setCat} items={CATS.map((c) => ({ id: c.id, label: c.label, dot: betterCats.has(c.id), testid: `bag-tab-${c.id}` }))} />;
  const dollSlot = (slot: EquipSlot, label: string) => <DollSlot slot={slot} label={label} item={equipment[slot]} onClick={() => clickWorn(slot)} />;
  const statList = (
    <div className="bag-stats">
      <div className="bag-power"><span>Power</span><b>{calculateTotalCP(stats).toLocaleString()}</b></div>
      <div className="bag-stat-grid">{chips.map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}</div>
    </div>
  );
  const grid = (
    <div className="bag-grid-wrap rpg-scroll">
      <div className="bag-grid slot-grid">
        {shown.map((it, i) => (
          <DropCell key={`${it.id}-${i}`} accept={(d) => d.from === 'BAG' && d.item.id !== it.id} onDrop={(d) => reorderItems('inventory', reorder(inventory, d.item.id, it.id))}>
            <ItemSlot item={it} fluid size="100%" iconSize="78%" locked={lockedFor(it)} onSeen={it.isNew ? () => seeItem(it.id) : undefined} selected={(!!selectedLive && selectedLive === it && shopTab === 'BLACKSMITH') || (!!picked && picked.id === it.id)}
              onClick={() => click(it)} tooltip="sell" drag={delMode || sellMode ? null : { from: 'BAG', item: it }} className={(delMode || sellMode) && delSel.includes(it.id) ? (sellMode ? 'is-sell' : 'is-del') : delMode || sellMode ? 'del-pick' : ''}>
              {better.has(it.id) ? <i className="red-dot" data-testid="item-dot" /> : it.isNew ? <i className="new-dot" data-testid="new-dot" /> : null}
            </ItemSlot>
          </DropCell>
        ))}
        {Array.from({ length: empty }).map((_, i) => (
          <DropCell key={`e${i}`} accept={(d) => d.from === 'BAG'} onDrop={(d) => reorderItems('inventory', reorder(inventory, d.item.id, null))}>
            <div className="rpg-slot fluid is-empty" style={{ ['--slot' as any]: '100%' }} />
          </DropCell>
        ))}
      </div>
    </div>
  );
  const foot = (
    <div className="bag-foot">
      <span className="bag-count">{inventory.length} of {max} used</span>
      <div className="bag-foot-btns">
            {sellMode ? (<>
              <button className="rpg-btn rpg-btn-sm" onClick={exitDel}>Cancel</button>
              <button className="rpg-btn rpg-btn-primary rpg-btn-sm" disabled={!delSel.length} data-testid="bag-sell-go" onClick={bulkSell}>
                Sell ({delSel.length}) · {inventory.filter((i) => delSel.includes(i.id)).reduce((n, i) => n + sellValue(i), 0).toLocaleString()}g</button>
            </>) : delMode ? (<>
              <button className="rpg-btn rpg-btn-sm" onClick={exitDel}>Cancel</button>
              {(['COMMON', 'UNCOMMON', 'RARE', 'EPIC'] as const).map((r) => {   // quick picks: every unequipped piece of gear of a tier
                const ids = inventory.filter((i) => i.rarity === r && isGear(i)).map((i) => i.id);
                return ids.length ? <button key={r} className="rpg-btn rpg-btn-sm" style={{ color: RARITY_TEXT[r] }} title={`Select all ${r.toLowerCase()} gear`}
                  onClick={() => setDelSel((l) => (ids.every((id) => l.includes(id)) ? l.filter((x) => !ids.includes(x)) : [...new Set([...l, ...ids])]))}>{r.slice(0, 3)} {ids.length}</button> : null;
              })}
              <button className="rpg-btn rpg-btn-sm bag-del-go" disabled={!delSel.length} data-testid="bag-del-go" onClick={() => {
                const picked = inventory.filter((i) => delSel.includes(i.id)), gear = picked.filter(isGear), other = picked.length - gear.length;
                const y = recycleYieldAll(gear), precious = gear.filter((i) => RANK[i.rarity] >= 2).length;
                askConfirm({ title: `Recycle ${picked.length} item${picked.length > 1 ? 's' : ''}?`,
                  body: `${gear.length ? `Gear becomes ${y.shards} shard${y.shards === 1 ? '' : 's'} of its tier${y.cores ? ` + ${y.cores} core${y.cores > 1 ? 's' : ''}` : ''}.` : ''}${precious ? ` ${precious} of them ${precious > 1 ? 'are' : 'is'} Epic or better.` : ''}${other ? ` ${other} other item${other > 1 ? 's are' : ' is'} discarded for nothing.` : ''}`,
                  confirmLabel: 'Recycle', tone: 'danger', onConfirm: () => { recycleItems(delSel); exitDel(); } });
              }}>Recycle ({delSel.length})</button>
            </>) : (<>
              {/* (owner: Sell loot / Bulk sell live in the shops only - redundant in the bag) */}
              <button className="rpg-btn rpg-btn-sm" onClick={() => setDelMode(true)} title="Select items to recycle into shards" data-testid="bag-del">Recycle</button>
              <button className="rpg-btn rpg-btn-sm" onClick={() => { const n = (sortIdx + 1) % SORTS.length; setSortIdx(n); reorderItems('inventory', sortedItems(inventory, SORTS[n], calculateItemCP)); }}
                title={`Sort by ${SORTS[(sortIdx + 1) % SORTS.length].toLowerCase()}`}>Sort</button>
              <button className="rpg-btn rpg-btn-primary rpg-btn-sm" onClick={autoEquip} data-testid="bag-auto">Equip best</button>
            </>)}
      </div>
    </div>
  );

  const head = <PanelHead icon={<BagGlyph size={34} />} title="Bag" onClose={invOpen ? toggleInventory : closeAllUI} tabs={solo ? tabs : undefined} />;
  if (solo) return (
    <motion.div key="solo" initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .97 }} transition={{ duration: .16 }}
      className="win-shade pe" onPointerDown={(e) => { if (e.target === e.currentTarget) toggleInventory(); }}>
      <Panel className={`win win-bag drop-zone ${bagDrop.hot ? 'drop-hot' : ''}`} {...bagDrop.props}>
        {head}
        <div className="bag-body">
          <div className="bag-left rpg-scroll">
            <div className="doll" data-testid="paper-doll">
              <div>{dollSlot('helmet', 'Helmet')}{dollSlot('weapon', 'Weapon')}{dollSlot('gloves', 'Gloves')}{dollSlot('accessory', 'Accessory')}</div>
              <img className="doll-hero" src={heroArt(hero)} alt="" draggable={false} />
              <div>{dollSlot('armor', 'Armor')}{dollSlot('boots', 'Boots')}{dollSlot('pet', 'Pet')}</div>
            </div>
            {statList}
          </div>
          {grid}
          <div className="bag-detail" data-testid="bag-detail">
            {picked ? (<>
              <div className="bag-detail-scroll rpg-scroll">
                <ItemSlot item={picked} size="5.4rem" iconSize="78%" tooltip="none" noTip />
                <ItemTipCard item={picked} price="sell" />
              </div>
              {usable && <button type="button" className="rpg-btn rpg-btn-primary" data-testid="bag-use" onClick={() => use(picked)}>{picked.type === 'ELIXIR' ? 'Drink' : 'Equip'}</button>}
            </>) : <p className="bag-detail-none">Pick an item to see it here.</p>}
          </div>
        </div>
        {foot}
      </Panel>
    </motion.div>
  );
  return (
    <motion.div key="side" initial={{ x: '-105%' }} animate={{ x: 0 }} exit={{ x: '-105%' }} transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="side-panel bag-side pe">
      <Panel className={`win drop-zone ${bagDrop.hot ? 'drop-hot' : ''}`} {...bagDrop.props}>
        {head}
        {/* equipped (collapsible paper doll) */}
        <div className="bag-equip">
          <button className="bag-equip-head" onClick={() => setEquipOpen((v) => !v)} aria-expanded={equipOpen}>
            <span>Equipped · Lv {level}</span>
            <span className="bag-equip-cp">Power <b>{calculateTotalCP(stats).toLocaleString()}</b><ChevronDown size={16} style={{ transform: equipOpen ? 'rotate(180deg)' : undefined }} /></span>
          </button>
          {equipOpen && (
            <div className="bag-equip-row" data-testid="paper-doll">
              <span />{dollSlot('helmet', 'Helmet')}<span />
              {dollSlot('weapon', 'Weapon')}{dollSlot('armor', 'Armor')}{dollSlot('gloves', 'Gloves')}
              {dollSlot('accessory', 'Accessory')}{dollSlot('boots', 'Boots')}{dollSlot('pet', 'Pet')}
            </div>
          )}
        </div>
        {tabs}
        {grid}
        {foot}
      </Panel>
    </motion.div>
  );
};
