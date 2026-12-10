import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Download,
  PanelLeft,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  StepForward,
  Trash2,
  Upload,
} from 'lucide-react';
import { LAB_PRESETS, type SwitchConflictMode } from '../engine';

interface ToolbarProps {
  activePresetId: string;
  running: boolean;
  conflictMode: SwitchConflictMode;
  caseOpen: boolean;
  traceOpen: boolean;
  wireCount: number;
  onSelectPreset: (presetId: string) => void;
  onToggleRun: () => void;
  onStepOnce: () => void;
  onResetState: () => void;
  onToggleConflictMode: () => void;
  onSaveJson: () => void;
  onLoadJson: (file: File) => void;
  onClearWires: () => void;
  onToggleCase: () => void;
  onToggleTrace: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  activePresetId,
  running,
  conflictMode,
  caseOpen,
  traceOpen,
  wireCount,
  onSelectPreset,
  onToggleRun,
  onStepOnce,
  onResetState,
  onToggleConflictMode,
  onSaveJson,
  onLoadJson,
  onClearWires,
  onToggleCase,
  onToggleTrace,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Close bench menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="topbar">
      {/* Left: Quiet wordmark + Preset switcher */}
      <div className="topbar-left">
        <button
          type="button"
          className={`btn btn--icon ${caseOpen ? 'btn--active' : ''}`}
          onClick={onToggleCase}
          aria-expanded={caseOpen}
          aria-label="Toggle module kit drawer"
          title="Toggle module kit drawer"
        >
          <PanelLeft size={15} />
        </button>

        <div className="brand-mark">
          <span className="brand-square" aria-hidden="true" />
          <span className="brand-name">UAEU Logic Lab</span>
        </div>

        <span className="topbar-sep" aria-hidden="true" />

        <div className="preset-select-wrap">
          <select
            className="preset-select"
            value={activePresetId}
            onChange={(e) => onSelectPreset(e.target.value)}
            aria-label="Select starter lab preset"
          >
            {LAB_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            {activePresetId === 'custom' && <option value="custom">Custom circuit</option>}
          </select>
          <ChevronDown size={14} className="preset-chevron" aria-hidden="true" />
        </div>
      </div>

      {/* Center: One primary action (Run/Pause) + secondary transport */}
      <div className="topbar-center">
        <button
          type="button"
          className="btn btn--primary"
          onClick={onToggleRun}
          title="Run or pause clock (Space)"
        >
          {running ? <Pause size={14} /> : <Play size={14} />}
          {running ? 'Pause' : 'Run'}
        </button>

        <div className="segmented" role="group" aria-label="Clock stepping controls">
          <button type="button" className="btn" onClick={onStepOnce} title="Advance one full clock cycle (S)">
            <StepForward size={14} />
            Step
          </button>
          <button type="button" className="btn" onClick={onResetState} title="Reset counters and flip-flops">
            <RotateCcw size={13} />
            Reset
          </button>
        </div>
      </div>

      {/* Right: Trace toggle + origin-aware Bench options popover */}
      <div className="topbar-right">
        <button
          type="button"
          className={`btn ${traceOpen ? 'btn--active' : ''}`}
          onClick={onToggleTrace}
          aria-expanded={traceOpen}
        >
          <Activity size={14} />
          Trace
        </button>

        <div className="popover-anchor" ref={popoverRef}>
          <button
            type="button"
            className={`btn ${menuOpen ? 'btn--active' : ''}`}
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <SlidersHorizontal size={14} />
            Bench
          </button>

          {menuOpen && (
            <div className="popover-panel" role="menu">
              <div className="popover-section">
                <span className="popover-label">Input switch behavior</span>
                <button
                  type="button"
                  className="popover-row"
                  role="menuitem"
                  onClick={() => {
                    onToggleConflictMode();
                  }}
                >
                  <span>{conflictMode === 'override' ? 'Wire overrides switch' : 'Flag bus conflict (X)'}</span>
                  <span className="popover-row-sub">Switch</span>
                </button>
              </div>

              <div className="popover-section">
                <span className="popover-label">Circuit file</span>
                <button
                  type="button"
                  className="popover-row"
                  role="menuitem"
                  onClick={() => {
                    onSaveJson();
                    setMenuOpen(false);
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Download size={14} /> Export JSON
                  </span>
                </button>
                <button
                  type="button"
                  className="popover-row"
                  role="menuitem"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setMenuOpen(false);
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Upload size={14} /> Import JSON
                  </span>
                </button>
              </div>

              <div className="popover-section">
                <button
                  type="button"
                  className="popover-row"
                  role="menuitem"
                  style={{ color: wireCount > 0 ? 'var(--sig-danger)' : 'var(--ink-muted)' }}
                  disabled={wireCount === 0}
                  onClick={() => {
                    onClearWires();
                    setMenuOpen(false);
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Trash2 size={14} /> Unplug all wires
                  </span>
                  <span className="popover-row-sub tabular">{wireCount}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onLoadJson(file);
              e.target.value = '';
            }
          }}
        />
      </div>
    </header>
  );
};
