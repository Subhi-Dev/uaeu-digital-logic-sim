import React, { useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  StepForward,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  LAB_PRESETS,
  type SimulationSnapshot,
  type SwitchConflictMode,
  type WireColor,
} from '../engine';
import { WIRE_HEX } from './WireLayer';

interface ToolbarProps {
  activePresetId: string;
  running: boolean;
  activeWireColor: WireColor;
  dimWires: boolean;
  conflictMode: SwitchConflictMode;
  caseOpen: boolean;
  traceOpen: boolean;
  snapshot: SimulationSnapshot;
  onSelectPreset: (presetId: string) => void;
  onToggleRun: () => void;
  onStepOnce: () => void;
  onResetState: () => void;
  onChangeWireColor: (color: WireColor) => void;
  onToggleDimWires: () => void;
  onToggleConflictMode: () => void;
  onSaveJson: () => void;
  onLoadJson: (file: File) => void;
  onClearWires: () => void;
  onToggleCase: () => void;
  onToggleTrace: () => void;
}

const WIRE_COLORS: WireColor[] = ['yellow', 'green', 'blue', 'red'];

export const Toolbar: React.FC<ToolbarProps> = ({
  activePresetId,
  running,
  activeWireColor,
  dimWires,
  conflictMode,
  caseOpen,
  traceOpen,
  snapshot,
  onSelectPreset,
  onToggleRun,
  onStepOnce,
  onResetState,
  onChangeWireColor,
  onToggleDimWires,
  onToggleConflictMode,
  onSaveJson,
  onLoadJson,
  onClearWires,
  onToggleCase,
  onToggleTrace,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const conflictCount = snapshot.conflicts.length;

  return (
    <header className="toolbar">
      {/* Brand */}
      <div className="toolbar-brand">
        <div className="brand-badge">UAEU</div>
        <div className="brand-text">
          <span className="brand-title">Digital Logic Design Lab</span>
          <span className="brand-sub">Tactile 19-Module Magnetic Kit</span>
        </div>
      </div>

      {/* Case drawer toggle + Lab Presets */}
      <div className="toolbar-group">
        <button
          type="button"
          className={`tb-btn ${caseOpen ? 'active-blue' : ''}`}
          onClick={onToggleCase}
          title="Toggle Aluminum Carrying Case"
        >
          <Briefcase size={14} />
          Case
        </button>

        <select
          className="tb-select"
          value={activePresetId}
          onChange={(e) => onSelectPreset(e.target.value)}
          aria-label="Starter Lab Presets"
        >
          {LAB_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          {activePresetId === 'custom' && <option value="custom">Custom Workbench</option>}
        </select>
      </div>

      {/* Simulation Playback */}
      <div className="toolbar-group">
        <button
          type="button"
          className={`tb-btn ${running ? 'active' : ''}`}
          onClick={onToggleRun}
          title="Play / Pause Clock (Space)"
        >
          {running ? <Pause size={14} /> : <Play size={14} />}
          {running ? 'Pause' : 'Run'}
        </button>

        <button
          type="button"
          className="tb-btn"
          onClick={onStepOnce}
          title="Step 1 Full Clock Cycle (S)"
        >
          <StepForward size={14} />
          Step 1×
        </button>

        <button
          type="button"
          className="tb-btn"
          onClick={onResetState}
          title="Reset Sequential State & Trace"
        >
          <RotateCcw size={14} />
        </button>
      </div>

      {/* Jumper Wire Controls */}
      <div className="toolbar-group">
        <div className="wire-swatches" role="radiogroup" aria-label="Jumper wire color">
          {WIRE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`wire-swatch ${activeWireColor === c ? 'selected' : ''}`}
              style={{ background: WIRE_HEX[c].main }}
              onClick={() => onChangeWireColor(c)}
              title={`Wire color: ${c}`}
              aria-label={`Select ${c} wire`}
            />
          ))}
        </div>

        <button
          type="button"
          className={`tb-btn ${dimWires ? 'active-blue' : ''}`}
          onClick={onToggleDimWires}
          title="Dim jumper wires to inspect PCB switches underneath (D)"
        >
          {dimWires ? <EyeOff size={14} /> : <Eye size={14} />}
          Dim Wires
        </button>

        <button
          type="button"
          className="tb-btn danger"
          onClick={onClearWires}
          title="Unplug all jumper wires"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* Switch Override vs Bus Conflict Mode */}
      <div className="toolbar-group">
        <button
          type="button"
          className={`tb-btn ${conflictMode === 'conflict' ? 'active-amber' : ''}`}
          onClick={onToggleConflictMode}
          title="Toggle whether plugged jumper wires override local input slide switches or flag a bus conflict (X) when they differ"
        >
          <ShieldAlert size={14} />
          {conflictMode === 'override' ? 'Wire Overrides SW' : 'SW Conflict Mode'}
        </button>

        {snapshot.oscillating ? (
          <span className="status-pill osc" title="Combinational feedback loop did not settle within 64 steps">
            <AlertTriangle size={12} /> OSC (64)
          </span>
        ) : conflictCount > 0 ? (
          <span className="status-pill conflict" title={snapshot.conflicts[0]?.reason}>
            <AlertTriangle size={12} /> {conflictCount} Bus X
          </span>
        ) : (
          <span className="status-pill ok" title={`${snapshot.poweredModules.size} modules receiving 5V magnetic rail`}>
            <CheckCircle2 size={12} /> {snapshot.poweredModules.size} Powered
          </span>
        )}
      </div>

      {/* Save/Load JSON & Trace Strip */}
      <div className="toolbar-group">
        <button type="button" className="tb-btn" onClick={onSaveJson} title="Save circuit to JSON">
          <Download size={14} />
          Save
        </button>
        <button
          type="button"
          className="tb-btn"
          onClick={() => fileInputRef.current?.click()}
          title="Load circuit from JSON"
        >
          <Upload size={14} />
          Load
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
        <button
          type="button"
          className={`tb-btn ${traceOpen ? 'active-blue' : ''}`}
          onClick={onToggleTrace}
          title="Toggle Signal Trace Strip"
        >
          <Activity size={14} />
          Trace
        </button>
      </div>
    </header>
  );
};
