import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Download,
  HelpCircle,
  PanelLeft,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  StepForward,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LAB_PRESETS, type SwitchConflictMode } from '../engine';

interface ToolbarProps {
  activePresetId: string;
  running: boolean;
  conflictMode: SwitchConflictMode;
  caseOpen: boolean;
  traceOpen: boolean;
  soundEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  wireCount: number;
  onSelectPreset: (presetId: string) => void;
  onToggleRun: () => void;
  onStepOnce: () => void;
  onResetState: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleConflictMode: () => void;
  onToggleSound: () => void;
  onOpenShortcuts: () => void;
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
  soundEnabled,
  canUndo,
  canRedo,
  wireCount,
  onSelectPreset,
  onToggleRun,
  onStepOnce,
  onResetState,
  onUndo,
  onRedo,
  onToggleConflictMode,
  onToggleSound,
  onOpenShortcuts,
  onSaveJson,
  onLoadJson,
  onClearWires,
  onToggleCase,
  onToggleTrace,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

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
      {/* Left: Case toggle, quiet wordmark, preset selector */}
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

      {/* Center: Primary Run/Pause + segmented Step/Reset + Undo/Redo */}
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

        <div className="segmented" role="group" aria-label="Undo and redo">
          <button
            type="button"
            className="btn btn--icon"
            style={{ width: 28, height: 26 }}
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo"
            title="Undo (Cmd/Ctrl+Z)"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="btn btn--icon"
            style={{ width: 28, height: 26 }}
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo"
            title="Redo (Cmd/Ctrl+Shift+Z)"
          >
            <Redo2 size={14} />
          </button>
        </div>
      </div>

      {/* Right: Trace toggle + Bench popover + Help */}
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
                <span className="popover-label">Workbench preferences</span>
                <button
                  type="button"
                  className="popover-row"
                  role="menuitem"
                  onClick={onToggleConflictMode}
                >
                  <span>{conflictMode === 'override' ? 'Wire overrides switch' : 'Flag bus conflict (X)'}</span>
                  <span className="popover-row-sub">Toggle</span>
                </button>
                <button
                  type="button"
                  className="popover-row"
                  role="menuitem"
                  onClick={onToggleSound}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                    Tactile sound
                  </span>
                  <span className="popover-row-sub">{soundEnabled ? 'On' : 'Off'}</span>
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

        <button
          type="button"
          className="btn btn--icon"
          onClick={onOpenShortcuts}
          aria-label="Keyboard shortcuts and lab guide"
          title="Keyboard shortcuts (?)"
        >
          <HelpCircle size={15} />
        </button>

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
