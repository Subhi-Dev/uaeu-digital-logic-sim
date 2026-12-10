import React, { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { MODULE_CATALOG, type ModuleCategory, type ModuleId, type PlacedModule } from '../engine';

interface KitCaseDrawerProps {
  open: boolean;
  placedModules: PlacedModule[];
  onClose: () => void;
  onAddModule: (moduleId: ModuleId) => void;
  onDragStartFromCase: (e: React.DragEvent, moduleId: ModuleId) => void;
}

type FilterTab = 'all' | 'io' | 'gates' | 'msi' | 'sequential';

const TABS: Array<{ id: FilterTab; label: string; match: (cat: ModuleCategory) => boolean }> = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'io', label: 'I/O', match: (c) => c === 'power' || c === 'io' },
  { id: 'gates', label: 'Gates', match: (c) => c === 'gates' },
  { id: 'msi', label: 'MSI', match: (c) => c === 'msi' },
  { id: 'sequential', label: 'Seq', match: (c) => c === 'sequential' },
];

export const KitCaseDrawer: React.FC<KitCaseDrawerProps> = ({
  open,
  placedModules,
  onClose,
  onAddModule,
  onDragStartFromCase,
}) => {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  const countsById = useMemo(() => {
    const map = new Map<ModuleId, number>();
    for (const m of placedModules) {
      map.set(m.moduleId, (map.get(m.moduleId) ?? 0) + 1);
    }
    return map;
  }, [placedModules]);

  const activeTabIdx = TABS.findIndex((t) => t.id === activeTab);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tab = TABS[activeTabIdx] ?? TABS[0];
    return MODULE_CATALOG.filter((m) => {
      if (!tab.match(m.category)) return false;
      if (!q) return true;
      return (
        m.code.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.ic.toLowerCase().includes(q) ||
        m.pcbTitle.toLowerCase().includes(q)
      );
    });
  }, [query, activeTabIdx]);

  if (!open) return null;

  return (
    <aside className="parts-tray" aria-label="UAEU 19-Module Kit Case">
      <div className="parts-tray-header">
        <span className="parts-tray-title">
          Kit modules
          <span className="parts-count tabular">{MODULE_CATALOG.length}</span>
        </span>
        <button
          type="button"
          className="btn btn--icon"
          style={{ width: 26, height: 26, border: 'none' }}
          onClick={onClose}
          aria-label="Close kit drawer"
          title="Close kit drawer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="parts-controls">
        <input
          type="text"
          className="parts-search"
          placeholder="Search code or IC (e.g. B6, 74HC04)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Filter modules"
        />

        <div className="parts-tabs" role="tablist" aria-label="Module category">
          <div
            className="parts-tab-indicator"
            style={{ transform: `translateX(${activeTabIdx * 100}%)` }}
            aria-hidden="true"
          />
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`parts-tab ${activeTab === t.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="parts-list">
        {filtered.length === 0 ? (
          <div style={{ padding: '24px 16px', fontSize: 13, color: 'var(--ink-muted)', textAlign: 'center' }}>
            No modules match “{query}”.
          </div>
        ) : (
          filtered.map((spec) => {
            const placed = countsById.get(spec.id) ?? 0;
            return (
              <button
                key={spec.id}
                type="button"
                className="part-row"
                draggable
                onDragStart={(e) => onDragStartFromCase(e, spec.id)}
                onClick={() => onAddModule(spec.id)}
                title={`${spec.name} (${spec.ic}) — Click or drag to snap onto board`}
              >
                <span className={`part-chip ${spec.frameColor === 'red' ? 'part-chip--red' : ''}`}>{spec.code}</span>
                <span className="part-meta">
                  <span className="part-name">{spec.name}</span>
                  <span className="part-ic">{spec.ic}</span>
                </span>
                <span className="part-right">
                  {placed > 0 && <span className="part-qty tabular">×{placed}</span>}
                  <Plus size={14} />
                </span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
