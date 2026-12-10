import type { ModuleId, ModuleSpec, PinSpec, PlacedModule } from './types';

function makeQuadGatePins(): PinSpec[] {
  const rows = [58, 94, 130, 166];
  const pins: PinSpec[] = [];
  rows.forEach((y, idx) => {
    const n = idx + 1;
    pins.push(
      { id: `${n}A`, label: `${n}A`, dir: 'in', x: 30, y, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: `G${n}` },
      { id: `${n}B`, label: `${n}B`, dir: 'in', x: 72, y, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: `G${n}` },
      { id: `${n}Y`, label: `${n}Y`, dir: 'out', x: 170, y, hasLed: true, group: `G${n}` },
    );
  });
  return pins;
}

function makeHexNotPins(): PinSpec[] {
  const rows = [62, 108, 154];
  const pins: PinSpec[] = [];
  rows.forEach((y, idx) => {
    const leftN = idx + 1;
    const rightN = idx + 4;
    pins.push(
      { id: `${leftN}A`, label: `${leftN}A`, dir: 'in', x: 26, y, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: `G${leftN}` },
      { id: `${leftN}Y`, label: `${leftN}Y`, dir: 'out', x: 86, y, hasLed: true, group: `G${leftN}` },
      { id: `${rightN}A`, label: `${rightN}A`, dir: 'in', x: 118, y, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: `G${rightN}` },
      { id: `${rightN}Y`, label: `${rightN}Y`, dir: 'out', x: 176, y, hasLed: true, group: `G${rightN}` },
    );
  });
  return pins;
}

function makeCounterPins(): PinSpec[] {
  return [
    // Left column: Control & Clock inputs
    { id: 'CLK', label: 'CLK', dir: 'in', x: 28, y: 52, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: 'CTRL' },
    { id: 'nCLR', label: 'CLR', dir: 'in', x: 28, y: 80, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'CTRL' },
    { id: 'nLOAD', label: 'LD', dir: 'in', x: 28, y: 108, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'CTRL' },
    { id: 'ENP', label: 'ENP', dir: 'in', x: 28, y: 136, hasSwitch: true, defaultSwitch: 1, group: 'CTRL' },
    { id: 'ENT', label: 'ENT', dir: 'in', x: 28, y: 164, hasSwitch: true, defaultSwitch: 1, group: 'CTRL' },
    // Center-left: Parallel load inputs D0..D3
    { id: 'D0', label: 'D0', dir: 'in', x: 76, y: 62, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
    { id: 'D1', label: 'D1', dir: 'in', x: 76, y: 94, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
    { id: 'D2', label: 'D2', dir: 'in', x: 76, y: 126, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
    { id: 'D3', label: 'D3', dir: 'in', x: 76, y: 158, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
    // Right column: Outputs Q0..Q3 + RCO
    { id: 'Q0', label: 'Q0', dir: 'out', x: 172, y: 52, hasLed: true, group: 'OUT' },
    { id: 'Q1', label: 'Q1', dir: 'out', x: 172, y: 80, hasLed: true, group: 'OUT' },
    { id: 'Q2', label: 'Q2', dir: 'out', x: 172, y: 108, hasLed: true, group: 'OUT' },
    { id: 'Q3', label: 'Q3', dir: 'out', x: 172, y: 136, hasLed: true, group: 'OUT' },
    { id: 'RCO', label: 'RCO', dir: 'out', x: 172, y: 164, hasLed: true, group: 'OUT' },
  ];
}

export const MODULE_CATALOG: ModuleSpec[] = [
  {
    id: '0',
    code: '0',
    name: 'Power & Clock Supply',
    shortName: 'PWR & CLK',
    ic: '5V / OSC',
    category: 'power',
    pcbColor: 'red',
    powerInEdges: [],
    powerOutEdges: ['top', 'right', 'bottom'],
    symbolKind: 'power-clock',
    description: 'Master 5V magnetic rail injector (OUT top, right, bottom) with 0.5 Hz–10 kHz clock generator and manual pulse button.',
    pins: [
      { id: 'CLK', label: 'CLK', dir: 'out', x: 168, y: 60, hasLed: true, group: 'CLK' },
      { id: 'nCLK', label: 'CLK', dir: 'out', x: 168, y: 96, hasLed: true, inverted: true, group: 'CLK' },
      { id: 'VCC', label: '+5V', dir: 'out', x: 168, y: 132, hasLed: true, group: 'RAIL' },
      { id: 'GND', label: 'GND', dir: 'out', x: 168, y: 166, hasLed: false, group: 'RAIL' },
    ],
  },
  {
    id: '6',
    code: '6',
    name: 'Dual 7-Segment BCD Display',
    shortName: '7-SEG ×2',
    ic: '2× 74HC4511',
    category: 'io',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'dual-7seg',
    description: 'Dual BCD-to-7-segment LED display with local slide switches on Tens (T1–T8) and Ones (U1–U8) inputs.',
    pins: [
      // Tens BCD (left side bottom)
      { id: 'T8', label: 'T8', dir: 'in', x: 24, y: 138, hasSwitch: true, defaultSwitch: 0, group: 'TENS' },
      { id: 'T4', label: 'T4', dir: 'in', x: 46, y: 138, hasSwitch: true, defaultSwitch: 0, group: 'TENS' },
      { id: 'T2', label: 'T2', dir: 'in', x: 68, y: 138, hasSwitch: true, defaultSwitch: 0, group: 'TENS' },
      { id: 'T1', label: 'T1', dir: 'in', x: 90, y: 138, hasSwitch: true, defaultSwitch: 0, group: 'TENS' },
      // Ones BCD (right side bottom)
      { id: 'U8', label: 'U8', dir: 'in', x: 112, y: 138, hasSwitch: true, defaultSwitch: 0, group: 'ONES' },
      { id: 'U4', label: 'U4', dir: 'in', x: 134, y: 138, hasSwitch: true, defaultSwitch: 0, group: 'ONES' },
      { id: 'U2', label: 'U2', dir: 'in', x: 156, y: 138, hasSwitch: true, defaultSwitch: 0, group: 'ONES' },
      { id: 'U1', label: 'U1', dir: 'in', x: 178, y: 138, hasSwitch: true, defaultSwitch: 0, group: 'ONES' },
    ],
  },
  {
    id: 'A9',
    code: 'A9',
    name: 'Logic Switches & Pulsers',
    shortName: 'SW4 + PB2',
    ic: 'INPUT BANK',
    category: 'io',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'switch-pulser',
    description: 'Four latching logic toggle switches (S0–S3) and two debounced momentary pulsers (P0, P1) with complementary outputs.',
    pins: [
      { id: 'S0', label: 'S0', dir: 'out', x: 34, y: 66, hasLed: true, group: 'SW' },
      { id: 'S1', label: 'S1', dir: 'out', x: 78, y: 66, hasLed: true, group: 'SW' },
      { id: 'S2', label: 'S2', dir: 'out', x: 122, y: 66, hasLed: true, group: 'SW' },
      { id: 'S3', label: 'S3', dir: 'out', x: 166, y: 66, hasLed: true, group: 'SW' },
      { id: 'P0', label: 'P0', dir: 'out', x: 40, y: 162, hasLed: true, group: 'PB0' },
      { id: 'nP0', label: 'P0', dir: 'out', x: 82, y: 162, hasLed: true, inverted: true, group: 'PB0' },
      { id: 'P1', label: 'P1', dir: 'out', x: 120, y: 162, hasLed: true, group: 'PB1' },
      { id: 'nP1', label: 'P1', dir: 'out', x: 162, y: 162, hasLed: true, inverted: true, group: 'PB1' },
    ],
  },
  {
    id: '10',
    code: '10',
    name: '8-Bit LED Logic Indicator',
    shortName: '8-BIT LED',
    ic: 'PROBE-8',
    category: 'io',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'led-bar',
    description: 'Eight high-impedance logic probe LEDs (L7..L0) distinguishing HIGH (1), LOW (0), High-Z (Z), and Conflict (X), with hex readout.',
    pins: [
      { id: 'L7', label: 'L7', dir: 'in', x: 24, y: 152, hasLed: true, group: 'LED' },
      { id: 'L6', label: 'L6', dir: 'in', x: 46, y: 152, hasLed: true, group: 'LED' },
      { id: 'L5', label: 'L5', dir: 'in', x: 68, y: 152, hasLed: true, group: 'LED' },
      { id: 'L4', label: 'L4', dir: 'in', x: 90, y: 152, hasLed: true, group: 'LED' },
      { id: 'L3', label: 'L3', dir: 'in', x: 112, y: 152, hasLed: true, group: 'LED' },
      { id: 'L2', label: 'L2', dir: 'in', x: 134, y: 152, hasLed: true, group: 'LED' },
      { id: 'L1', label: 'L1', dir: 'in', x: 156, y: 152, hasLed: true, group: 'LED' },
      { id: 'L0', label: 'L0', dir: 'in', x: 178, y: 152, hasLed: true, group: 'LED' },
    ],
  },
  // Series A — 7 Basic Logic Gate ICs
  {
    id: 'A1',
    code: 'A1',
    name: 'Quad 2-Input AND Gate',
    shortName: 'AND Gate',
    ic: '74HC08D',
    category: 'gates',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-and',
    description: 'Four independent 2-input AND gates with local input slide switches and output logic LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A2',
    code: 'A2',
    name: 'Quad 2-Input OR Gate',
    shortName: 'OR Gate',
    ic: '74HC32D',
    category: 'gates',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-or',
    description: 'Four independent 2-input OR gates with local input slide switches and output logic LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A3',
    code: 'A3',
    name: 'Quad 2-Input NAND Gate',
    shortName: 'NAND Gate',
    ic: '74HC00D',
    category: 'gates',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-nand',
    description: 'Four independent 2-input NAND gates — universal logic building block with local switches.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A4',
    code: 'A4',
    name: 'Quad 2-Input NOR Gate',
    shortName: 'NOR Gate',
    ic: '74HC02D',
    category: 'gates',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-nor',
    description: 'Four independent 2-input NOR gates with local input slide switches and output logic LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A5',
    code: 'A5',
    name: 'Quad 2-Input XOR Gate',
    shortName: 'XOR Gate',
    ic: '74HC86D',
    category: 'gates',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-xor',
    description: 'Four independent 2-input Exclusive-OR gates for parity, comparators, and half/full adders.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A6',
    code: 'A6',
    name: 'Quad 2-Input XNOR Gate',
    shortName: 'XNOR Gate',
    ic: '74HC266D',
    category: 'gates',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-xnor',
    description: 'Four independent 2-input Exclusive-NOR equivalence gates.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A7*',
    code: 'A7*',
    name: 'Hex Inverter (NOT Gate)',
    shortName: 'NOT Gate',
    ic: '74HC04D',
    category: 'gates',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'hex-not',
    description: 'Six independent NOT inverters (74HC04D) with local input switches and status LEDs.',
    pins: makeHexNotPins(),
  },
  // Series B — 8 MSI, Sequential & Tri-State ICs
  {
    id: 'B1',
    code: 'B1',
    name: '3-to-8 Line Decoder',
    shortName: '3→8 DEC',
    ic: '74HC138D',
    category: 'msi',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'decoder-3to8',
    description: '3-to-8 active-low decoder/demultiplexer with G1, /G2A, /G2B enables and /Y0–/Y7 outputs.',
    pins: [
      { id: 'A0', label: 'A0', dir: 'in', x: 28, y: 50, hasSwitch: true, defaultSwitch: 0, group: 'ADDR' },
      { id: 'A1', label: 'A1', dir: 'in', x: 28, y: 74, hasSwitch: true, defaultSwitch: 0, group: 'ADDR' },
      { id: 'A2', label: 'A2', dir: 'in', x: 28, y: 98, hasSwitch: true, defaultSwitch: 0, group: 'ADDR' },
      { id: 'G1', label: 'G1', dir: 'in', x: 28, y: 126, hasSwitch: true, defaultSwitch: 1, group: 'EN' },
      { id: 'nG2A', label: 'G2A', dir: 'in', x: 28, y: 150, hasSwitch: true, defaultSwitch: 0, inverted: true, group: 'EN' },
      { id: 'nG2B', label: 'G2B', dir: 'in', x: 28, y: 174, hasSwitch: true, defaultSwitch: 0, inverted: true, group: 'EN' },
      { id: 'nY0', label: 'Y0', dir: 'out', x: 132, y: 52, hasLed: true, inverted: true, group: 'OUT' },
      { id: 'nY1', label: 'Y1', dir: 'out', x: 132, y: 84, hasLed: true, inverted: true, group: 'OUT' },
      { id: 'nY2', label: 'Y2', dir: 'out', x: 132, y: 116, hasLed: true, inverted: true, group: 'OUT' },
      { id: 'nY3', label: 'Y3', dir: 'out', x: 132, y: 148, hasLed: true, inverted: true, group: 'OUT' },
      { id: 'nY4', label: 'Y4', dir: 'out', x: 174, y: 52, hasLed: true, inverted: true, group: 'OUT' },
      { id: 'nY5', label: 'Y5', dir: 'out', x: 174, y: 84, hasLed: true, inverted: true, group: 'OUT' },
      { id: 'nY6', label: 'Y6', dir: 'out', x: 174, y: 116, hasLed: true, inverted: true, group: 'OUT' },
      { id: 'nY7', label: 'Y7', dir: 'out', x: 174, y: 148, hasLed: true, inverted: true, group: 'OUT' },
    ],
  },
  {
    id: 'B2',
    code: 'B2',
    name: '8-to-1 Line Multiplexer',
    shortName: '8→1 MUX',
    ic: '74HC151D',
    category: 'msi',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'mux-8to1',
    description: '8-input data selector/multiplexer with S0–S2 select, active-low /E strobe, and Y / /Y outputs.',
    pins: [
      { id: 'D0', label: 'D0', dir: 'in', x: 26, y: 50, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
      { id: 'D1', label: 'D1', dir: 'in', x: 26, y: 78, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
      { id: 'D2', label: 'D2', dir: 'in', x: 26, y: 106, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
      { id: 'D3', label: 'D3', dir: 'in', x: 26, y: 134, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
      { id: 'D4', label: 'D4', dir: 'in', x: 70, y: 50, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
      { id: 'D5', label: 'D5', dir: 'in', x: 70, y: 78, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
      { id: 'D6', label: 'D6', dir: 'in', x: 70, y: 106, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
      { id: 'D7', label: 'D7', dir: 'in', x: 70, y: 134, hasSwitch: true, defaultSwitch: 0, group: 'DATA' },
      { id: 'S0', label: 'S0', dir: 'in', x: 30, y: 170, hasSwitch: true, defaultSwitch: 0, group: 'SEL' },
      { id: 'S1', label: 'S1', dir: 'in', x: 66, y: 170, hasSwitch: true, defaultSwitch: 0, group: 'SEL' },
      { id: 'S2', label: 'S2', dir: 'in', x: 102, y: 170, hasSwitch: true, defaultSwitch: 0, group: 'SEL' },
      { id: 'nE', label: 'E', dir: 'in', x: 138, y: 170, hasSwitch: true, defaultSwitch: 0, inverted: true, group: 'SEL' },
      { id: 'Y', label: 'Y', dir: 'out', x: 172, y: 80, hasLed: true, group: 'OUT' },
      { id: 'nY', label: 'Y', dir: 'out', x: 172, y: 122, hasLed: true, inverted: true, group: 'OUT' },
    ],
  },
  {
    id: 'B3',
    code: 'B3',
    name: '4-Bit Binary Full Adder',
    shortName: '4-BIT ADD',
    ic: '74HC283D',
    category: 'msi',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'adder-4bit',
    description: '4-bit binary full adder computing S[3:0] + COUT = A[3:0] + B[3:0] + CIN.',
    pins: [
      { id: 'A0', label: 'A0', dir: 'in', x: 26, y: 52, hasSwitch: true, defaultSwitch: 0, group: 'A' },
      { id: 'A1', label: 'A1', dir: 'in', x: 26, y: 80, hasSwitch: true, defaultSwitch: 0, group: 'A' },
      { id: 'A2', label: 'A2', dir: 'in', x: 26, y: 108, hasSwitch: true, defaultSwitch: 0, group: 'A' },
      { id: 'A3', label: 'A3', dir: 'in', x: 26, y: 136, hasSwitch: true, defaultSwitch: 0, group: 'A' },
      { id: 'CIN', label: 'CI', dir: 'in', x: 26, y: 168, hasSwitch: true, defaultSwitch: 0, group: 'C' },
      { id: 'B0', label: 'B0', dir: 'in', x: 72, y: 52, hasSwitch: true, defaultSwitch: 0, group: 'B' },
      { id: 'B1', label: 'B1', dir: 'in', x: 72, y: 80, hasSwitch: true, defaultSwitch: 0, group: 'B' },
      { id: 'B2', label: 'B2', dir: 'in', x: 72, y: 108, hasSwitch: true, defaultSwitch: 0, group: 'B' },
      { id: 'B3', label: 'B3', dir: 'in', x: 72, y: 136, hasSwitch: true, defaultSwitch: 0, group: 'B' },
      { id: 'S0', label: 'S0', dir: 'out', x: 172, y: 52, hasLed: true, group: 'SUM' },
      { id: 'S1', label: 'S1', dir: 'out', x: 172, y: 80, hasLed: true, group: 'SUM' },
      { id: 'S2', label: 'S2', dir: 'out', x: 172, y: 108, hasLed: true, group: 'SUM' },
      { id: 'S3', label: 'S3', dir: 'out', x: 172, y: 136, hasLed: true, group: 'SUM' },
      { id: 'COUT', label: 'CO', dir: 'out', x: 172, y: 168, hasLed: true, group: 'SUM' },
    ],
  },
  {
    id: 'B4',
    code: 'B4',
    name: 'Dual D-Type Flip-Flop',
    shortName: 'DUAL D-FF',
    ic: '74HC74D',
    category: 'sequential',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'dual-dff',
    description: 'Two positive-edge-triggered D flip-flops with async active-low Preset (/PRE) and Clear (/CLR).',
    pins: [
      // FF 1 (top half)
      { id: '1D', label: '1D', dir: 'in', x: 28, y: 52, hasSwitch: true, defaultSwitch: 0, group: 'FF1' },
      { id: '1CLK', label: '1CK', dir: 'in', x: 28, y: 78, hasSwitch: true, defaultSwitch: 0, group: 'FF1' },
      { id: '1nPRE', label: '1PR', dir: 'in', x: 76, y: 52, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF1' },
      { id: '1nCLR', label: '1CL', dir: 'in', x: 76, y: 78, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF1' },
      { id: '1Q', label: '1Q', dir: 'out', x: 172, y: 52, hasLed: true, group: 'FF1' },
      { id: '1nQ', label: '1Q', dir: 'out', x: 172, y: 78, hasLed: true, inverted: true, group: 'FF1' },
      // FF 2 (bottom half)
      { id: '2D', label: '2D', dir: 'in', x: 28, y: 126, hasSwitch: true, defaultSwitch: 0, group: 'FF2' },
      { id: '2CLK', label: '2CK', dir: 'in', x: 28, y: 152, hasSwitch: true, defaultSwitch: 0, group: 'FF2' },
      { id: '2nPRE', label: '2PR', dir: 'in', x: 76, y: 126, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF2' },
      { id: '2nCLR', label: '2CL', dir: 'in', x: 76, y: 152, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF2' },
      { id: '2Q', label: '2Q', dir: 'out', x: 172, y: 126, hasLed: true, group: 'FF2' },
      { id: '2nQ', label: '2Q', dir: 'out', x: 172, y: 152, hasLed: true, inverted: true, group: 'FF2' },
    ],
  },
  {
    id: 'B5',
    code: 'B5',
    name: 'Dual J-K Flip-Flop',
    shortName: 'DUAL JK-FF',
    ic: '74HC112D',
    category: 'sequential',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'dual-jkff',
    description: 'Two negative-edge-triggered J-K flip-flops with async active-low Preset (/PRE) and Clear (/CLR).',
    pins: [
      // FF 1
      { id: '1J', label: '1J', dir: 'in', x: 26, y: 48, hasSwitch: true, defaultSwitch: 1, group: 'FF1' },
      { id: '1nCLK', label: '1CK', dir: 'in', x: 26, y: 72, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF1' },
      { id: '1K', label: '1K', dir: 'in', x: 26, y: 96, hasSwitch: true, defaultSwitch: 1, group: 'FF1' },
      { id: '1nPRE', label: '1PR', dir: 'in', x: 74, y: 54, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF1' },
      { id: '1nCLR', label: '1CL', dir: 'in', x: 74, y: 88, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF1' },
      { id: '1Q', label: '1Q', dir: 'out', x: 172, y: 54, hasLed: true, group: 'FF1' },
      { id: '1nQ', label: '1Q', dir: 'out', x: 172, y: 88, hasLed: true, inverted: true, group: 'FF1' },
      // FF 2
      { id: '2J', label: '2J', dir: 'in', x: 26, y: 124, hasSwitch: true, defaultSwitch: 1, group: 'FF2' },
      { id: '2nCLK', label: '2CK', dir: 'in', x: 26, y: 148, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF2' },
      { id: '2K', label: '2K', dir: 'in', x: 26, y: 172, hasSwitch: true, defaultSwitch: 1, group: 'FF2' },
      { id: '2nPRE', label: '2PR', dir: 'in', x: 74, y: 130, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF2' },
      { id: '2nCLR', label: '2CL', dir: 'in', x: 74, y: 164, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'FF2' },
      { id: '2Q', label: '2Q', dir: 'out', x: 172, y: 130, hasLed: true, group: 'FF2' },
      { id: '2nQ', label: '2Q', dir: 'out', x: 172, y: 164, hasLed: true, inverted: true, group: 'FF2' },
    ],
  },
  {
    id: 'B6',
    code: 'B6',
    name: 'Synchronous BCD Decade Counter',
    shortName: 'BCD CNT',
    ic: '74HC160D',
    category: 'sequential',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'counter-bcd',
    description: '4-bit synchronous BCD decade counter (0–9) with async /CLR, sync /LOAD, ENP/ENT enables, and RCO ripple carry.',
    pins: makeCounterPins(),
  },
  {
    id: 'B7',
    code: 'B7',
    name: 'Synchronous 4-Bit Binary Counter',
    shortName: 'BIN CNT',
    ic: '74HC161D',
    category: 'sequential',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'counter-bin',
    description: '4-bit synchronous binary counter (0–15) with async /CLR, sync /LOAD, ENP/ENT enables, and RCO ripple carry.',
    pins: makeCounterPins(),
  },
  {
    id: 'B10',
    code: 'B10',
    name: 'Quad Tri-State Bus Buffer',
    shortName: '3-STATE',
    ic: '74HC125D',
    category: 'msi',
    pcbColor: 'white',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-tristate',
    description: 'Four independent bus buffers with active-low /OE output enables producing High-Z (Z) when disabled.',
    pins: [
      { id: '1A', label: '1A', dir: 'in', x: 30, y: 58, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: 'G1' },
      { id: '1nOE', label: '1OE', dir: 'in', x: 74, y: 58, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'G1' },
      { id: '1Y', label: '1Y', dir: 'out', x: 170, y: 58, hasLed: true, group: 'G1' },
      { id: '2A', label: '2A', dir: 'in', x: 30, y: 94, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: 'G2' },
      { id: '2nOE', label: '2OE', dir: 'in', x: 74, y: 94, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'G2' },
      { id: '2Y', label: '2Y', dir: 'out', x: 170, y: 94, hasLed: true, group: 'G2' },
      { id: '3A', label: '3A', dir: 'in', x: 30, y: 130, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: 'G3' },
      { id: '3nOE', label: '3OE', dir: 'in', x: 74, y: 130, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'G3' },
      { id: '3Y', label: '3Y', dir: 'out', x: 170, y: 130, hasLed: true, group: 'G3' },
      { id: '4A', label: '4A', dir: 'in', x: 30, y: 166, hasSwitch: true, defaultSwitch: 0, hasLed: true, group: 'G4' },
      { id: '4nOE', label: '4OE', dir: 'in', x: 74, y: 166, hasSwitch: true, defaultSwitch: 1, inverted: true, group: 'G4' },
      { id: '4Y', label: '4Y', dir: 'out', x: 170, y: 166, hasLed: true, group: 'G4' },
    ],
  },
];

export const MODULE_BY_ID: Record<ModuleId, ModuleSpec> = Object.fromEntries(
  MODULE_CATALOG.map((m) => [m.id, m]),
) as Record<ModuleId, ModuleSpec>;

export function getModuleSpec(id: ModuleId): ModuleSpec {
  return MODULE_BY_ID[id];
}

export function createDefaultSwitches(moduleId: ModuleId): Record<string, 0 | 1> {
  const spec = MODULE_BY_ID[moduleId];
  const switches: Record<string, 0 | 1> = {};
  if (moduleId === '0') {
    switches['POWER'] = 1;
  }
  if (moduleId === 'A9') {
    switches['S0'] = 0;
    switches['S1'] = 0;
    switches['S2'] = 0;
    switches['S3'] = 0;
  }
  for (const pin of spec.pins) {
    if (pin.hasSwitch) {
      switches[pin.id] = pin.defaultSwitch ?? 0;
    }
  }
  return switches;
}

export function createPlacedModule(
  instanceId: string,
  moduleId: ModuleId,
  col: number,
  row: number,
  overrides?: Partial<Pick<PlacedModule, 'switches' | 'buttons' | 'clockHz'>>,
): PlacedModule {
  return {
    instanceId,
    moduleId,
    col,
    row,
    switches: {
      ...createDefaultSwitches(moduleId),
      ...(overrides?.switches ?? {}),
    },
    buttons: overrides?.buttons ?? (moduleId === 'A9' ? { P0: false, P1: false } : undefined),
    clockHz: moduleId === '0' ? (overrides?.clockHz ?? 2) : undefined,
  };
}
