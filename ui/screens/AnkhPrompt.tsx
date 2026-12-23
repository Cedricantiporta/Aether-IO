import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Skull, Sparkles } from '../components/GoldIcons';
import { ankhOffer, reviveWithAnkh } from '../../engine/systems/combat';
import { world } from '../../engine/world';
import { useRaf } from '../hooks/useRaf';
import { Button } from '../components/Button';
import { useGameStore } from '../../store';

/** Death with an Ankh of Life ready: choose to rise again (consumes it, 15 min cooldown) or fall. */
export const AnkhPrompt: React.FC = () => {
  const [open, setOpen] = useState(false);
  const ankhs = useGameStore((s) => s.inventory.reduce((n, i) => (i.type === 'REVIVE' ? n + (i.quantity ?? 1) : n), 0));   // (owner 2026-11-03) Ankhs left
  useRaf(() => { if (ankhOffer.open !== open) setOpen(ankhOffer.open); });   // a discrete flag, polled (no per-frame setState unless it flips)
  const use = () => { if (!reviveWithAnkh()) { ankhOffer.declined = true; ankhOffer.open = false; } setOpen(false); };
  const down = open && world.player.downed;   // co-op: down, not dead: the choice is the Ankh now or waiting for my friend
  const fall = () => { ankhOffer.declined = true; ankhOffer.open = false; setOpen(false); };
  return (
    <AnimatePresence>
      {open && (
        <motion.div key="ankh" className="win-shade pe" style={{ zIndex: 125 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-testid="ankh-prompt">
          <motion.div className="rpg-panel ankh-card" initial={{ scale: 0.85, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 18 }}>
            <div className="ankh-mark">&#9765;</div>
            <div className="go-title">{down ? 'You are down' : 'You have fallen'}</div>
            <p>{down ? 'Your friend can revive you if he stands next to you for 3 seconds. Or use the Ankh of Life in your pack to rise right now with half your health?' : 'The Ankh of Life in your pack hums with light. Use it to rise again with half your health?'}</p>
            <div><span className="tag sun" data-testid="ankh-count">Ankhs left: {ankhs}</span></div>
            <div className="ankh-btns">
              <Button variant="primary" size="lg" onClick={use} data-testid="ankh-use"><Sparkles size={18} /> Rise Again</Button>
              <Button variant="danger" size="lg" onClick={fall} data-testid="ankh-decline"><Skull size={18} /> {down ? 'Wait for my friend' : 'Give up'}</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
