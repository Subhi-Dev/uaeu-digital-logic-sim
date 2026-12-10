import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Maximize2, Minus, Plus, X } from 'lucide-react';
import {
  advanceSimulationTime,
  createInitialRuntime,
  createPlacedModule,
  deserializeCircuit,
  evaluateCircuit,
  getModuleSpec,
  LAB_PRESETS,
  pinKey,
  serializeCircuit,
  stepClockFullCycle,
  TILE_H,
  TILE_W,
  type CircuitState,
  type ClockFrequencyHz,
  type ModuleId,
  type SimulationSnapshot,
  type Wire,
  type WireColor,
} from './engine';
import { tactileAudio } from './engine/sound';
import { KitCaseDrawer } from './components/KitCaseDrawer';
import { ModuleTile } from './components/ModuleTile';
import { Toolbar } from './components/Toolbar';
import { TraceStrip } from './components/TraceStrip';
import { WIRE_HEX, WireLayer } from './components/WireLayer';

const BOARD_COLS = 6;
const BOARD_ROWS = 2;
const CELL_GAP = 1;
const BOARD_PAD_X = 48;
const BOARD_PAD_TOP = 64;
const BOARD_PAD_BOTTOM = 34;

const SVG_WIDTH = BOARD_PAD_X * 2 + BOARD_COLS * TILE_W + (BOARD_COLS - 1) * CELL_GAP;
const SVG_HEIGHT = BOARD_PAD_TOP + BOARD_PAD_BOTTOM + BOARD_ROWS * TILE_H + (BOARD_ROWS - 1) * CELL_GAP;

const WIRE_COLORS: WireColor[] = ['yellow', 'green', 'blue', 'red'];
const MAX_HISTORY = 50;
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.2;

function cloneCircuit(c: CircuitState): CircuitState {
  return deserializeCircuit(serializeCircuit(c));
}

function clonePresetCircuit(presetId: string): { circuit: CircuitState; tracePins: string[] } {
  const preset = LAB_PRESETS.find((p) => p.id === presetId) ?? LAB_PRESETS[0];
  return {
    circuit: cloneCircuit(preset.circuit),
    tracePins: [...preset.defaultTracePins],
  };
}

function cellOrigin(col: number, row: number): { x: number; y: number } {
  return {
    x: BOARD_PAD_X + col * (TILE_W + CELL_GAP),
    y: BOARD_PAD_TOP + row * (TILE_H + CELL_GAP),
  };
}

function coordsToCell(x: number, y: number): { col: number; row: number } {
  const col = Math.floor((x - BOARD_PAD_X + CELL_GAP / 2) / (TILE_W + CELL_GAP));
  const row = Math.floor((y - BOARD_PAD_TOP + CELL_GAP / 2) / (TILE_H + CELL_GAP));
  return {
    col: Math.max(0, Math.min(BOARD_COLS - 1, col)),
    row: Math.max(0, Math.min(BOARD_ROWS - 1, row)),
  };
}

function formatClockRate(hz: number): string {
  if (hz === 0) return 'OFF';
  return hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`;
}

/** Finds an empty bay that immediately receives magnetic 5V power from an adjacent powered tile's OUT edge */
function findSmartEmptyBay(
  modules: CircuitState['modules'],
  poweredModules: Set<string>,
): { col: number; row: number } | null {
  const occupied = new Set(modules.map((m) => `${m.col},${m.row}`));

  // Pass 1: Prefer bays directly fed by an already-powered module's OUT edge
  for (const mod of modules) {
    if (!poweredModules.has(mod.instanceId)) continue;
    const spec = getModuleSpec(mod.moduleId);
    const candidates: Array<{ c: number; r: number }> = [];
    if (spec.powerOutEdges.includes('right')) candidates.push({ c: mod.col + 1, r: mod.row });
    if (spec.powerOutEdges.includes('bottom')) candidates.push({ c: mod.col, r: mod.row + 1 });
    if (spec.powerOutEdges.includes('top')) candidates.push({ c: mod.col, r: mod.row - 1 });
    for (const cand of candidates) {
      if (
        cand.c >= 0 &&
        cand.c < BOARD_COLS &&
        cand.r >= 0 &&
        cand.r < BOARD_ROWS &&
        !occupied.has(`${cand.c},${cand.r}`)
      ) {
        return { col: cand.c, row: cand.r };
      }
    }
  }

  // Pass 2: Fallback to first free slot in row-major order
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      if (!occupied.has(`${c},${r}`)) return { col: c, row: r };
    }
  }
  return null;
}

export const App: React.FC = () => {
  const initial = useMemo(() => clonePresetCircuit(LAB_PRESETS[0].id), []);

  const [activePresetId, setActivePresetId] = useState<string>(LAB_PRESETS[0].id);
  const [circuit, setCircuit] = useState<CircuitState>(initial.circuit);
  const [historyPast, setHistoryPast] = useState<CircuitState[]>([]);
  const [historyFuture, setHistoryFuture] = useState<CircuitState[]>([]);
  const [tracePins, setTracePins] = useState<string[]>(initial.tracePins);
  const [running, setRunning] = useState<boolean>(true);
  const [activeWireColor, setActiveWireColor] = useState<WireColor>('yellow');
  const [dimWires, setDimWires] = useState<boolean>(false);
  const [caseOpen, setCaseOpen] = useState<boolean>(true);
  const [traceOpen, setTraceOpen] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);

  // Smooth interactive camera zoom & pan
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panning, setPanning] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [activeWireStart, setActiveWireStart] = useState<{ instanceId: string; pinId: string } | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const [hoveredPinKey, setHoveredPinKey] = useState<string | null>(null);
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
  const stageRef = useRef<HTMLElement>(null);
  const circuitRef = useRef(circuit);
  circuitRef.current = circuit;
  const tracePinsRef = useRef(tracePins);
  tracePinsRef.current = tracePins;
  const runtimeRef = useRef(snapshot.runtime);
  runtimeRef.current = snapshot.runtime;

  useEffect(() => {
    tactileAudio.enabled = soundEnabled;
  }, [soundEnabled]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2600);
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

  /** Commits a circuit change with full Undo/Redo history tracking */
  const commitCircuit = useCallback(
    (updater: (prev: CircuitState) => CircuitState | null, opts?: { resetRuntime?: boolean; customTrace?: string[] }) => {
      setCircuit((prev) => {
        const next = updater(prev);
        if (!next || next === prev) return prev;
        setHistoryPast((past) => [...past.slice(-(MAX_HISTORY - 1)), cloneCircuit(prev)]);
        setHistoryFuture([]);
        recomputeNow(next, opts?.resetRuntime ?? false, opts?.customTrace);
        return next;
      });
    },
    [recomputeNow],
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((fut) => [cloneCircuit(circuitRef.current), ...fut.slice(0, MAX_HISTORY - 1)]);
      setCircuit(previous);
      setActiveWireStart(null);
      recomputeNow(previous);
      tactileAudio.playButton(false);
      showToast('Undid last change');
      return past.slice(0, -1);
    });
  }, [recomputeNow, showToast]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setHistoryPast((past) => [...past.slice(-(MAX_HISTORY - 1)), cloneCircuit(circuitRef.current)]);
      setCircuit(next);
      setActiveWireStart(null);
      recomputeNow(next);
      tactileAudio.playButton(true);
      showToast('Redid change');
      return fut.slice(1);
    });
  }, [recomputeNow, showToast]);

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

  const handleFitView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleZoomBy = useCallback((delta: number) => {
    setZoom((z) => {
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round((z + delta) * 100) / 100));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (e.key === 'Escape') {
        setActiveWireStart(null);
        setShortcutsOpen(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setRunning((r) => !r);
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setRunning(false);
        const snap = stepClockFullCycle(circuitRef.current, runtimeRef.current, tracePinsRef.current);
        runtimeRef.current = snap.runtime;
        setSnapshot(snap);
        tactileAudio.playButton(true);
      } else if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey) {
        setDimWires((d) => !d);
      } else if (e.key === '?') {
        setShortcutsOpen((o) => !o);
      } else if (e.key === '1') {
        setActiveWireColor('yellow');
      } else if (e.key === '2') {
        setActiveWireColor('green');
      } else if (e.key === '3') {
        setActiveWireColor('blue');
      } else if (e.key === '4') {
        setActiveWireColor('red');
      } else if (e.key === '=' || e.key === '+') {
        handleZoomBy(0.2);
      } else if (e.key === '-') {
        handleZoomBy(-0.2);
      } else if (e.key === '0') {
        handleFitView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFitView, handleRedo, handleUndo, handleZoomBy]);

  // Ctrl/Cmd + Wheel smooth zoom on the workbench stage
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.14 : -0.14;
      handleZoomBy(delta);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [handleZoomBy]);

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

  // Connected electrical net lookup for live hover highlighting across multi-hop stacked wires
  const highlightedNetPins = useMemo(() => {
    const out = new Set<string>();
    const seed = activeWireStart ? pinKey(activeWireStart.instanceId, activeWireStart.pinId) : hoveredPinKey;
    if (!seed) return out;
    const adj = new Map<string, string[]>();
    for (const w of circuit.wires) {
      const a = pinKey(w.fromModule, w.fromPin);
      const b = pinKey(w.toModule, w.toPin);
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a)!.push(b);
      adj.get(b)!.push(a);
    }
    if (!adj.has(seed)) return out;
    const queue = [seed];
    out.add(seed);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nxt of adj.get(cur) ?? []) {
        if (!out.has(nxt)) {
          out.add(nxt);
          queue.push(nxt);
        }
      }
    }
    return out;
  }, [activeWireStart, circuit.wires, hoveredPinKey]);

  const tracedPinSet = useMemo(() => new Set(tracePins), [tracePins]);

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      if (presetId === 'custom') return;
      const loaded = clonePresetCircuit(presetId);
      setActivePresetId(presetId);
      setActiveWireStart(null);
      setTracePins(loaded.tracePins);
      commitCircuit(() => loaded.circuit, { resetRuntime: true, customTrace: loaded.tracePins });
      handleFitView();
    },
    [commitCircuit, handleFitView],
  );

  const handleStepOnce = useCallback(() => {
    setRunning(false);
    const snap = stepClockFullCycle(circuitRef.current, runtimeRef.current, tracePinsRef.current);
    runtimeRef.current = snap.runtime;
    setSnapshot(snap);
    tactileAudio.playButton(true);
  }, []);

  const handleResetState = useCallback(() => {
    recomputeNow(circuitRef.current, true);
    tactileAudio.playButton(false);
    showToast('Sequential state and trace reset');
  }, [recomputeNow, showToast]);

  const handleToggleSwitch = useCallback(
    (instanceId: string, switchKey: string) => {
      commitCircuit((prev) => {
        let nextVal: 0 | 1 = 1;
        const next: CircuitState = {
          ...prev,
          modules: prev.modules.map((m) => {
            if (m.instanceId !== instanceId) return m;
            nextVal = (m.switches[switchKey] ?? 0) === 1 ? 0 : 1;
            return {
              ...m,
              switches: {
                ...m.switches,
                [switchKey]: nextVal,
              },
            };
          }),
        };
        tactileAudio.playSwitch(nextVal === 1);
        return next;
      });
    },
    [commitCircuit],
  );

  const handleSetButton = useCallback(
    (instanceId: string, buttonKey: string, pressed: boolean) => {
      tactileAudio.playButton(pressed);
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
      tactileAudio.playDial();
      commitCircuit((prev) => ({
        ...prev,
        modules: prev.modules.map((m) => (m.instanceId === instanceId ? { ...m, clockHz: hz } : m)),
      }));
    },
    [commitCircuit],
  );

  const handleToggleConflictMode = useCallback(() => {
    tactileAudio.playSwitch(circuitRef.current.conflictMode === 'override');
    commitCircuit((prev) => ({
      ...prev,
      conflictMode: prev.conflictMode === 'override' ? 'conflict' : 'override',
    }));
  }, [commitCircuit]);

  const handleHoverInfo = useCallback((info: string | null, pk?: string | null) => {
    setHoverInfo(info);
    setHoveredPinKey(pk ?? null);
  }, []);

  const handlePinClick = useCallback(
    (e: React.MouseEvent, instanceId: string, pinId: string) => {
      const pk = pinKey(instanceId, pinId);
      if (e.altKey) {
        setTracePins((prev) => (prev.includes(pk) ? prev.filter((x) => x !== pk) : [...prev, pk]));
        setTraceOpen(true);
        tactileAudio.playButton(true);
        return;
      }

      if (!activeWireStart) {
        setActiveWireStart({ instanceId, pinId });
        tactileAudio.playPlug(true);
        return;
      }

      if (activeWireStart.instanceId === instanceId && activeWireStart.pinId === pinId) {
        setActiveWireStart(null);
        tactileAudio.playPlug(false);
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

      commitCircuit((prev) => {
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
        if (duplicate) return null;
        return { ...prev, wires: [...prev.wires, newWire] };
      });

      tactileAudio.playPlug(true);
      setActivePresetId('custom');
      setActiveWireStart(null);
    },
    [activeWireStart, activeWireColor, commitCircuit],
  );

  const handleRemoveWire = useCallback(
    (wireId: string) => {
      commitCircuit((prev) => ({ ...prev, wires: prev.wires.filter((w) => w.id !== wireId) }));
      tactileAudio.playPlug(false);
      setHoveredPinKey(null);
      setHoverInfo(null);
      setActivePresetId('custom');
    },
    [commitCircuit],
  );

  const handleClearWires = useCallback(() => {
    commitCircuit((prev) => ({ ...prev, wires: [] }));
    tactileAudio.playPlug(false);
    setActiveWireStart(null);
    setActivePresetId('custom');
    showToast('All jumper wires unplugged');
  }, [commitCircuit, showToast]);

  const addModuleAtCell = useCallback(
    (moduleId: ModuleId, targetCol?: number, targetRow?: number) => {
      commitCircuit((prev) => {
        const occupied = new Set(prev.modules.map((m) => `${m.col},${m.row}`));
        let col = targetCol;
        let row = targetRow;

        if (col === undefined || row === undefined || occupied.has(`${col},${row}`)) {
          const smart = findSmartEmptyBay(prev.modules, snapshot.poweredModules);
          if (!smart) {
            showToast('All 12 board slots are occupied');
            return null;
          }
          col = smart.col;
          row = smart.row;
        }

        let suffix = 1;
        let instanceId = `m-${moduleId.replace('*', '')}`;
        while (prev.modules.some((m) => m.instanceId === instanceId)) {
          suffix++;
          instanceId = `m-${moduleId.replace('*', '')}-${suffix}`;
        }

        const mod = createPlacedModule(instanceId, moduleId, col, row);
        tactileAudio.playMagnetSnap();
        return { ...prev, modules: [...prev.modules, mod] };
      });
      setActivePresetId('custom');
    },
    [commitCircuit, showToast, snapshot.poweredModules],
  );

  const handleRemoveModule = useCallback(
    (instanceId: string) => {
      commitCircuit((prev) => ({
        ...prev,
        modules: prev.modules.filter((m) => m.instanceId !== instanceId),
        wires: prev.wires.filter((w) => w.fromModule !== instanceId && w.toModule !== instanceId),
      }));
      tactileAudio.playPlug(false);
      setTracePins((prev) => prev.filter((pk) => !pk.startsWith(`${instanceId}:`)));
      setActiveWireStart((curr) => (curr?.instanceId === instanceId ? null : curr));
      setActivePresetId('custom');
    },
    [commitCircuit],
  );

  const handleStartTileDrag = useCallback(
    (e: React.PointerEvent, instanceId: string) => {
      if (e.button !== 0) return;
      e.stopPropagation();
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

  // Panning by dragging empty board surface when zoomed in (or middle mouse)
  const handleBoardPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button === 1 || (e.button === 0 && zoom > 1)) {
        setPanning({
          startX: e.clientX,
          startY: e.clientY,
          origX: pan.x,
          origY: pan.y,
        });
      }
    },
    [pan.x, pan.y, zoom],
  );

  const handleSvgPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (panning) {
        setPan({
          x: panning.origX + (e.clientX - panning.startX),
          y: panning.origY + (e.clientY - panning.startY),
        });
        return;
      }
      const pt = clientToSvg(e.clientX, e.clientY);
      if (!pt) return;
      if (activeWireStart) {
        setPointerPos(pt);
      }
      if (draggingTile) {
        const newX = pt.x - draggingTile.offsetX;
        const newY = pt.y - draggingTile.offsetY;
        const centerCell = coordsToCell(newX + TILE_W / 2, newY + TILE_H / 2);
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
    [activeWireStart, clientToSvg, draggingTile, panning],
  );

  const handleSvgPointerUp = useCallback(() => {
    if (panning) {
      setPanning(null);
      return;
    }
    if (!draggingTile) return;
    const { instanceId, targetCol, targetRow } = draggingTile;
    setDraggingTile(null);

    commitCircuit((prev) => {
      const moving = prev.modules.find((m) => m.instanceId === instanceId);
      if (!moving || (moving.col === targetCol && moving.row === targetRow)) return null;

      const occupant = prev.modules.find(
        (m) => m.instanceId !== instanceId && m.col === targetCol && m.row === targetRow,
      );

      const nextModules = prev.modules.map((m) => {
        if (m.instanceId === instanceId) return { ...m, col: targetCol, row: targetRow };
        if (occupant && m.instanceId === occupant.instanceId) return { ...m, col: moving.col, row: moving.row };
        return m;
      });
      tactileAudio.playMagnetSnap();
      return { ...prev, modules: nextModules };
    });
    setActivePresetId('custom');
  }, [commitCircuit, draggingTile, panning]);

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
          setActivePresetId('custom');
          setActiveWireStart(null);
          commitCircuit(() => loaded, { resetRuntime: true });
          showToast(`Imported ${file.name}`);
        } catch (err) {
          showToast(`Import failed: ${err instanceof Error ? err.message : 'invalid JSON'}`);
        }
      };
      reader.readAsText(file);
    },
    [commitCircuit, showToast],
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
      ? `Connecting lead from ${activeWireStart.instanceId}:${activeWireStart.pinId} — click target socket or press Esc`
      : hoverInfo ??
        'Drag a module center bar to snap · Click two sockets to wire · Click a lead to unplug · Alt+Click socket to trace';

  return (
    <div className="app-shell">
      <Toolbar
        activePresetId={activePresetId}
        running={running}
        conflictMode={circuit.conflictMode}
        caseOpen={caseOpen}
        traceOpen={traceOpen}
        soundEnabled={soundEnabled}
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        wireCount={circuit.wires.length}
        onSelectPreset={handleSelectPreset}
        onToggleRun={() => setRunning((r) => !r)}
        onStepOnce={handleStepOnce}
        onResetState={handleResetState}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleConflictMode={handleToggleConflictMode}
        onToggleSound={() => setSoundEnabled((s) => !s)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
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

        <main className="bench-stage" ref={stageRef}>
          <div className="bench-center">
            {/* Quiet board header strip + physical jumper lead rack */}
            <div className="board-strip" style={{ maxWidth: SVG_WIDTH + 44 }}>
              <div className="board-strip-title">
                <h1 className="board-strip-h1">
                  {activePreset ? activePreset.name.replace(/^\d+\.\s*/, '') : 'Custom magnetic workbench'}
                </h1>
                {activePreset && <span className="board-strip-sub">{activePreset.subtitle}</span>}
              </div>

              <div className="lead-rack" aria-label="Jumper lead controls">
                <span className="lead-rack-label">Lead</span>
                <div className="lead-swatches" role="radiogroup" aria-label="Jumper lead color">
                  {WIRE_COLORS.map((c, idx) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={activeWireColor === c}
                      aria-label={`Use ${c} jumper lead (${idx + 1})`}
                      title={`${c[0].toUpperCase() + c.slice(1)} lead (${idx + 1})`}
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
                  title="Dim jumper leads to inspect PCB switches (D)"
                >
                  {dimWires ? <EyeOff size={13} /> : <Eye size={13} />}
                  Dim leads
                </button>
              </div>
            </div>

            {/* Interactive Zoom & Pan container wrapping the physical UAEU board */}
            <div
              style={{
                width: '100%',
                maxWidth: SVG_WIDTH + 44,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
                transition: panning ? 'none' : 'transform 160ms var(--ease-out)',
              }}
            >
              {/* Authentic physical UAEU White Magnetic Board with thick matte-black rounded frame bezel */}
              <div
                className="magnetic-board-frame"
                style={{
                  maxWidth: SVG_WIDTH + 44,
                  padding: 22,
                  borderRadius: 28,
                  background: 'linear-gradient(160deg, #25282f 0%, #17191d 55%, #111216 100%)',
                  border: '1px solid #0b0c0e',
                  boxShadow:
                    '0 24px 54px -16px rgba(22, 22, 20, 0.34), 0 6px 16px rgba(22, 22, 20, 0.16), inset 0 1px 0 rgba(255,255,255,0.08)',
                }}
              >
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                  width={SVG_WIDTH}
                  height={SVG_HEIGHT}
                  style={{
                    display: 'block',
                    width: '100%',
                    height: 'auto',
                    borderRadius: 16,
                    background: '#f7f8fa',
                    cursor: panning ? 'grabbing' : zoom > 1 ? 'grab' : 'default',
                    boxShadow: 'inset 0 2px 10px rgba(15,18,24,0.12)',
                  }}
                  onPointerDown={handleBoardPointerDown}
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
                    {/* Subtle overhead studio softbox gradient across the white acrylic magnetic board */}
                    <linearGradient id="board-acrylic-grad" x1="0" y1="0" x2="0.85" y2="1">
                      <stop offset="0%" stopColor="#fbfcfd" />
                      <stop offset="55%" stopColor="#f5f6f8" />
                      <stop offset="100%" stopColor="#eceff3" />
                    </linearGradient>

                    <linearGradient id="pcb-white-grad" x1="0" y1="0" x2="0.15" y2="1">
                      <stop offset="0%" stopColor="#eff1f4" />
                      <stop offset="50%" stopColor="#e9ecf0" />
                      <stop offset="100%" stopColor="#e2e5ea" />
                    </linearGradient>

                    <linearGradient id="shell-black-grad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#2a2d33" />
                      <stop offset="55%" stopColor="#1b1d21" />
                      <stop offset="100%" stopColor="#121316" />
                    </linearGradient>

                    <linearGradient id="shell-red-grad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#e24331" />
                      <stop offset="55%" stopColor="#cf3222" />
                      <stop offset="100%" stopColor="#ae2317" />
                    </linearGradient>

                    <radialGradient id="gold-socket-grad" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#fae284" />
                      <stop offset="50%" stopColor="#dcb139" />
                      <stop offset="100%" stopColor="#9f7715" />
                    </radialGradient>

                    <linearGradient id="steel-switch-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#d4d9e0" />
                      <stop offset="50%" stopColor="#aeb5bf" />
                      <stop offset="100%" stopColor="#8d95a0" />
                    </linearGradient>

                    <linearGradient id="board-ribbon-1" x1="0" y1="0.8" x2="1" y2="0.2">
                      <stop offset="0%" stopColor="#fde047" stopOpacity="0.18" />
                      <stop offset="35%" stopColor="#f472b6" stopOpacity="0.16" />
                      <stop offset="70%" stopColor="#818cf8" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.16" />
                    </linearGradient>

                    <linearGradient id="board-ribbon-2" x1="0" y1="0.2" x2="1" y2="0.8">
                      <stop offset="0%" stopColor="#34d399" stopOpacity="0.14" />
                      <stop offset="45%" stopColor="#60a5fa" stopOpacity="0.14" />
                      <stop offset="80%" stopColor="#c084fc" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#fb923c" stopOpacity="0.15" />
                    </linearGradient>

                    <filter id="wire-shadow-blur" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="2.2" />
                    </filter>

                    <filter id="seam-glow" x="-60%" y="-60%" width="220%" height="220%">
                      <feGaussianBlur stdDeviation="2.2" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>

                    <filter id="led-glow-green" x="-80%" y="-80%" width="260%" height="260%">
                      <feGaussianBlur stdDeviation="2.4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>

                    <filter id="led-glow-red" x="-80%" y="-80%" width="260%" height="260%">
                      <feGaussianBlur stdDeviation="2.4" result="blur" />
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

                  {/* White acrylic magnetic presentation board graphics */}
                  <g pointerEvents="none">
                    <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} rx={16} fill="url(#board-acrylic-grad)" />

                    {/* Delicate layered translucent rainbow ribbon loop */}
                    <path
                      d="M 360,660 C 560,590 790,480 950,380 C 1030,330 1125,380 1085,465 C 1040,560 885,540 935,445 C 975,370 1100,470 1170,560"
                      fill="none"
                      stroke="url(#board-ribbon-1)"
                      strokeWidth={44}
                      strokeLinecap="round"
                    />
                    <path
                      d="M 380,680 C 590,615 805,500 960,400 C 1025,355 1105,400 1070,475 C 1025,570 895,550 950,455"
                      fill="none"
                      stroke="url(#board-ribbon-2)"
                      strokeWidth={22}
                      strokeLinecap="round"
                    />
                    <path
                      d="M 450,695 C 670,635 840,535 1165,425"
                      fill="none"
                      stroke="#38bdf8"
                      strokeOpacity="0.1"
                      strokeWidth={8}
                    />

                    {/* Delicate line-art logic gate watermarks */}
                    <g transform="translate(975, 558)" opacity={0.18} stroke="#64748b" strokeWidth={2} fill="none">
                      <path d="M 0,0 L 34,0 A 26,26 0 0,1 34,52 L 0,52 Z" />
                      <line x1={-34} y1={14} x2={0} y2={14} />
                      <line x1={-34} y1={38} x2={0} y2={38} />
                      <line x1={60} y1={26} x2={112} y2={26} />
                      <circle cx={-34} cy={14} r={2.8} fill="#f5f6f8" />
                      <circle cx={-34} cy={38} r={2.8} fill="#f5f6f8" />
                      <circle cx={112} cy={26} r={2.8} fill="#f5f6f8" />
                    </g>
                    <g transform="translate(995, 290)" opacity={0.12} stroke="#64748b" strokeWidth={1.8} fill="none">
                      <path d="M 0,0 Q 14,22 0,44 L 22,44 Q 44,44 54,22 Q 44,0 22,0 Z" />
                      <line x1={-24} y1={12} x2={5} y2={12} />
                      <line x1={-24} y1={32} x2={5} y2={32} />
                      <line x1={54} y1={22} x2={88} y2={22} />
                    </g>

                    {/* "Design Lab" watermark */}
                    <text
                      x={590}
                      y={404}
                      fontSize={38}
                      fontWeight={600}
                      fontFamily="'IBM Plex Sans', sans-serif"
                      fill="#8b94a3"
                      opacity={0.55}
                      letterSpacing={-0.6}
                    >
                      Design Lab
                    </text>

                    {/* Official UAEU Top-Right Board Header + Golden-Olive Crest Seal */}
                    <g transform="translate(596, 12)">
                      <rect x={0} y={0} width={86} height={38} fill="#d12229" />
                      <text
                        x={43}
                        y={27}
                        textAnchor="middle"
                        fontSize={20}
                        fontWeight={800}
                        fontFamily="'IBM Plex Sans', sans-serif"
                        fill="#ffffff"
                        letterSpacing={0.5}
                      >
                        UAEU
                      </text>
                      <rect x={86} y={0} width={220} height={38} fill="#dfe2e7" />
                      <text x={96} y={17} fontSize={10.5} fontWeight={600} fill="#2d333d">
                        جامعة الإمارات العربية المتحدة
                      </text>
                      <text x={96} y={31} fontSize={9.5} fontWeight={500} fill="#475569">
                        United Arab Emirates University
                      </text>
                      <g transform="translate(284, 19)">
                        <circle cx={0} cy={0} r={12.5} fill="#b59449" opacity={0.22} stroke="#8f7332" strokeWidth={1.1} />
                        <circle cx={0} cy={0} r={8.5} fill="none" stroke="#8f7332" strokeWidth={0.8} strokeDasharray="2 1.5" />
                        <path
                          d="M 0,-6 L 2.2,-1 L 6,0 L 2.2,2.5 L 3.2,6.5 L 0,4 L -3.2,6.5 L -2.2,2.5 L -6,0 L -2.2,-1 Z"
                          fill="#8f7332"
                          opacity={0.85}
                        />
                      </g>
                    </g>

                    {/* Curved black corner bolt ears */}
                    <g fill="#191b1f">
                      <path d="M 0,0 L 42,0 A 42,42 0 0,1 0,42 Z" />
                      <path d={`M ${SVG_WIDTH},0 L ${SVG_WIDTH - 42},0 A 42,42 0 0,0 ${SVG_WIDTH},42 Z`} />
                      <path d={`M 0,${SVG_HEIGHT} L 42,${SVG_HEIGHT} A 42,42 0 0,0 0,${SVG_HEIGHT - 42} Z`} />
                      <path
                        d={`M ${SVG_WIDTH},${SVG_HEIGHT} L ${SVG_WIDTH - 42},${SVG_HEIGHT} A 42,42 0 0,1 ${SVG_WIDTH},${SVG_HEIGHT - 42} Z`}
                      />
                    </g>
                    {[
                      [15, 15],
                      [SVG_WIDTH - 15, 15],
                      [15, SVG_HEIGHT - 15],
                      [SVG_WIDTH - 15, SVG_HEIGHT - 15],
                    ].map(([bx, by], i) => (
                      <g key={i}>
                        <circle cx={bx} cy={by} r={6.2} fill="#25282f" stroke="#0c0d10" strokeWidth={1.2} />
                        <circle cx={bx} cy={by} r={2.6} fill="#111216" />
                      </g>
                    ))}
                  </g>

                  {/* Magnetic snap bays (shown cleanly only while dragging a module) */}
                  {draggingTile !== null &&
                    Array.from({ length: BOARD_ROWS }).map((_, r) =>
                      Array.from({ length: BOARD_COLS }).map((__, c) => {
                        const { x, y } = cellOrigin(c, r);
                        const isDropTarget = draggingTile.targetCol === c && draggingTile.targetRow === r;
                        return (
                          <rect
                            key={`bay-${c}-${r}`}
                            x={x + 2}
                            y={y + 2}
                            width={TILE_W - 4}
                            height={TILE_H - 4}
                            rx={10}
                            fill={isDropTarget ? 'rgba(37, 99, 235, 0.08)' : 'rgba(15, 23, 42, 0.02)'}
                            stroke={isDropTarget ? '#2563eb' : 'rgba(15, 23, 42, 0.14)'}
                            strokeWidth={isDropTarget ? 2 : 1}
                            strokeDasharray="6 4"
                          />
                        );
                      }),
                    )}

                  {/* Placed Physical UAEU PCB Modules */}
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
                          highlightedNetPins={highlightedNetPins}
                          onStartDrag={handleStartTileDrag}
                          onPinClick={handlePinClick}
                          onToggleSwitch={handleToggleSwitch}
                          onSetButton={handleSetButton}
                          onChangeClockHz={handleChangeClockHz}
                          onManualStep={handleStepOnce}
                          onRemoveModule={handleRemoveModule}
                          onHoverPin={handleHoverInfo}
                        />
                      );
                    })}

                  {/* Subtle emerald magnetic contact micro-indicators */}
                  <g pointerEvents="none">
                    {snapshot.activeSeams.map((seam) => {
                      const orig = cellOrigin(seam.fromCol, seam.fromRow);
                      if (seam.edge === 'right') {
                        const sx = orig.x + TILE_W - 1;
                        const sy = orig.y + 143;
                        return (
                          <g key={`${seam.fromModule}-r-${seam.toModule}`} filter="url(#seam-glow)">
                            <rect x={sx} y={sy} width={CELL_GAP + 2} height={14} rx={1.5} fill="#22c55e" opacity={0.9} />
                          </g>
                        );
                      }
                      if (seam.edge === 'bottom') {
                        const sx = orig.x + 81;
                        const sy = orig.y + TILE_H - 1;
                        return (
                          <g key={`${seam.fromModule}-b-${seam.toModule}`} filter="url(#seam-glow)">
                            <rect x={sx} y={sy} width={18} height={CELL_GAP + 2} rx={1.5} fill="#22c55e" opacity={0.9} />
                          </g>
                        );
                      }
                      const sx = orig.x + 81;
                      const sy = orig.y - CELL_GAP - 1;
                      return (
                        <g key={`${seam.fromModule}-t-${seam.toModule}`} filter="url(#seam-glow)">
                          <rect x={sx} y={sy} width={18} height={CELL_GAP + 2} rx={1.5} fill="#22c55e" opacity={0.9} />
                        </g>
                      );
                    })}
                  </g>

                  {/* Curved stackable jumper leads with net highlighting */}
                  <WireLayer
                    modules={circuit.modules}
                    wires={circuit.wires}
                    snapshot={snapshot}
                    dimWires={dimWires}
                    boardPadX={BOARD_PAD_X}
                    boardPadTop={BOARD_PAD_TOP}
                    cellGap={CELL_GAP}
                    activeWireStart={activeWireStart}
                    pointerPos={pointerPos}
                    activeWireColor={activeWireColor}
                    highlightedNetPins={highlightedNetPins}
                    onRemoveWire={handleRemoveWire}
                    onHoverWire={handleHoverInfo}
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
                          highlightedNetPins={highlightedNetPins}
                          isDragging
                          onStartDrag={handleStartTileDrag}
                          onPinClick={handlePinClick}
                          onToggleSwitch={handleToggleSwitch}
                          onSetButton={handleSetButton}
                          onChangeClockHz={handleChangeClockHz}
                          onManualStep={handleStepOnce}
                          onRemoveModule={handleRemoveModule}
                          onHoverPin={handleHoverInfo}
                        />
                      );
                    })()}
                </svg>
              </div>
            </div>
          </div>

          {/* Floating Camera Zoom Dock */}
          <div className="zoom-dock" role="group" aria-label="Board zoom controls">
            <button
              type="button"
              className="btn"
              onClick={() => handleZoomBy(-0.2)}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Zoom out"
              title="Zoom out (−)"
            >
              <Minus size={13} />
            </button>
            <span className="zoom-readout tabular">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="btn"
              onClick={() => handleZoomBy(0.2)}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Zoom in"
              title="Zoom in (+)"
            >
              <Plus size={13} />
            </button>
            <button
              type="button"
              className="btn"
              onClick={handleFitView}
              disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
              aria-label="Fit board to view"
              title="Reset zoom and pan (0)"
            >
              <Maximize2 size={12} />
            </button>
          </div>
        </main>
      </div>

      <TraceStrip
        open={traceOpen}
        tracePins={tracePins}
        snapshot={snapshot}
        onClose={() => setTraceOpen(false)}
        onRemoveTracePin={(pk) => setTracePins((prev) => prev.filter((x) => x !== pk))}
        onClearTrace={handleClearTrace}
      />

      <footer className="status-rail" role="status" aria-live="polite">
        <div className="status-left">{statusText}</div>
        <div className="status-right tabular">
          <span>{circuit.conflictMode === 'override' ? 'Wire overrides SW' : 'SW conflict mode'}</span>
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

      {/* Calm Keyboard Shortcuts & Interaction Guide Sheet */}
      {shortcutsOpen && (
        <div className="sheet-backdrop" onClick={() => setShortcutsOpen(false)} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
          <div className="sheet-card" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <span className="sheet-title">Workbench shortcuts & controls</span>
              <button
                type="button"
                className="btn btn--icon"
                style={{ width: 26, height: 26, border: 'none' }}
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts"
              >
                <X size={14} />
              </button>
            </div>
            <div className="sheet-body">
              {[
                ['Run / Pause clock', 'Space'],
                ['Step 1 full clock cycle', 'S'],
                ['Undo / Redo change', 'Cmd/Ctrl + Z / Shift+Z'],
                ['Select jumper lead color', '1 · 2 · 3 · 4'],
                ['Dim leads to inspect switches', 'D'],
                ['Zoom in / out / fit board', '+ / − / 0 or Cmd+Scroll'],
                ['Pan board while zoomed in', 'Drag white board'],
                ['Probe socket on trace strip', 'Alt + Click socket'],
                ['Unplug jumper lead', 'Click or Right-click lead'],
                ['Cancel active wire', 'Esc'],
              ].map(([desc, key]) => (
                <div key={desc} className="shortcut-row">
                  <span>{desc}</span>
                  <span className="kbd">{key}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
