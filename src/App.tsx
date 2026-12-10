import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import {
  advanceSimulationTime,
  createInitialRuntime,
  createPlacedModule,
  deserializeCircuit,
  evaluateCircuit,
  LAB_PRESETS,
  pinKey,
  serializeCircuit,
  stepClockFullCycle,
  type CircuitState,
  type ClockFrequencyHz,
  type ModuleId,
  type SimulationSnapshot,
  type Wire,
  type WireColor,
} from './engine';
import { KitCaseDrawer } from './components/KitCaseDrawer';
import { ModuleTile, TILE_SIZE } from './components/ModuleTile';
import { Toolbar } from './components/Toolbar';
import { TraceStrip } from './components/TraceStrip';
import { WIRE_HEX, WireLayer } from './components/WireLayer';

const BOARD_COLS = 6;
const BOARD_ROWS = 3;
const CELL_GAP = 6;
const BOARD_PADDING = 16;

const SVG_WIDTH = BOARD_PADDING * 2 + BOARD_COLS * TILE_SIZE + (BOARD_COLS - 1) * CELL_GAP;
const SVG_HEIGHT = BOARD_PADDING * 2 + BOARD_ROWS * TILE_SIZE + (BOARD_ROWS - 1) * CELL_GAP;

const WIRE_COLORS: WireColor[] = ['yellow', 'green', 'blue', 'red'];

function clonePresetCircuit(presetId: string): { circuit: CircuitState; tracePins: string[] } {
  const preset = LAB_PRESETS.find((p) => p.id === presetId) ?? LAB_PRESETS[0];
  return {
    circuit: deserializeCircuit(serializeCircuit(preset.circuit)),
    tracePins: [...preset.defaultTracePins],
  };
}

function cellOrigin(col: number, row: number): { x: number; y: number } {
  return {
    x: BOARD_PADDING + col * (TILE_SIZE + CELL_GAP),
    y: BOARD_PADDING + row * (TILE_SIZE + CELL_GAP),
  };
}

function coordsToCell(x: number, y: number): { col: number; row: number } {
  const col = Math.floor((x - BOARD_PADDING + CELL_GAP / 2) / (TILE_SIZE + CELL_GAP));
  const row = Math.floor((y - BOARD_PADDING + CELL_GAP / 2) / (TILE_SIZE + CELL_GAP));
  return {
    col: Math.max(0, Math.min(BOARD_COLS - 1, col)),
    row: Math.max(0, Math.min(BOARD_ROWS - 1, row)),
  };
}

function formatClockRate(hz: number): string {
  return hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`;
}

export const App: React.FC = () => {
  const initial = useMemo(() => clonePresetCircuit(LAB_PRESETS[0].id), []);

  const [activePresetId, setActivePresetId] = useState<string>(LAB_PRESETS[0].id);
  const [circuit, setCircuit] = useState<CircuitState>(initial.circuit);
  const [tracePins, setTracePins] = useState<string[]>(initial.tracePins);
  const [running, setRunning] = useState<boolean>(true);
  const [activeWireColor, setActiveWireColor] = useState<WireColor>('yellow');
  const [dimWires, setDimWires] = useState<boolean>(false);
  const [caseOpen, setCaseOpen] = useState<boolean>(true);
  const [traceOpen, setTraceOpen] = useState<boolean>(false);

  const [activeWireStart, setActiveWireStart] = useState<{ instanceId: string; pinId: string } | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [draggingTile, setDraggingTile] = useState<{
    instanceId: string;
    offsetX: number;
    offsetY: number;
    currX: number;
    currY: number;
    targetCol: number;
    targetRow: number;
  } | null>(null);

  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() =>
    evaluateCircuit(initial.circuit, createInitialRuntime(), {
      recordTrace: true,
      tracePins: initial.tracePins,
    }),
  );

  const svgRef = useRef<SVGSVGElement>(null);
  const circuitRef = useRef(circuit);
  circuitRef.current = circuit;
  const tracePinsRef = useRef(tracePins);
  tracePinsRef.current = tracePins;
  const runtimeRef = useRef(snapshot.runtime);
  runtimeRef.current = snapshot.runtime;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const recomputeNow = useCallback((nextCircuit: CircuitState, resetRuntime = false, customTrace?: string[]) => {
    const baseRuntime = resetRuntime ? createInitialRuntime() : runtimeRef.current;
    const snap = evaluateCircuit(nextCircuit, baseRuntime, {
      recordTrace: true,
      tracePins: customTrace ?? tracePinsRef.current,
    });
    runtimeRef.current = snap.runtime;
    setSnapshot(snap);
  }, []);

  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const { snapshot: nextSnap, halfCyclesExecuted } = advanceSimulationTime(
        circuitRef.current,
        runtimeRef.current,
        dtSec,
        tracePinsRef.current,
      );
      runtimeRef.current = nextSnap.runtime;
      if (halfCyclesExecuted > 0) {
        setSnapshot(nextSnap);
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [running]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape') {
        setActiveWireStart(null);
      } else if (e.key === ' ') {
        e.preventDefault();
        setRunning((r) => !r);
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const snap = stepClockFullCycle(circuitRef.current, runtimeRef.current, tracePinsRef.current);
        runtimeRef.current = snap.runtime;
        setSnapshot(snap);
      } else if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey) {
        setDimWires((d) => !d);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const clientToSvg = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  }, []);

  const wiredPins = useMemo(() => {
    const s = new Set<string>();
    for (const w of circuit.wires) {
      s.add(pinKey(w.fromModule, w.fromPin));
      s.add(pinKey(w.toModule, w.toPin));
    }
    return s;
  }, [circuit.wires]);

  const tracedPinSet = useMemo(() => new Set(tracePins), [tracePins]);

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      if (presetId === 'custom') return;
      const loaded = clonePresetCircuit(presetId);
      setActivePresetId(presetId);
      setActiveWireStart(null);
      setCircuit(loaded.circuit);
      setTracePins(loaded.tracePins);
      recomputeNow(loaded.circuit, true, loaded.tracePins);
    },
    [recomputeNow],
  );

  const handleStepOnce = useCallback(() => {
    setRunning(false);
    const snap = stepClockFullCycle(circuitRef.current, runtimeRef.current, tracePinsRef.current);
    runtimeRef.current = snap.runtime;
    setSnapshot(snap);
  }, []);

  const handleResetState = useCallback(() => {
    recomputeNow(circuitRef.current, true);
    showToast('Sequential state and trace reset');
  }, [recomputeNow, showToast]);

  const handleToggleSwitch = useCallback(
    (instanceId: string, switchKey: string) => {
      setCircuit((prev) => {
        const next: CircuitState = {
          ...prev,
          modules: prev.modules.map((m) =>
            m.instanceId === instanceId
              ? {
                  ...m,
                  switches: {
                    ...m.switches,
                    [switchKey]: (m.switches[switchKey] ?? 0) === 1 ? 0 : 1,
                  },
                }
              : m,
          ),
        };
        recomputeNow(next);
        return next;
      });
    },
    [recomputeNow],
  );

  const handleSetButton = useCallback(
    (instanceId: string, buttonKey: string, pressed: boolean) => {
      setCircuit((prev) => {
        const next: CircuitState = {
          ...prev,
          modules: prev.modules.map((m) =>
            m.instanceId === instanceId
              ? {
                  ...m,
                  buttons: {
                    ...(m.buttons ?? {}),
                    [buttonKey]: pressed,
                  },
                }
              : m,
          ),
        };
        recomputeNow(next);
        return next;
      });
    },
    [recomputeNow],
  );

  const handleChangeClockHz = useCallback(
    (instanceId: string, hz: ClockFrequencyHz) => {
      setCircuit((prev) => {
        const next: CircuitState = {
          ...prev,
          modules: prev.modules.map((m) => (m.instanceId === instanceId ? { ...m, clockHz: hz } : m)),
        };
        recomputeNow(next);
        return next;
      });
    },
    [recomputeNow],
  );

  const handleToggleConflictMode = useCallback(() => {
    setCircuit((prev) => {
      const next: CircuitState = {
        ...prev,
        conflictMode: prev.conflictMode === 'override' ? 'conflict' : 'override',
      };
      recomputeNow(next);
      return next;
    });
  }, [recomputeNow]);

  const handlePinClick = useCallback(
    (e: React.MouseEvent, instanceId: string, pinId: string) => {
      const pk = pinKey(instanceId, pinId);
      if (e.altKey) {
        setTracePins((prev) => (prev.includes(pk) ? prev.filter((x) => x !== pk) : [...prev, pk]));
        setTraceOpen(true);
        return;
      }

      if (!activeWireStart) {
        setActiveWireStart({ instanceId, pinId });
        return;
      }

      if (activeWireStart.instanceId === instanceId && activeWireStart.pinId === pinId) {
        setActiveWireStart(null);
        return;
      }

      const newWire: Wire = {
        id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromModule: activeWireStart.instanceId,
        fromPin: activeWireStart.pinId,
        toModule: instanceId,
        toPin: pinId,
        color: activeWireColor,
      };

      setCircuit((prev) => {
        const duplicate = prev.wires.some(
          (w) =>
            (w.fromModule === newWire.fromModule &&
              w.fromPin === newWire.fromPin &&
              w.toModule === newWire.toModule &&
              w.toPin === newWire.toPin) ||
            (w.fromModule === newWire.toModule &&
              w.fromPin === newWire.toPin &&
              w.toModule === newWire.fromModule &&
              w.toPin === newWire.fromPin),
        );
        if (duplicate) return prev;
        const next: CircuitState = { ...prev, wires: [...prev.wires, newWire] };
        recomputeNow(next);
        return next;
      });

      setActivePresetId('custom');
      setActiveWireStart(null);
    },
    [activeWireStart, activeWireColor, recomputeNow],
  );

  const handleRemoveWire = useCallback(
    (wireId: string) => {
      setCircuit((prev) => {
        const next: CircuitState = { ...prev, wires: prev.wires.filter((w) => w.id !== wireId) };
        recomputeNow(next);
        return next;
      });
      setActivePresetId('custom');
    },
    [recomputeNow],
  );

  const handleClearWires = useCallback(() => {
    setCircuit((prev) => {
      const next: CircuitState = { ...prev, wires: [] };
      recomputeNow(next);
      return next;
    });
    setActiveWireStart(null);
    setActivePresetId('custom');
    showToast('All jumper wires unplugged');
  }, [recomputeNow, showToast]);

  const addModuleAtCell = useCallback(
    (moduleId: ModuleId, targetCol?: number, targetRow?: number) => {
      setCircuit((prev) => {
        const occupied = new Set(prev.modules.map((m) => `${m.col},${m.row}`));
        let col = targetCol;
        let row = targetRow;

        if (col === undefined || row === undefined || occupied.has(`${col},${row}`)) {
          let found = false;
          outer: for (let r = 0; r < BOARD_ROWS; r++) {
            for (let c = 0; c < BOARD_COLS; c++) {
              if (!occupied.has(`${c},${r}`)) {
                col = c;
                row = r;
                found = true;
                break outer;
              }
            }
          }
          if (!found) {
            showToast('All 18 board bays are occupied');
            return prev;
          }
        }

        let suffix = 1;
        let instanceId = `m-${moduleId.replace('*', '')}`;
        while (prev.modules.some((m) => m.instanceId === instanceId)) {
          suffix++;
          instanceId = `m-${moduleId.replace('*', '')}-${suffix}`;
        }

        const mod = createPlacedModule(instanceId, moduleId, col!, row!);
        const next: CircuitState = { ...prev, modules: [...prev.modules, mod] };
        recomputeNow(next);
        return next;
      });
      setActivePresetId('custom');
    },
    [recomputeNow, showToast],
  );

  const handleRemoveModule = useCallback(
    (instanceId: string) => {
      setCircuit((prev) => {
        const next: CircuitState = {
          ...prev,
          modules: prev.modules.filter((m) => m.instanceId !== instanceId),
          wires: prev.wires.filter((w) => w.fromModule !== instanceId && w.toModule !== instanceId),
        };
        recomputeNow(next);
        return next;
      });
      setTracePins((prev) => prev.filter((pk) => !pk.startsWith(`${instanceId}:`)));
      setActiveWireStart((curr) => (curr?.instanceId === instanceId ? null : curr));
      setActivePresetId('custom');
    },
    [recomputeNow],
  );

  const handleStartTileDrag = useCallback(
    (e: React.PointerEvent, instanceId: string) => {
      if (e.button !== 0) return;
      const svgPt = clientToSvg(e.clientX, e.clientY);
      const mod = circuitRef.current.modules.find((m) => m.instanceId === instanceId);
      if (!svgPt || !mod) return;
      const origin = cellOrigin(mod.col, mod.row);
      setDraggingTile({
        instanceId,
        offsetX: svgPt.x - origin.x,
        offsetY: svgPt.y - origin.y,
        currX: origin.x,
        currY: origin.y,
        targetCol: mod.col,
        targetRow: mod.row,
      });
    },
    [clientToSvg],
  );

  const handleSvgPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const pt = clientToSvg(e.clientX, e.clientY);
      if (!pt) return;
      if (activeWireStart) {
        setPointerPos(pt);
      }
      if (draggingTile) {
        const newX = pt.x - draggingTile.offsetX;
        const newY = pt.y - draggingTile.offsetY;
        const centerCell = coordsToCell(newX + TILE_SIZE / 2, newY + TILE_SIZE / 2);
        setDraggingTile((curr) =>
          curr
            ? {
                ...curr,
                currX: newX,
                currY: newY,
                targetCol: centerCell.col,
                targetRow: centerCell.row,
              }
            : null,
        );
      }
    },
    [activeWireStart, clientToSvg, draggingTile],
  );

  const handleSvgPointerUp = useCallback(() => {
    if (!draggingTile) return;
    const { instanceId, targetCol, targetRow } = draggingTile;
    setDraggingTile(null);

    setCircuit((prev) => {
      const moving = prev.modules.find((m) => m.instanceId === instanceId);
      if (!moving || (moving.col === targetCol && moving.row === targetRow)) return prev;

      const occupant = prev.modules.find(
        (m) => m.instanceId !== instanceId && m.col === targetCol && m.row === targetRow,
      );

      const nextModules = prev.modules.map((m) => {
        if (m.instanceId === instanceId) return { ...m, col: targetCol, row: targetRow };
        if (occupant && m.instanceId === occupant.instanceId) return { ...m, col: moving.col, row: moving.row };
        return m;
      });

      const next: CircuitState = { ...prev, modules: nextModules };
      recomputeNow(next);
      return next;
    });
    setActivePresetId('custom');
  }, [draggingTile, recomputeNow]);

  const handleDragStartFromCase = useCallback((e: React.DragEvent, moduleId: ModuleId) => {
    e.dataTransfer.setData('application/x-uaeu-module', moduleId);
    e.dataTransfer.effectAllowed = 'copy';
  }, []);

  const handleBoardDrop = useCallback(
    (e: React.DragEvent<SVGSVGElement>) => {
      e.preventDefault();
      const moduleId = e.dataTransfer.getData('application/x-uaeu-module') as ModuleId;
      if (!moduleId) return;
      const pt = clientToSvg(e.clientX, e.clientY);
      if (!pt) {
        addModuleAtCell(moduleId);
        return;
      }
      const { col, row } = coordsToCell(pt.x, pt.y);
      addModuleAtCell(moduleId, col, row);
    },
    [addModuleAtCell, clientToSvg],
  );

  const handleSaveJson = useCallback(() => {
    const json = serializeCircuit(circuitRef.current);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uaeu-dld-circuit-${activePresetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported circuit JSON');
  }, [activePresetId, showToast]);

  const handleLoadJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const loaded = deserializeCircuit(String(reader.result ?? ''));
          setCircuit(loaded);
          setActivePresetId('custom');
          setActiveWireStart(null);
          recomputeNow(loaded, true);
          showToast(`Imported ${file.name}`);
        } catch (err) {
          showToast(`Import failed: ${err instanceof Error ? err.message : 'invalid JSON'}`);
        }
      };
      reader.readAsText(file);
    },
    [recomputeNow, showToast],
  );

  const handleClearTrace = useCallback(() => {
    const clearedRuntime = { ...runtimeRef.current, traceHistory: [] };
    runtimeRef.current = clearedRuntime;
    setSnapshot((prev) => ({ ...prev, runtime: clearedRuntime }));
  }, []);

  const activePreset = LAB_PRESETS.find((p) => p.id === activePresetId);
  const powerModule = circuit.modules.find((m) => m.moduleId === '0');
  const activeHz = powerModule?.clockHz ?? 2;
  const conflictCount = snapshot.conflicts.length;

  const statusText = toastMsg
    ? toastMsg
    : activeWireStart
      ? `Connecting lead from ${activeWireStart.instanceId}:${activeWireStart.pinId} — click target jack or press Esc`
      : hoverInfo ?? 'Drag module header to snap · Click two jacks to wire · Click a wire to unplug · Alt+Click jack to trace';

  return (
    <div className="app-shell">
      <Toolbar
        activePresetId={activePresetId}
        running={running}
        conflictMode={circuit.conflictMode}
        caseOpen={caseOpen}
        traceOpen={traceOpen}
        wireCount={circuit.wires.length}
        onSelectPreset={handleSelectPreset}
        onToggleRun={() => setRunning((r) => !r)}
        onStepOnce={handleStepOnce}
        onResetState={handleResetState}
        onToggleConflictMode={handleToggleConflictMode}
        onSaveJson={handleSaveJson}
        onLoadJson={handleLoadJson}
        onClearWires={handleClearWires}
        onToggleCase={() => setCaseOpen((o) => !o)}
        onToggleTrace={() => setTraceOpen((o) => !o)}
      />

      <div className="workspace-main">
        <KitCaseDrawer
          open={caseOpen}
          placedModules={circuit.modules}
          onClose={() => setCaseOpen(false)}
          onAddModule={(id) => addModuleAtCell(id)}
          onDragStartFromCase={handleDragStartFromCase}
        />

        <main className="bench-stage">
          <div className="bench-center">
            {/* Quiet architectural board header + physical jumper lead rack */}
            <div className="board-strip">
              <div className="board-strip-title">
                <h1 className="board-strip-h1">
                  {activePreset ? activePreset.name.replace(/^\d+\.\s*/, '') : 'Custom magnetic workbench'}
                </h1>
                {activePreset && <span className="board-strip-sub">{activePreset.subtitle}</span>}
              </div>

              <div className="lead-rack" aria-label="Jumper lead controls">
                <span className="lead-rack-label">Lead</span>
                <div className="lead-swatches" role="radiogroup" aria-label="Jumper lead color">
                  {WIRE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={activeWireColor === c}
                      aria-label={`Use ${c} jumper lead`}
                      className={`lead-dot ${activeWireColor === c ? 'is-selected' : ''}`}
                      style={{ background: WIRE_HEX[c].main }}
                      onClick={() => setActiveWireColor(c)}
                    />
                  ))}
                </div>
                <span className="lead-divider" aria-hidden="true" />
                <button
                  type="button"
                  className={`lead-mini-btn ${dimWires ? 'is-active' : ''}`}
                  onClick={() => setDimWires((d) => !d)}
                  title="Dim jumper leads to inspect underlying switches (D)"
                >
                  {dimWires ? <EyeOff size={13} /> : <Eye size={13} />}
                  Dim leads
                </button>
              </div>
            </div>

            {/* Matte-black physical UAEU magnetic whiteboard */}
            <div className="magnetic-board-frame">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                width={SVG_WIDTH}
                height={SVG_HEIGHT}
                style={{
                  display: 'block',
                  width: '100%',
                  height: 'auto',
                  borderRadius: 8,
                  background: '#121316',
                }}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                onPointerLeave={handleSvgPointerUp}
                onClick={() => {
                  if (activeWireStart) setActiveWireStart(null);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                }}
                onDrop={handleBoardDrop}
              >
                <defs>
                  <linearGradient id="pcb-white-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fdfdfd" />
                    <stop offset="100%" stopColor="#f3f4f6" />
                  </linearGradient>

                  <linearGradient id="pcb-red-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#cf2222" />
                    <stop offset="100%" stopColor="#9e1919" />
                  </linearGradient>

                  <filter id="seam-glow" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="2.8" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  <filter id="led-glow-green" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur stdDeviation="2.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  <filter id="led-glow-red" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  <filter id="led-glow-amber" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur stdDeviation="2.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Subtle anodized magnetic snap bays with clean registration crosshairs */}
                {Array.from({ length: BOARD_ROWS }).map((_, r) =>
                  Array.from({ length: BOARD_COLS }).map((__, c) => {
                    const { x, y } = cellOrigin(c, r);
                    const isDropTarget =
                      draggingTile !== null && draggingTile.targetCol === c && draggingTile.targetRow === r;
                    const cx = x + TILE_SIZE / 2;
                    const cy = y + TILE_SIZE / 2;
                    return (
                      <g key={`bay-${c}-${r}`}>
                        <rect
                          x={x}
                          y={y}
                          width={TILE_SIZE}
                          height={TILE_SIZE}
                          rx={9}
                          fill={isDropTarget ? 'rgba(56, 189, 248, 0.12)' : '#17191d'}
                          stroke={isDropTarget ? '#38bdf8' : '#23262d'}
                          strokeWidth={isDropTarget ? 1.8 : 1}
                        />
                        {/* Minimal magnetic registration crosshair */}
                        <line x1={cx - 7} y1={cy} x2={cx + 7} y2={cy} stroke="#2a2d35" strokeWidth={1} pointerEvents="none" />
                        <line x1={cx} y1={cy - 7} x2={cx} y2={cy + 7} stroke="#2a2d35" strokeWidth={1} pointerEvents="none" />
                      </g>
                    );
                  }),
                )}

                {/* Placed PCB Modules */}
                {circuit.modules
                  .filter((m) => m.instanceId !== draggingTile?.instanceId)
                  .map((mod) => {
                    const pos = cellOrigin(mod.col, mod.row);
                    return (
                      <ModuleTile
                        key={mod.instanceId}
                        mod={mod}
                        x={pos.x}
                        y={pos.y}
                        snapshot={snapshot}
                        wiredPins={wiredPins}
                        conflictMode={circuit.conflictMode}
                        activeWireStart={activeWireStart}
                        tracedPins={tracedPinSet}
                        onStartDrag={handleStartTileDrag}
                        onPinClick={handlePinClick}
                        onToggleSwitch={handleToggleSwitch}
                        onSetButton={handleSetButton}
                        onChangeClockHz={handleChangeClockHz}
                        onManualStep={handleStepOnce}
                        onRemoveModule={handleRemoveModule}
                        onHoverPin={setHoverInfo}
                      />
                    );
                  })}

                {/* Active green magnetic edge-power seams (rendered cleanly across tile contact bridges) */}
                <g pointerEvents="none">
                  {snapshot.activeSeams.map((seam) => {
                    const orig = cellOrigin(seam.fromCol, seam.fromRow);
                    if (seam.edge === 'right') {
                      const sx = orig.x + TILE_SIZE - 2;
                      const sy = orig.y + 84;
                      return (
                        <g key={`${seam.fromModule}-r-${seam.toModule}`} filter="url(#seam-glow)">
                          <rect x={sx} y={sy} width={CELL_GAP + 4} height={32} rx={3} fill="#22c55e" />
                          <rect x={sx + 2.5} y={sy + 5} width={CELL_GAP - 1} height={22} rx={1.5} fill="#dcfce7" />
                        </g>
                      );
                    }
                    if (seam.edge === 'bottom') {
                      const sx = orig.x + 84;
                      const sy = orig.y + TILE_SIZE - 2;
                      return (
                        <g key={`${seam.fromModule}-b-${seam.toModule}`} filter="url(#seam-glow)">
                          <rect x={sx} y={sy} width={32} height={CELL_GAP + 4} rx={3} fill="#22c55e" />
                          <rect x={sx + 5} y={sy + 2.5} width={22} height={CELL_GAP - 1} rx={1.5} fill="#dcfce7" />
                        </g>
                      );
                    }
                    const sx = orig.x + 84;
                    const sy = orig.y - CELL_GAP - 2;
                    return (
                      <g key={`${seam.fromModule}-t-${seam.toModule}`} filter="url(#seam-glow)">
                        <rect x={sx} y={sy} width={32} height={CELL_GAP + 4} rx={3} fill="#22c55e" />
                        <rect x={sx + 5} y={sy + 2.5} width={22} height={CELL_GAP - 1} rx={1.5} fill="#dcfce7" />
                      </g>
                    );
                  })}
                </g>

                {/* Curved stackable jumper wires */}
                <WireLayer
                  modules={circuit.modules}
                  wires={circuit.wires}
                  snapshot={snapshot}
                  dimWires={dimWires}
                  boardPadding={BOARD_PADDING}
                  cellGap={CELL_GAP}
                  activeWireStart={activeWireStart}
                  pointerPos={pointerPos}
                  activeWireColor={activeWireColor}
                  onRemoveWire={handleRemoveWire}
                  onHoverWire={setHoverInfo}
                />

                {/* Dragged tile on top */}
                {draggingTile &&
                  (() => {
                    const mod = circuit.modules.find((m) => m.instanceId === draggingTile.instanceId);
                    if (!mod) return null;
                    return (
                      <ModuleTile
                        key={`drag-${mod.instanceId}`}
                        mod={mod}
                        x={draggingTile.currX}
                        y={draggingTile.currY}
                        snapshot={snapshot}
                        wiredPins={wiredPins}
                        conflictMode={circuit.conflictMode}
                        activeWireStart={activeWireStart}
                        tracedPins={tracedPinSet}
                        isDragging
                        onStartDrag={handleStartTileDrag}
                        onPinClick={handlePinClick}
                        onToggleSwitch={handleToggleSwitch}
                        onSetButton={handleSetButton}
                        onChangeClockHz={handleChangeClockHz}
                        onManualStep={handleStepOnce}
                        onRemoveModule={handleRemoveModule}
                        onHoverPin={setHoverInfo}
                      />
                    );
                  })()}
              </svg>
            </div>
          </div>
        </main>
      </div>

      {/* Collapsible Logic Trace Strip */}
      <TraceStrip
        open={traceOpen}
        tracePins={tracePins}
        snapshot={snapshot}
        onClose={() => setTraceOpen(false)}
        onRemoveTracePin={(pk) => setTracePins((prev) => prev.filter((x) => x !== pk))}
        onClearTrace={handleClearTrace}
      />

      {/* Fixed-height bottom status rail (zero layout shift) */}
      <footer className="status-rail" role="status" aria-live="polite">
        <div className="status-left">{statusText}</div>
        <div className="status-right tabular">
          <span>
            {circuit.conflictMode === 'override' ? 'Wire overrides SW' : 'SW conflict mode'}
          </span>
          <span>{formatClockRate(activeHz)}</span>
          <span>
            {snapshot.poweredModules.size}/{circuit.modules.length} powered
          </span>
          <span className="status-indicator">
            <span
              className={`status-dot ${
                snapshot.oscillating
                  ? 'status-dot--warn'
                  : conflictCount > 0
                    ? 'status-dot--danger'
                    : 'status-dot--ok'
              }`}
            />
            {snapshot.oscillating
              ? 'Oscillating (64)'
              : conflictCount > 0
                ? `${conflictCount} conflict${conflictCount > 1 ? 's' : ''}`
                : 'Ready'}
          </span>
        </div>
      </footer>
    </div>
  );
};

export default App;
