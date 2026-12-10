import { createInitialInternalState, evaluateModule } from './icModels';
import { MODULE_BY_ID } from './modules';
import { resolveNetlist } from './netlist';
import { propagateMagneticPower } from './power';
import type {
  CircuitState,
  DualSevenSegReading,
  IcInternalState,
  LogicLevel,
  SimulationRuntime,
  SimulationSnapshot,
  TraceSample,
} from './types';
import { pinKey } from './types';

export const MAX_SETTLE_ITERATIONS = 64;
export const MAX_TRACE_SAMPLES = 160;
export const MAX_BATCH_HALF_CYCLES = 400;

export interface ExtendedRuntime extends SimulationRuntime {
  lastOutputs: Record<string, LogicLevel>;
}

export function createInitialRuntime(): ExtendedRuntime {
  return {
    clockLevel: 0,
    tickCount: 0,
    simTimeMs: 0,
    phaseRemainderSec: 0,
    internalStates: {},
    traceHistory: [],
    lastOutputs: {},
  };
}

function getActiveClockHz(circuit: CircuitState, poweredModules: Set<string>): number {
  for (const mod of circuit.modules) {
    if (mod.moduleId === '0' && poweredModules.has(mod.instanceId)) {
      return mod.clockHz ?? 2;
    }
  }
  return 2;
}

function outputsEqual(a: Record<string, LogicLevel>, b: Record<string, LogicLevel>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function statesEqual(a: Record<string, IcInternalState>, b: Record<string, IcInternalState>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    const sa = a[k];
    const sb = b[k];
    if (!sb) return false;
    if (sa.count !== sb.count || sa.countX !== sb.countX) return false;
    const qKeys = Object.keys(sa.q);
    for (let j = 0; j < qKeys.length; j++) {
      if (sa.q[qKeys[j]] !== sb.q[qKeys[j]]) return false;
    }
    const clkKeys = Object.keys(sa.prevClk);
    const clkKeysB = Object.keys(sb.prevClk);
    if (clkKeys.length !== clkKeysB.length) return false;
    for (let j = 0; j < clkKeys.length; j++) {
      if (sa.prevClk[clkKeys[j]] !== sb.prevClk[clkKeys[j]]) return false;
    }
  }
  return true;
}

function cloneRuntimeStates(src: Record<string, IcInternalState>): Record<string, IcInternalState> {
  const out: Record<string, IcInternalState> = {};
  for (const [id, st] of Object.entries(src)) {
    out[id] = {
      prevClk: { ...st.prevClk },
      q: { ...st.q },
      count: st.count,
      countX: st.countX,
    };
  }
  return out;
}

function recordTraceSample(
  history: TraceSample[],
  tick: number,
  timeMs: number,
  pinLevels: Record<string, LogicLevel>,
  tracePins: string[],
): TraceSample[] {
  if (tracePins.length === 0) return history;
  const values: Record<string, LogicLevel> = {};
  for (const pk of tracePins) {
    values[pk] = pinLevels[pk] ?? 'Z';
  }
  const next = history.length >= MAX_TRACE_SAMPLES ? history.slice(history.length - MAX_TRACE_SAMPLES + 1) : history.slice();
  next.push({ tick, timeMs, values });
  return next;
}

/**
 * Evaluates the circuit with magnetic power BFS and bounded 64-step feedback settling.
 */
export function evaluateCircuit(
  circuit: CircuitState,
  runtimeInput: SimulationRuntime,
  options?: { recordTrace?: boolean; tracePins?: string[] },
): SimulationSnapshot {
  const runtime: ExtendedRuntime = {
    ...runtimeInput,
    lastOutputs: { ...((runtimeInput as ExtendedRuntime).lastOutputs ?? {}) },
  };

  const { poweredModules, activeSeams } = propagateMagneticPower(circuit.modules);

  // Initialize working internal states; unpowered modules reset cleanly
  let workingStates = cloneRuntimeStates(runtime.internalStates);
  const presentIds = new Set(circuit.modules.map((m) => m.instanceId));
  for (const id of Object.keys(workingStates)) {
    if (!presentIds.has(id)) delete workingStates[id];
  }
  for (const mod of circuit.modules) {
    if (!poweredModules.has(mod.instanceId)) {
      workingStates[mod.instanceId] = createInitialInternalState();
    } else if (!workingStates[mod.instanceId]) {
      workingStates[mod.instanceId] = createInitialInternalState();
    }
  }

  // Seed current outputs from previous settled outputs, refreshing primary source modules (0 and A9)
  // and stripping unpowered modules so edges propagate cleanly on iteration 0.
  let currentOutputs: Record<string, LogicLevel> = {};
  for (const mod of circuit.modules) {
    const spec = MODULE_BY_ID[mod.moduleId];
    const isPowered = poweredModules.has(mod.instanceId);
    if (!isPowered) continue;

    if (mod.moduleId === '0') {
      currentOutputs[pinKey(mod.instanceId, 'CLK')] = runtime.clockLevel;
      currentOutputs[pinKey(mod.instanceId, 'nCLK')] = runtime.clockLevel === 1 ? 0 : 1;
      currentOutputs[pinKey(mod.instanceId, 'VCC')] = 1;
      currentOutputs[pinKey(mod.instanceId, 'GND')] = 0;
    } else if (mod.moduleId === 'A9') {
      const p0: 0 | 1 = mod.buttons?.['P0'] ? 1 : 0;
      const p1: 0 | 1 = mod.buttons?.['P1'] ? 1 : 0;
      currentOutputs[pinKey(mod.instanceId, 'S0')] = (mod.switches['S0'] ?? 0) as 0 | 1;
      currentOutputs[pinKey(mod.instanceId, 'S1')] = (mod.switches['S1'] ?? 0) as 0 | 1;
      currentOutputs[pinKey(mod.instanceId, 'S2')] = (mod.switches['S2'] ?? 0) as 0 | 1;
      currentOutputs[pinKey(mod.instanceId, 'S3')] = (mod.switches['S3'] ?? 0) as 0 | 1;
      currentOutputs[pinKey(mod.instanceId, 'P0')] = p0;
      currentOutputs[pinKey(mod.instanceId, 'nP0')] = p0 === 1 ? 0 : 1;
      currentOutputs[pinKey(mod.instanceId, 'P1')] = p1;
      currentOutputs[pinKey(mod.instanceId, 'nP1')] = p1 === 1 ? 0 : 1;
    } else {
      for (const pin of spec.pins) {
        if (pin.dir === 'out') {
          const k = pinKey(mod.instanceId, pin.id);
          if (runtime.lastOutputs[k] !== undefined) {
            currentOutputs[k] = runtime.lastOutputs[k];
          }
        }
      }
    }
  }

  let pinLevels: Record<string, LogicLevel> = {};
  let conflicts: SimulationSnapshot['conflicts'] = [];
  let displays: Record<string, DualSevenSegReading> = {};
  let ledBars: Record<string, LogicLevel[]> = {};
  let settleIterations = 0;
  let oscillating = false;

  for (let iter = 0; iter < MAX_SETTLE_ITERATIONS; iter++) {
    settleIterations = iter + 1;
    const netRes = resolveNetlist(
      circuit.modules,
      circuit.wires,
      poweredModules,
      currentOutputs,
      circuit.conflictMode,
    );
    pinLevels = netRes.pinLevels;
    conflicts = netRes.conflicts;

    const nextOutputs: Record<string, LogicLevel> = {};
    const nextStates: Record<string, IcInternalState> = {};
    displays = {};
    ledBars = {};

    for (const mod of circuit.modules) {
      const spec = MODULE_BY_ID[mod.moduleId];
      const modInputs: Record<string, LogicLevel> = {};
      for (const pin of spec.pins) {
        if (pin.dir === 'in') {
          modInputs[pin.id] = pinLevels[pinKey(mod.instanceId, pin.id)] ?? 'Z';
        }
      }

      const evalRes = evaluateModule(
        mod,
        modInputs,
        workingStates[mod.instanceId],
        runtime.clockLevel,
        poweredModules.has(mod.instanceId),
      );
      nextStates[mod.instanceId] = evalRes.nextState;

      for (const [pId, val] of Object.entries(evalRes.outputs)) {
        nextOutputs[pinKey(mod.instanceId, pId)] = val;
      }
      if (evalRes.display) {
        displays[mod.instanceId] = evalRes.display;
      }
      if (evalRes.ledBar) {
        ledBars[mod.instanceId] = evalRes.ledBar;
      }
    }

    const stableOutputs = outputsEqual(currentOutputs, nextOutputs);
    const stableStates = statesEqual(workingStates, nextStates);
    currentOutputs = nextOutputs;
    workingStates = nextStates;

    if (stableOutputs && stableStates) {
      // Do one final netlist resolution to ensure pinLevels strictly match final outputs
      const finalNet = resolveNetlist(
        circuit.modules,
        circuit.wires,
        poweredModules,
        currentOutputs,
        circuit.conflictMode,
      );
      pinLevels = finalNet.pinLevels;
      conflicts = finalNet.conflicts;
      break;
    }

    if (iter === MAX_SETTLE_ITERATIONS - 1) {
      oscillating = true;
    }
  }

  const nextTraceHistory =
    options?.recordTrace && options.tracePins
      ? recordTraceSample(runtime.traceHistory, runtime.tickCount, runtime.simTimeMs, pinLevels, options.tracePins)
      : runtime.traceHistory;

  const nextRuntime: ExtendedRuntime = {
    clockLevel: runtime.clockLevel,
    tickCount: runtime.tickCount,
    simTimeMs: runtime.simTimeMs,
    phaseRemainderSec: runtime.phaseRemainderSec,
    internalStates: workingStates,
    traceHistory: nextTraceHistory,
    lastOutputs: currentOutputs,
  };

  return {
    poweredModules,
    activeSeams,
    pinLevels,
    outputLevels: currentOutputs,
    conflicts,
    settleIterations,
    oscillating,
    clockLevel: nextRuntime.clockLevel,
    tickCount: nextRuntime.tickCount,
    displays,
    ledBars,
    runtime: nextRuntime,
  };
}

/**
 * Toggles clock half-cycle (0 -> 1 or 1 -> 0) and evaluates the circuit.
 */
export function stepClockHalfCycle(
  circuit: CircuitState,
  runtime: SimulationRuntime,
  options?: { deltaMs?: number; recordTrace?: boolean; tracePins?: string[] },
): SimulationSnapshot {
  const nextClock: 0 | 1 = runtime.clockLevel === 1 ? 0 : 1;
  const nextRuntime: ExtendedRuntime = {
    ...(runtime as ExtendedRuntime),
    clockLevel: nextClock,
    tickCount: runtime.tickCount + 1,
    simTimeMs: runtime.simTimeMs + (options?.deltaMs ?? 0),
  };
  return evaluateCircuit(circuit, nextRuntime, {
    recordTrace: options?.recordTrace,
    tracePins: options?.tracePins,
  });
}

/**
 * Executes one full manual clock pulse (rising edge + falling edge) for "Step 1×".
 * Ensures both positive-edge (B4, B6, B7) and negative-edge (B5) devices advance by 1 cycle.
 */
export function stepClockFullCycle(
  circuit: CircuitState,
  runtime: SimulationRuntime,
  tracePins?: string[],
): SimulationSnapshot {
  let snap: SimulationSnapshot;
  if (runtime.clockLevel === 1) {
    // Drop low first, then pulse high -> low
    snap = stepClockHalfCycle(circuit, runtime, { deltaMs: 10, recordTrace: true, tracePins });
    snap = stepClockHalfCycle(circuit, snap.runtime, { deltaMs: 10, recordTrace: true, tracePins });
    snap = stepClockHalfCycle(circuit, snap.runtime, { deltaMs: 10, recordTrace: true, tracePins });
  } else {
    // Low -> High (rising edge) -> Low (falling edge)
    snap = stepClockHalfCycle(circuit, runtime, { deltaMs: 10, recordTrace: true, tracePins });
    snap = stepClockHalfCycle(circuit, snap.runtime, { deltaMs: 10, recordTrace: true, tracePins });
  }
  return snap;
}

/**
 * Advances simulation time by dtSeconds with high-frequency clock batching (0.5 Hz to 10 kHz).
 */
export function advanceSimulationTime(
  circuit: CircuitState,
  runtime: SimulationRuntime,
  dtSeconds: number,
  tracePins?: string[],
): { snapshot: SimulationSnapshot; halfCyclesExecuted: number } {
  const { poweredModules } = propagateMagneticPower(circuit.modules);
  const clockHz = getActiveClockHz(circuit, poweredModules);
  const halfPeriodSec = 0.5 / clockHz;

  const totalSec = runtime.phaseRemainderSec + Math.max(0, dtSeconds);
  const rawHalfCycles = Math.floor(totalSec / halfPeriodSec);
  const halfCycles = Math.min(rawHalfCycles, MAX_BATCH_HALF_CYCLES);
  const remainderSec = rawHalfCycles > MAX_BATCH_HALF_CYCLES ? 0 : totalSec - halfCycles * halfPeriodSec;

  if (halfCycles === 0) {
    const nextRuntime: ExtendedRuntime = {
      ...(runtime as ExtendedRuntime),
      phaseRemainderSec: remainderSec,
    };
    return {
      snapshot: evaluateCircuit(circuit, nextRuntime),
      halfCyclesExecuted: 0,
    };
  }

  const deltaMsPerHalf = halfPeriodSec * 1000;
  // Downsample trace capture when batching high frequencies so UI stays 60 FPS
  const traceStride = halfCycles > 16 ? Math.ceil(halfCycles / 16) : 1;

  let currentRuntime: SimulationRuntime = runtime;
  let snap!: SimulationSnapshot;

  for (let i = 0; i < halfCycles; i++) {
    const shouldTrace = Boolean(tracePins && tracePins.length > 0 && (i % traceStride === 0 || i === halfCycles - 1));
    snap = stepClockHalfCycle(circuit, currentRuntime, {
      deltaMs: deltaMsPerHalf,
      recordTrace: shouldTrace,
      tracePins,
    });
    currentRuntime = snap.runtime;
  }

  const finalRuntime: ExtendedRuntime = {
    ...(snap.runtime as ExtendedRuntime),
    phaseRemainderSec: remainderSec,
  };

  return {
    snapshot: { ...snap, runtime: finalRuntime },
    halfCyclesExecuted: halfCycles,
  };
}

/**
 * Serialize/deserialize CircuitState cleanly for JSON Save / Load.
 */
export function serializeCircuit(circuit: CircuitState): string {
  return JSON.stringify(
    {
      version: 1,
      kit: 'UAEU-DLD-LAB',
      ...circuit,
    },
    null,
    2,
  );
}

export function deserializeCircuit(json: string): CircuitState {
  const parsed = JSON.parse(json) as Partial<CircuitState>;
  if (!Array.isArray(parsed.modules) || !Array.isArray(parsed.wires)) {
    throw new Error('Invalid UAEU circuit JSON: missing modules or wires arrays');
  }
  const conflictMode = parsed.conflictMode === 'conflict' ? 'conflict' : 'override';
  return {
    modules: parsed.modules.map((m) => ({
      instanceId: String(m.instanceId),
      moduleId: m.moduleId,
      col: Number(m.col),
      row: Number(m.row),
      switches: { ...(m.switches ?? {}) },
      buttons: m.buttons ? { ...m.buttons } : undefined,
      clockHz: m.clockHz,
    })),
    wires: parsed.wires.map((w) => ({
      id: String(w.id),
      fromModule: String(w.fromModule),
      fromPin: String(w.fromPin),
      toModule: String(w.toModule),
      toPin: String(w.toPin),
      color: w.color ?? 'yellow',
    })),
    conflictMode,
  };
}
