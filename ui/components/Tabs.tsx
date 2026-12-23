import React from 'react';

export interface TabItem<T extends string> { id: T; label: React.ReactNode; icon?: React.ReactNode; dot?: boolean; testid?: string }

/** The one tab style: a row of soft pills, the selected one lighter. Controller LB / RB cycle it (role="tab"). */
export function Tabs<T extends string>({ items, value, onChange, className = '' }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`tabs ${className}`} role="tablist">
      {items.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} data-testid={t.testid} className={`tab pe ${value === t.id ? 'is-active' : ''}`} onClick={() => onChange(t.id)}>
          {t.icon}<span>{t.label}</span>{t.dot && <i className="red-dot" />}
        </button>
      ))}
    </div>
  );
}
