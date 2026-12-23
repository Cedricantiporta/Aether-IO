import React, { useMemo, useState } from 'react';
import { useGameStore, shopPrice, questFree, freeHelmetId } from '../../../store';
import { ITEMS_POOL } from '../../../constants';
import { ItemSlot } from '../../components/ItemSlot';
import { ShopGrid } from '../../components/ShopGrid';
import { Tabs } from '../../components/Tabs';
import { useUiStore } from '../../uiStore';
import { isGear } from '../../lib/game';
import type { Item } from '../../../types';
import { canUseClass } from '../../../itemClass';

const SLOT_ORDER = ['WEAPON', 'HELMET', 'ARMOR', 'GLOVES', 'BOOTS', 'ACCESSORY'];
const SLOT_NAME: Record<string, string> = { ALL: 'All', WEAPON: 'Weapon', HELMET: 'Helmet', ARMOR: 'Armor', GLOVES: 'Gloves', BOOTS: 'Boots', ACCESSORY: 'Trinket' };

/** Armor shop: basic (Common / Rare) gear for the current class at fixed prices. */
const TIER_N: Record<string, number> = { COMMON: 0, UNCOMMON: 1, RARE: 2 };
export const ArmoryTab: React.FC = () => {
  const hero = useGameStore((s) => s.hero);
  const gold = useGameStore((s) => s.gold);
  const freeArmor = useGameStore((s) => questFree(s, 'armor'));   // tutorial "Suit of Steel": one armor piece on the house
  const setBuy = useUiStore((s) => s.setBuyItem);
  const groups = useMemo(() => {
    const stock = ITEMS_POOL.filter((i) => isGear(i) && !i.retired && !i.setName && (i.rarity === 'COMMON' || i.rarity === 'UNCOMMON' || i.rarity === 'RARE') && canUseClass(i, hero));
    const by: Record<string, Item[]> = {};
    for (const it of stock) (by[it.type] ||= []).push(it);
    return SLOT_ORDER.filter((k) => by[k]?.length).map((k) => ({ k, items: by[k].sort((a, b) => (a.rarity === b.rarity ? a.price - b.price : TIER_N[a.rarity] - TIER_N[b.rarity])) }));
  }, [hero]);
  const [cat, setCat] = useState('ALL');
  const tabs = ['ALL', ...groups.map((g) => g.k)];
  const shown = groups.filter((g) => cat === 'ALL' || g.k === cat).flatMap((g) => g.items);
  return (
    <div className="flex flex-col" data-testid="armory-tab">
      {freeArmor && <div className="note mb-3" data-testid="armory-free">Mira's favour: the Common helmet for your class is <b className="text-[var(--good)]">FREE</b>.</div>}
      <Tabs<string> className="shop-tabs" value={cat} onChange={setCat} items={tabs.map((k) => ({ id: k, label: SLOT_NAME[k] ?? k, testid: `armory-cat-${k}` }))} />
      <ShopGrid minRows={4}>
        {shown.map((it) => { const free = freeArmor && it.id === freeHelmetId(hero); return <ItemSlot key={it.id} item={it} fluid size="100%" iconSize="78%" price={free ? 0 : shopPrice(it)} cantAfford={!free && gold < shopPrice(it)} tooltip="buy" compare onClick={() => (free ? setBuy(it, { price: 0, max: 1 }) : setBuy(it))} />; })}
      </ShopGrid>
    </div>
  );
};
