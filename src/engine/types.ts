export type LogicLevel = 0 | 1 | 'Z' | 'X';

export type WireColor = 'yellow' | 'green' | 'blue' | 'red';

export type SwitchConflictMode = 'override' | 'conflict';

export type PowerEdge = 'top' | 'right' | 'bottom' | 'left';

export type ModuleId =
  | '0'
  | '6'
  | 'A9'
  | '10'
  | 'A1'
  | 'A2'
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A6'
  | 'A7*'
  | 'B1'
  | 'B2'
  | 'B3'
  | 'B4'
  | 'B5'
  | 'B6'
  | 'B7'
  | 'B10';

export type ModuleCategory = 'power' | 'io' | 'gates' | 'msi' | 'sequential';

export type SymbolKind =
  | 'power-clock'
  | 'dual-7seg'
  | 'switch-pulser'
  | 'led-bar'
  | 'quad-and'
  | 'quad-or'
  | 'quad-nand'
  | 'quad-nor'
  | 'quad-xor'
  | 'quad-xnor'
  | 'hex-not'
  | 'decoder-3to8'
  | 'mux-8to1'
  | 'adder-4bit'
  | 'dual-dff'
  | 'dual-jkff'
  | 'counter-bcd'
  | 'counter-bin'
  | 'quad-tristate';

export interface PinSpec {
  id: string;
  label: string;
  dir: 'in' | 'out';
  /** Normalized coordinates on a 200x200 module tile face */
  x: number;
  y: number;
  /** Local tactile slide switch attached to this input pin */
  hasSwitch?: boolean;
  /** Default switch value when module is placed (0 or 1) */
  defaultSwitch?: 0 | 1;
  /** Local status LED near this jack */
  hasLed?: boolean;
  /** Active-low overbar styling */
  inverted?: boolean;
  /** Optional logical sub-group (e.g. 'G1', 'FF1', 'TENS') */
  group?: string;
}

export interface ModuleSpec {
  id: ModuleId;
  code: string;
  name: string;
  shortName: string;
  ic: string;
  category: ModuleCategory;
  pcbColor: 'red' | 'white';
  powerInEdges: PowerEdge[];
  powerOutEdges: PowerEdge[];
  symbolKind: SymbolKind;
  description: string;
  pins: PinSpec[];
}

export const CLOCK_FREQUENCIES = [0.5, 1, 2, 5, 10, 100, 1000, 10000] as const;
export type ClockFrequencyHz = (typeof CLOCK_FREQUENCIES)[number];

export interface PlacedModule {
  instanceId: string;
  moduleId: ModuleId;
  col: number;
  row: number;
  /** Switch values keyed by pinId (plus 'POWER' on Module 0, 'S0'..'S3' on A9) */
  switches: Record<string, 0 | 1>;
  /** Momentary pushbutton pressed states (e.g. 'P0', 'P1' on A9) */
  buttons?: Record<string, boolean>;
  /** Clock frequency in Hz for Module 0 */
  clockHz?: ClockFrequencyHz;
}

export interface Wire {
  id: string;
  fromModule: string;
  fromPin: string;
  toModule: string;
  toPin: string;
  color: WireColor;
}

export interface CircuitState {
  modules: PlacedModule[];
  wires: Wire[];
  conflictMode: SwitchConflictMode;
}

export interface PowerSeam {
  fromModule: string;
  toModule: string;
  fromCol: number;
  fromRow: number;
  edge: 'top' | 'right' | 'bottom';
}

export interface BusConflict {
  netId: string;
  pins: Array<{ instanceId: string; pinId: string }>;
  reason: string;
}

export interface IcInternalState {
  prevClk: Record<string, LogicLevel>;
  q: Record<string, LogicLevel>;
  count: number;
  countX: boolean;
}

export interface DualSevenSegReading {
  tensDigit: string;
  onesDigit: string;
  tensValue: number | null;
  onesValue: number | null;
  tensConflict: boolean;
  onesConflict: boolean;
  powered: boolean;
}

export interface TraceSample {
  tick: number;
  timeMs: number;
  values: Record<string, LogicLevel>;
}

export interface SimulationRuntime {
  clockLevel: 0 | 1;
  tickCount: number;
  simTimeMs: number;
  phaseRemainderSec: number;
  internalStates: Record<string, IcInternalState>;
  traceHistory: TraceSample[];
}

export interface SimulationSnapshot {
  poweredModules: Set<string>;
  activeSeams: PowerSeam[];
  /** Keyed by `${instanceId}:${pinId}` */
  pinLevels: Record<string, LogicLevel>;
  /** Output levels computed per module before net merging */
  outputLevels: Record<string, LogicLevel>;
  conflicts: BusConflict[];
  settleIterations: number;
  oscillating: boolean;
  clockLevel: 0 | 1;
  tickCount: number;
  displays: Record<string, DualSevenSegReading>;
  ledBars: Record<string, LogicLevel[]>;
  runtime: SimulationRuntime;
}

export function pinKey(instanceId: string, pinId: string): string {
  return `${instanceId}:${pinId}`;
}
