import React from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { X } from './GoldIcons';
import { CoinGlyph } from './SkillIcons';
import { CloseX } from './CloseX';

export const Corners: React.FC = () => (
  <>
    <span className="rpg-corner tl" /><span className="rpg-corner tr" /><span className="rpg-corner bl" /><span className="rpg-corner br" />
  </>
);

interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  stone?: boolean; slim?: boolean; corners?: boolean;
}
export const Panel = React.forwardRef<HTMLDivElement, PanelProps>(({ stone, slim, corners = true, className = '', children, ...rest }, ref) => (
  <div ref={ref} className={`rpg-panel ${stone ? 'stone' : ''} ${slim ? 'slim' : ''} ${className}`} {...rest}>
    {corners && <Corners />}
    {children}
  </div>
));
Panel.displayName = 'Panel';

export const MotionPanel = React.forwardRef<HTMLDivElement, HTMLMotionProps<'div'> & { stone?: boolean; slim?: boolean; corners?: boolean }>(
  ({ stone, slim, corners = true, className = '', children, ...rest }, ref) => (
    <motion.div ref={ref} className={`rpg-panel ${stone ? 'stone' : ''} ${slim ? 'slim' : ''} ${className}`} {...rest}>
      {corners && <Corners />}
      {children as React.ReactNode}
    </motion.div>
  ),
);
MotionPanel.displayName = 'MotionPanel';

export const Ribbon: React.FC<{ tone?: 'red' | 'gold' | 'blue' | 'green' | 'dark' | 'purple'; className?: string; style?: React.CSSProperties; children: React.ReactNode }> = ({ tone = 'red', className = '', style, children }) => (
  <div className={`rpg-ribbon ${className}`} data-tone={tone} style={style}>{children}</div>
);

export const CurrencyPill: React.FC<{ icon?: React.ReactNode; label?: string; value: React.ReactNode }> = ({ icon = <CoinGlyph size={20} />, label, value }) => (
  <span className="rpg-pill">{icon}{label && <span className="pill-label">{label}</span>}<span className="rpg-num">{value}</span></span>
);

/** The one window header: icon + title left, optional tabs, extras, close right. */
export const PanelHead: React.FC<{ icon?: React.ReactNode; title: string; sub?: string; onClose?: () => void; right?: React.ReactNode; tabs?: React.ReactNode }> = ({ icon, title, sub, onClose, right, tabs }) => (
  <div className="panel-head">
    <div className="head-main">
      {icon && <div className="head-icon">{icon}</div>}
      <div className="min-w-0">
        <div className="rpg-title head-title">{title}</div>
        {sub && <div className="head-sub">{sub}</div>}
      </div>
    </div>
    {tabs}
    <div className="head-right">
      {right}
      {onClose && <CloseX onClick={onClose} />}
    </div>
  </div>
);

export const StatLine: React.FC<{ label: string; value: React.ReactNode; tone?: 'pos' | 'neg' }> = ({ label, value, tone }) => (
  <div className="flex items-center justify-between gap-3 py-[.28rem]">
    <span className="rpg-label">{label}</span>
    <span className={`rpg-num text-sm ${tone === 'pos' ? 'text-[var(--good)]' : tone === 'neg' ? 'text-[var(--bad)]' : ''}`}>{value}</span>
  </div>
);
