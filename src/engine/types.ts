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
  | 'io-switches'
  | 'io-buttons'
  | 'quad-and'
  | 'quad-nand'
  | 'quad-or'
  | 'quad-nor'
  | 'quad-xor'
  | 'quad-xnor'
  | 'hex-not'
  | 'dual-dff'
  | 'dual-jkff'
  | 'dual-srlatch'
  | 'comparator-4bit'
  | 'adder-4bit'
  | 'counter-bcd'
  | 'counter-bin'
  | 'quad-tristate';

export interface PinSpec {
  id: string;
  label: string;
  dir: 'in' | 'out';
  /** Coordinates on the authentic 180x300 portrait UAEU tile face */
  x: number;
  y: number;
  /** Local horizontal 0/1 slide switch attached to this input pin */
  hasSwitch?: boolean;
  /** Position of the local switch (defaults to right of jack for left-edge pins) */
  switchX?: number;
  switchY?: number;
  /** Flip 0/1 visual labeling (e.g. B4 cascade inputs are labeled 1 0) */
  switchReversed?: boolean;
  /** Default switch value when module is placed */
  defaultSwitch?: 0 | 1;
  /** Local momentary tactile pushbutton attached to this input pin */
  hasButton?: boolean;
  buttonX?: number;
  buttonY?: number;
  /** Active-low button (default unpressed=1, pressed=0, e.g. SR latch / SET / RST / LOAD / CLEAR) */
  buttonActiveLow?: boolean;
  /** Local red SMD LED near this pin */
  hasLed?: boolean;
  ledX?: number;
  ledY?: number;
  /** Active-low overbar styling */
  inverted?: boolean;
  /** Optional silkscreen socket code (S1..S24) */
  socketLabel?: string;
  group?: string;
}

export interface ModuleSpec {
  id: ModuleId;
  code: string;
  name: string;
  pcbTitle: string;
  pcbSubtitle: string;
  ic: string;
  category: ModuleCategory;
  frameColor: 'red' | 'black';
  powerInEdges: PowerEdge[];
  powerOutEdges: PowerEdge[];
  symbolKind: SymbolKind;
  description: string;
  pins: PinSpec[];
}

/**
 * Module 0 physical rotary dial (SW1):
 * 0, 8, 9 = OFF; 1 = 0.5 Hz; 2 = 1 Hz; 3 = 2 Hz; 4 = 10 Hz; 5 = 100 Hz; 6 = 1 kHz; 7 = 10 kHz
 */
export const CLOCK_FREQUENCIES = [0, 0.5, 1, 2, 10, 100, 1000, 10000] as const;
export type ClockFrequencyHz = (typeof CLOCK_FREQUENCIES)[number];

export interface PlacedModule {
  instanceId: string;
  moduleId: ModuleId;
  col: number;
  row: number;
  /** Switch values keyed by pinId (plus 'POWER' on Module 0, 'SW1'..'SW8' on A9) */
  switches: Record<string, 0 | 1>;
  /** Momentary pushbutton pressed states (keyed by pinId or 'PB1'..'PB8' on Module 10) */
  buttons?: Record<string, boolean>;
  /** Clock frequency in Hz for Module 0 (0 = OFF, 0.5..10000 Hz) */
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
  /** Individual 8 BCD input levels: [D2, C2, B2, A2, D1, C1, B1, A1] for the 8 SMD LEDs below the display */
  ledBits: LogicLevel[];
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
  pinLevels: Record<string, LogicLevel>;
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
