import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { WireLayer } from './components/WireLayer';

const BOARD_COLS = 6;
const BOARD_ROWS = 3;
const CELL_GAP = 6;
const BOARD_PADDING = 18;

const SVG_WIDTH = BOARD_PADDING * 2 + BOARD_COLS * TILE_SIZE + (BOARD_COLS - 1) * CELL_GAP;
const SVG_HEIGHT = BOARD_PADDING * 2 + BOARD_ROWS * TILE_SIZE + (BOARD_ROWS - 1) * CELL_GAP;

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

export const App: React.FC = () => {
  const initial = useMemo(() => clonePresetCircuit(LAB_PRESETS[0].id), []);

  const [activePresetId, setActivePresetId] = useState<string>(LAB_PRESETS[0].id);
  const [circuit, setCircuit] = useState<CircuitState>(initial.circuit);
  const [tracePins, setTracePins] = useState<string[]>(initial.tracePins);
  const [running, setRunning] = useState<boolean>(true);
  const [activeWireColor, setActiveWireColor] = useState<WireColor>('yellow');
  const [dimWires, setDimWires] = useState<boolean>(false);
  const [caseOpen, setCaseOpen] = useState<boolean>(true);
  const [traceOpen, setTraceOpen] = useState<boolean>(true);

  const [activeWireStart, setActiveWireStart] = useState<{ instanceId: string; pinId: string } | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Tile drag state on magnetic whiteboard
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

  // Re-evaluate immediately when circuit topology or switch states change
  const recomputeNow = useCallback((nextCircuit: CircuitState, resetRuntime = false, customTrace?: string[]) => {
    const baseRuntime = resetRuntime ? createInitialRuntime() : runtimeRef.current;
    const snap = evaluateCircuit(nextCircuit, baseRuntime, {
      recordTrace: true,
      tracePins: customTrace ?? tracePinsRef.current,
    });
    runtimeRef.current = snap.runtime;
    setSnapshot(snap);
  }, []);

  // 60 FPS high-frequency clock batching animation loop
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

  // Keyboard shortcuts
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

  // Helper to convert client pointer event into SVG board coordinates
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

  // Wired pins set & traced pins set for ModuleTile rendering
  const wiredPins = useMemo(() => {
    const s = new Set<string>();
    for (const w of circuit.wires) {
      s.add(pinKey(w.fromModule, w.fromPin));
      s.add(pinKey(w.toModule, w.toPin));
    }
    return s;
  }, [circuit.wires]);

  const tracedPinSet = useMemo(() => new Set(tracePins), [tracePins]);

  // Preset loader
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

  // Manual step 1x
  const handleStepOnce = useCallback(() => {
    setRunning(false);
    const snap = stepClockFullCycle(circuitRef.current, runtimeRef.current, tracePinsRef.current);
    runtimeRef.current = snap.runtime;
    setSnapshot(snap);
  }, []);

  // Reset sequential state
  const handleResetState = useCallback(() => {
    recomputeNow(circuitRef.current, true);
    showToast('Sequential state & signal trace reset');
  }, [recomputeNow, showToast]);

  // Toggle local switch (or Module 0 POWER / A9 switches)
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

  // Momentary pushbuttons on A9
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

  // Module 0 clock Hz selector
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

  // Toggle wire-overrides-switch vs bus-conflict mode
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

  // Jack click: start wire, finish wire, or Alt+Click to toggle trace probe
  const handlePinClick = useCallback(
    (e: React.MouseEvent, instanceId: string, pinId: string) => {
      const pk = pinKey(instanceId, pinId);
      if (e.altKey) {
        setTracePins((prev) => (prev.includes(pk) ? prev.filter((x) => x !== pk) : [...prev, pk]));
        return;
      }

      if (!activeWireStart) {
        setActiveWireStart({ instanceId, pinId });
        return;
      }

      // Clicking the same jack cancels wire creation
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

  // Remove a single wire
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

  // Clear all wires
  const handleClearWires = useCallback(() => {
    setCircuit((prev) => {
      const next: CircuitState = { ...prev, wires: [] };
      recomputeNow(next);
      return next;
    });
    setActiveWireStart(null);
    setActivePresetId('custom');
    showToast('All jumper wires cleared');
  }, [recomputeNow, showToast]);

  // Add module from kit case (either to specific cell or first available bay)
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
            showToast('Magnetic whiteboard is full (18 slots). Remove a tile first.');
            return prev;
          }
        }

        // Generate clean unique instance ID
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

  // Remove module from board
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

  // Start dragging an existing tile across the magnetic grid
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

  // SVG pointer move & up for both tile dragging and rubber-band wire preview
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
        // Smooth swap if dropped directly on another module
        if (occupant && m.instanceId === occupant.instanceId) return { ...m, col: moving.col, row: moving.row };
        return m;
      });

      const next: CircuitState = { ...prev, modules: nextModules };
      recomputeNow(next);
      return next;
    });
    setActivePresetId('custom');
  }, [draggingTile, recomputeNow]);

  // HTML5 drag-and-drop from the aluminum foam case onto any whiteboard bay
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

  // JSON Save / Load
  const handleSaveJson = useCallback(() => {
    const json = serializeCircuit(circuitRef.current);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uaeu-dld-circuit-${activePresetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Circuit saved as JSON');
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
          showToast(`Loaded ${file.name}`);
        } catch (err) {
          showToast(`Failed to load JSON: ${err instanceof Error ? err.message : 'invalid format'}`);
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

  return (
    <div className="app-shell">
      <Toolbar
        activePresetId={activePresetId}
        running={running}
        activeWireColor={activeWireColor}
        dimWires={dimWires}
        conflictMode={circuit.conflictMode}
        caseOpen={caseOpen}
        traceOpen={traceOpen}
        snapshot={snapshot}
        onSelectPreset={handleSelectPreset}
        onToggleRun={() => setRunning((r) => !r)}
        onStepOnce={handleStepOnce}
        onResetState={handleResetState}
        onChangeWireColor={setActiveWireColor}
        onToggleDimWires={() => setDimWires((d) => !d)}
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

        <main className="board-viewport">
          <div className="board-canvas-wrap">
            <div className="uaeu-board-frame">
              <div className="board-legend-bar">
                <span className="board-etch-title">
                  UAEU · MAGNETIC DIGITAL LOGIC WORKBENCH
                  {activePreset ? ` — ${activePreset.subtitle}` : ''}
                </span>
                <div className="board-hints">
                  <span>
                    <span className="hint-dot" style={{ background: '#22c55e' }} />
                    Active 5V Edge Seam
                  </span>
                  <span>
                    <span className="hint-dot" style={{ background: '#f59e0b' }} />
                    Bus Conflict (X)
                  </span>
                  <span>
                    <span className="hint-dot" style={{ background: '#38bdf8' }} />
                    High-Z (Z)
                  </span>
                  <span style={{ color: '#64748b' }}>Drag header to snap · Click jacks to wire · Click wire to unplug</span>
                </div>
              </div>

              <svg
                ref={svgRef}
                viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                width={SVG_WIDTH}
                height={SVG_HEIGHT}
                style={{
                  display: 'block',
                  maxWidth: '100%',
                  height: 'auto',
                  borderRadius: 10,
                  background: '#13161b',
                  border: '1px solid #262c38',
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
                  {/* Realistic white PCB silkscreen gradient */}
                  <linearGradient id="pcb-white-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#eef2f6" />
                  </linearGradient>

                  {/* Rich crimson Module 0 PCB gradient */}
                  <linearGradient id="pcb-red-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#dc2626" />
                    <stop offset="100%" stopColor="#991b1b" />
                  </linearGradient>

                  {/* Active green magnetic edge seam glow */}
                  <filter id="seam-glow" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="3.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  <filter id="led-glow-green" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  <filter id="led-glow-red" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="2.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  <filter id="led-glow-amber" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Matte-black magnetic snap grid bays */}
                {Array.from({ length: BOARD_ROWS }).map((_, r) =>
                  Array.from({ length: BOARD_COLS }).map((__, c) => {
                    const { x, y } = cellOrigin(c, r);
                    const isDropTarget =
                      draggingTile !== null && draggingTile.targetCol === c && draggingTile.targetRow === r;
                    return (
                      <g key={`bay-${c}-${r}`}>
                        <rect
                          x={x}
                          y={y}
                          width={TILE_SIZE}
                          height={TILE_SIZE}
                          rx={10}
                          fill={isDropTarget ? 'rgba(59, 130, 246, 0.14)' : '#171b22'}
                          stroke={isDropTarget ? '#38bdf8' : '#252b37'}
                          strokeWidth={isDropTarget ? 2 : 1}
                          strokeDasharray={isDropTarget ? '6 4' : '4 6'}
                        />
                        <text
                          x={x + TILE_SIZE / 2}
                          y={y + TILE_SIZE / 2 + 4}
                          textAnchor="middle"
                          fontSize={11}
                          fontWeight={700}
                          fill="#252c38"
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          pointerEvents="none"
                        >
                          {`BAY ${String.fromCharCode(65 + r)}${c + 1}`}
                        </text>
                      </g>
                    );
                  }),
                )}

                {/* Active Green Magnetic Edge-Power Seams */}
                <g pointerEvents="none">
                  {snapshot.activeSeams.map((seam) => {
                    const orig = cellOrigin(seam.fromCol, seam.fromRow);
                    if (seam.edge === 'right') {
                      const sx = orig.x + TILE_SIZE;
                      const sy = orig.y + 78;
                      return (
                        <g key={`${seam.fromModule}-r-${seam.toModule}`} filter="url(#seam-glow)">
                          <rect x={sx - 2} y={sy} width={CELL_GAP + 4} height={44} rx={3} fill="#22c55e" />
                          <rect x={sx} y={sy + 6} width={CELL_GAP} height={32} rx={2} fill="#bbf7d0" />
                        </g>
                      );
                    }
                    if (seam.edge === 'bottom') {
                      const sx = orig.x + 78;
                      const sy = orig.y + TILE_SIZE;
                      return (
                        <g key={`${seam.fromModule}-b-${seam.toModule}`} filter="url(#seam-glow)">
                          <rect x={sx} y={sy - 2} width={44} height={CELL_GAP + 4} rx={3} fill="#22c55e" />
                          <rect x={sx + 6} y={sy} width={32} height={CELL_GAP} rx={2} fill="#bbf7d0" />
                        </g>
                      );
                    }
                    // Module 0 top rail seam
                    const sx = orig.x + 78;
                    const sy = orig.y - CELL_GAP;
                    return (
                      <g key={`${seam.fromModule}-t-${seam.toModule}`} filter="url(#seam-glow)">
                        <rect x={sx} y={sy - 2} width={44} height={CELL_GAP + 4} rx={3} fill="#22c55e" />
                        <rect x={sx + 6} y={sy} width={32} height={CELL_GAP} rx={2} fill="#bbf7d0" />
                      </g>
                    );
                  })}
                </g>

                {/* Placed PCB Modules (non-dragged first, dragged tile rendered on top) */}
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

                {/* Curved Stackable Jumper Wires Overlay */}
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

                {/* Currently Dragged Tile on Top */}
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

          {/* Floating Inspector / Toast Tooltip */}
          {(toastMsg || hoverInfo || activeWireStart) && (
            <div className="wire-tooltip">
              {toastMsg
                ? toastMsg
                : activeWireStart
                  ? `Wiring from ${activeWireStart.instanceId}:${activeWireStart.pinId} — click target jack or press Esc`
                  : hoverInfo}
            </div>
          )}
        </main>
      </div>

      <TraceStrip
        open={traceOpen}
        tracePins={tracePins}
        snapshot={snapshot}
        onToggleOpen={() => setTraceOpen((o) => !o)}
        onRemoveTracePin={(pk) => setTracePins((prev) => prev.filter((x) => x !== pk))}
        onClearTrace={handleClearTrace}
      />
    </div>
  );
};

export default App;
