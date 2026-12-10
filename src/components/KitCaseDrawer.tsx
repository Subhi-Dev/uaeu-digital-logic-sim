import React, { useMemo, useState } from 'react';
import { Briefcase, ChevronLeft, Plus } from 'lucide-react';
import { MODULE_CATALOG, type ModuleCategory, type ModuleId, type PlacedModule } from '../engine';

interface KitCaseDrawerProps {
  open: boolean;
  placedModules: PlacedModule[];
  onClose: () => void;
  onAddModule: (moduleId: ModuleId) => void;
  onDragStartFromCase: (e: React.DragEvent, moduleId: ModuleId) => void;
}

const CATEGORY_ORDER: Array<{ key: ModuleCategory | 'power-io'; label: string; filter: (c: ModuleCategory) => boolean }> = [
  { key: 'power-io', label: 'Power, Clock & I/O (4)', filter: (c) => c === 'power' || c === 'io' },
  { key: 'gates', label: 'Series A — Logic Gates (7)', filter: (c) => c === 'gates' },
  { key: 'msi', label: 'Series B — MSI & Bus (4)', filter: (c) => c === 'msi' },
  { key: 'sequential', label: 'Series B — Flip-Flops & Counters (4)', filter: (c) => c === 'sequential' },
];

export const KitCaseDrawer: React.FC<KitCaseDrawerProps> = ({
  open,
  placedModules,
  onClose,
  onAddModule,
  onDragStartFromCase,
}) => {
  const [query, setQuery] = useState('');

  const countsById = useMemo(() => {
    const map = new Map<ModuleId, number>();
    for (const m of placedModules) {
      map.set(m.moduleId, (map.get(m.moduleId) ?? 0) + 1);
    }
    return map;
  }, [placedModules]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MODULE_CATALOG;
    return MODULE_CATALOG.filter(
      (m) =>
        m.code.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.ic.toLowerCase().includes(q) ||
        m.shortName.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <aside className={`case-drawer ${open ? '' : 'collapsed'}`} aria-label="UAEU Aluminum Carrying Case">
      <div className="case-header">
        <span className="case-clasp">
          <Briefcase size={14} />
          UAEU Kit Case (19)
        </span>
        <button
          type="button"
          onClick={onClose}
          title="Collapse carrying case"
          style={{
            background: 'rgba(15,23,42,0.16)',
            border: '1px solid rgba(15,23,42,0.28)',
            borderRadius: 4,
            cursor: 'pointer',
            display: 'inline-flex',
            padding: 2,
            color: '#111827',
          }}
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      <div className="case-search-bar">
        <input
          type="text"
          className="case-search-input"
          placeholder="Filter modules (e.g. 74HC04, B6, XOR)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="case-foam-body">
        {CATEGORY_ORDER.map((section) => {
          const items = filtered.filter((m) => section.filter(m.category));
          if (items.length === 0) return null;
          return (
            <div key={section.key}>
              <div className="case-section-title">{section.label}</div>
              <div className="case-grid">
                {items.map((spec) => {
                  const placed = countsById.get(spec.id) ?? 0;
                  return (
                    <div key={spec.id} className="foam-cutout">
                      <div
                        className={`case-tile-card ${spec.pcbColor === 'red' ? 'red-pcb' : 'white-pcb'}`}
                        draggable
                        onDragStart={(e) => onDragStartFromCase(e, spec.id)}
                        onClick={() => onAddModule(spec.id)}
                        title={`${spec.name} (${spec.ic}) — Click or drag onto magnetic board`}
                      >
                        <div className="case-tile-top">
                          <span className="case-code-badge">{spec.code}</span>
                          {placed > 0 ? (
                            <span className="case-placed-count">×{placed}</span>
                          ) : (
                            <Plus size={12} opacity={0.65} />
                          )}
                        </div>
                        <div className="case-tile-name">{spec.shortName}</div>
                        <div className="case-tile-ic">{spec.ic}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
