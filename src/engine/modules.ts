import type { ModuleId, ModuleSpec, PinSpec, PlacedModule } from './types';

export const TILE_W = 180;
export const TILE_H = 300;

/**
 * Quad 2-input gate pin layout matching physical UAEU A1–A6 modules:
 * 2 gates above the black middle band (G1: y=41/64, G2: y=92/115)
 * 2 gates below the black middle band (G3: y=184/207, G4: y=236/259)
 */
function makeQuadGatePins(): PinSpec[] {
  const gatePairs: Array<{ n: number; yA: number; yB: number; yY: number }> = [
    { n: 1, yA: 42, yB: 66, yY: 54 },
    { n: 2, yA: 94, yB: 118, yY: 106 },
    { n: 3, yA: 186, yB: 210, yY: 198 },
    { n: 4, yA: 238, yB: 262, yY: 250 },
  ];
  const pins: PinSpec[] = [];
  for (const g of gatePairs) {
    pins.push(
      {
        id: `A${g.n}`,
        label: `A${g.n}`,
        dir: 'in',
        x: 24,
        y: g.yA,
        hasSwitch: true,
        switchX: 54,
        switchY: g.yA,
        defaultSwitch: 0,
        hasLed: true,
        ledX: 78,
        ledY: g.yA,
        group: `G${g.n}`,
      },
      {
        id: `B${g.n}`,
        label: `B${g.n}`,
        dir: 'in',
        x: 24,
        y: g.yB,
        hasSwitch: true,
        switchX: 54,
        switchY: g.yB,
        defaultSwitch: 0,
        hasLed: true,
        ledX: 78,
        ledY: g.yB,
        group: `G${g.n}`,
      },
      {
        id: `Y${g.n}`,
        label: `Y${g.n}`,
        dir: 'out',
        x: 158,
        y: g.yY,
        hasLed: true,
        ledX: 138,
        ledY: g.yY,
        group: `G${g.n}`,
      },
    );
  }
  return pins;
}

/**
 * Hex NOT inverter layout matching physical UAEU 74HC04D module (3 above band, 3 below band).
 */
function makeHexNotPins(): PinSpec[] {
  const ys = [42, 76, 110, 186, 220, 254];
  const pins: PinSpec[] = [];
  ys.forEach((y, i) => {
    const n = i + 1;
    pins.push(
      {
        id: `A${n}`,
        label: `A${n}`,
        dir: 'in',
        x: 24,
        y,
        hasSwitch: true,
        switchX: 54,
        switchY: y,
        defaultSwitch: 0,
        hasLed: true,
        ledX: 78,
        ledY: y,
        group: `G${n}`,
      },
      {
        id: `Y${n}`,
        label: `Y${n}`,
        dir: 'out',
        x: 158,
        y,
        hasLed: true,
        ledX: 138,
        ledY: y,
        group: `G${n}`,
      },
    );
  });
  return pins;
}

/**
 * Up/Down Counter pin layout matching physical UAEU B6 (CD74HC190) and B7 (CD74HC193):
 * Top-left: PRESET INPUTS P0..P3 (jack + slide switch + red LED)
 * Top-right: OUTPUTS Q0..Q3 (red LED + jack)
 * Bottom-left: CLK_UP, CLK_DN (jack + LED), LOAD, CLEAR (jack + tactile button + LED)
 * Bottom-right: TCU, TCD (red LED + jack)
 */
function makeCounterPins(): PinSpec[] {
  const presetYs = [46, 69, 92, 115];
  const pins: PinSpec[] = [];
  presetYs.forEach((y, i) => {
    pins.push({
      id: `P${i}`,
      label: `P${i}`,
      dir: 'in',
      x: 23,
      y,
      hasSwitch: true,
      switchX: 51,
      switchY: y,
      defaultSwitch: 0,
      hasLed: true,
      ledX: 74,
      ledY: y,
      group: 'PRESET',
    });
    pins.push({
      id: `Q${i}`,
      label: `Q${i}`,
      dir: 'out',
      x: 158,
      y,
      hasLed: true,
      ledX: 136,
      ledY: y,
      group: 'OUT',
    });
  });

  pins.push(
    {
      id: 'CLK_UP',
      label: 'CLK_UP',
      dir: 'in',
      x: 23,
      y: 190,
      hasLed: true,
      ledX: 74,
      ledY: 190,
      group: 'CTRL',
    },
    {
      id: 'CLK_DN',
      label: 'CLK_DN',
      dir: 'in',
      x: 23,
      y: 214,
      hasLed: true,
      ledX: 74,
      ledY: 214,
      group: 'CTRL',
    },
    {
      id: 'LOAD',
      label: 'LOAD',
      dir: 'in',
      x: 23,
      y: 239,
      hasButton: true,
      buttonX: 52,
      buttonY: 239,
      buttonActiveLow: false,
      hasLed: true,
      ledX: 74,
      ledY: 239,
      group: 'CTRL',
    },
    {
      id: 'CLEAR',
      label: 'CLEAR',
      dir: 'in',
      x: 23,
      y: 263,
      hasButton: true,
      buttonX: 52,
      buttonY: 263,
      buttonActiveLow: false,
      hasLed: true,
      ledX: 74,
      ledY: 263,
      group: 'CTRL',
    },
    {
      id: 'TCU',
      label: 'TCU',
      dir: 'out',
      x: 158,
      y: 204,
      hasLed: true,
      ledX: 136,
      ledY: 204,
      group: 'TC',
    },
    {
      id: 'TCD',
      label: 'TCD',
      dir: 'out',
      x: 158,
      y: 236,
      hasLed: true,
      ledX: 136,
      ledY: 236,
      group: 'TC',
    },
  );
  return pins;
}

export const MODULE_CATALOG: ModuleSpec[] = [
  // =========================================================================
  // 0: POWER MODULE WITH CLOCK GENERATOR V1.2 (Red outer bumper, white PCB)
  // =========================================================================
  {
    id: '0',
    code: '0',
    name: 'Power & Clock Module',
    pcbTitle: 'POWER Module',
    pcbSubtitle: 'with Clock Generator V1.2',
    ic: '12-25V / OSC',
    category: 'power',
    frameColor: 'red',
    powerInEdges: [],
    powerOutEdges: ['top', 'right', 'bottom'],
    symbolKind: 'power-clock',
    description:
      'Red-framed master power supply (5V magnetic rail OUT top/right/bottom), 3× GND (0) and 3× +5V (1) digital outputs, and 0.5 Hz–10 kHz rotary clock generator.',
    pins: [
      { id: 'GND1', label: '0', dir: 'out', x: 118, y: 50, group: 'GND' },
      { id: 'GND2', label: '0', dir: 'out', x: 118, y: 74, group: 'GND' },
      { id: 'GND3', label: '0', dir: 'out', x: 118, y: 98, group: 'GND' },
      { id: 'VCC1', label: '1', dir: 'out', x: 148, y: 50, group: 'VCC' },
      { id: 'VCC2', label: '1', dir: 'out', x: 148, y: 74, group: 'VCC' },
      { id: 'VCC3', label: '1', dir: 'out', x: 148, y: 98, group: 'VCC' },
      { id: 'CLK', label: 'CLK Out', dir: 'out', x: 153, y: 218, hasLed: true, ledX: 136, ledY: 218, group: 'CLK' },
    ],
  },

  // =========================================================================
  // 6: 7-SEGMENT MODULE (CD4511B V1.2)
  // =========================================================================
  {
    id: '6',
    code: '6',
    name: '7-Segment Module',
    pcbTitle: '7-Segment Module',
    pcbSubtitle: 'CD4511B V1.2',
    ic: 'CD4511B',
    category: 'io',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'dual-7seg',
    description:
      'Dual CD4511B BCD-to-7-segment red LED display. Top-left jacks A2–D2 drive Tens digit; bottom-left jacks A1–D1 drive Ones digit.',
    pins: [
      // Tens BCD inputs (top-left, A2=1, B2=2, C2=4, D2=8)
      { id: 'A2', label: 'A2', dir: 'in', x: 25, y: 46, group: 'TENS' },
      { id: 'B2', label: 'B2', dir: 'in', x: 25, y: 68, group: 'TENS' },
      { id: 'C2', label: 'C2', dir: 'in', x: 25, y: 90, group: 'TENS' },
      { id: 'D2', label: 'D2', dir: 'in', x: 25, y: 112, group: 'TENS' },
      // Ones BCD inputs (bottom-left, A1=1, B1=2, C1=4, D1=8)
      { id: 'A1', label: 'A1', dir: 'in', x: 25, y: 186, group: 'ONES' },
      { id: 'B1', label: 'B1', dir: 'in', x: 25, y: 208, group: 'ONES' },
      { id: 'C1', label: 'C1', dir: 'in', x: 25, y: 230, group: 'ONES' },
      { id: 'D1', label: 'D1', dir: 'in', x: 25, y: 252, group: 'ONES' },
    ],
  },

  // =========================================================================
  // A9: OUTPUT/INPUT LEDS/SWITCHES V1.0
  // =========================================================================
  {
    id: 'A9',
    code: 'A9',
    name: 'LEDs / Switches I/O',
    pcbTitle: 'OUTPUT/INPUT',
    pcbSubtitle: 'LEDS/SWITCHES V1.0',
    ic: '8 LED + 8 SW',
    category: 'io',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'io-switches',
    description:
      'Eight probe LED inputs on the left (L1–L8) and eight latching 0/1 slide-switch outputs on the right (SW1–SW8).',
    pins: [
      // Left side: 8 LED probe inputs (4 above center band, 4 below)
      ...[42, 66, 90, 114, 186, 210, 234, 258].map((y, idx) => ({
        id: `L${idx + 1}`,
        label: `L${idx + 1}`,
        dir: 'in' as const,
        x: 24,
        y,
        hasLed: true,
        ledX: 58,
        ledY: y,
        group: 'LED',
      })),
      // Right side: 8 slide switch outputs (4 above center band, 4 below)
      ...[42, 66, 90, 114, 186, 210, 234, 258].map((y, idx) => ({
        id: `SW${idx + 1}`,
        label: `SW${idx + 1}`,
        dir: 'out' as const,
        x: 158,
        y,
        hasLed: true,
        ledX: 136,
        ledY: y,
        group: 'SW',
      })),
    ],
  },

  // =========================================================================
  // 10: OUTPUT / INPUT LEDS / BUTTONS V1.0
  // =========================================================================
  {
    id: '10',
    code: '10',
    name: 'LEDs / Buttons I/O',
    pcbTitle: 'OUTPUT / INPUT',
    pcbSubtitle: 'LEDS / BUTTONS V1.0',
    ic: '8 LED + 8 PB',
    category: 'io',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'io-buttons',
    description:
      'Eight probe LED inputs on the left (L1–L8) and eight momentary tactile pushbuttons on the right (PB1–PB8).',
    pins: [
      ...[42, 66, 90, 114, 186, 210, 234, 258].map((y, idx) => ({
        id: `L${idx + 1}`,
        label: `L${idx + 1}`,
        dir: 'in' as const,
        x: 24,
        y,
        hasLed: true,
        ledX: 58,
        ledY: y,
        group: 'LED',
      })),
      ...[42, 66, 90, 114, 186, 210, 234, 258].map((y, idx) => ({
        id: `PB${idx + 1}`,
        label: `PB${idx + 1}`,
        dir: 'out' as const,
        x: 158,
        y,
        hasLed: true,
        ledX: 136,
        ledY: y,
        group: 'PB',
      })),
    ],
  },

  // =========================================================================
  // SERIES A — 7 LOGIC GATE MODULES (Exact UAEU IDs from photos!)
  // A1: AND 74HC08 | A2: NAND 74HC00D | A3: OR 74HC32D | A4: NOR 74HC02D
  // A5: XOR 74HC86D | A6: XNOR CD4077B | A7*: NOT 74HC04D
  // =========================================================================
  {
    id: 'A1',
    code: 'A1',
    name: 'AND Gate Module',
    pcbTitle: 'AND Gate Module',
    pcbSubtitle: '74HC08 V1.0',
    ic: '74HC08',
    category: 'gates',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-and',
    description: 'Quad 2-input AND gate (74HC08) with per-input 0/1 slide switches and SMD LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A2',
    code: 'A2',
    name: 'NAND Gate Module',
    pcbTitle: 'NAND Gate Module',
    pcbSubtitle: '74HC00D V1.0',
    ic: '74HC00D',
    category: 'gates',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-nand',
    description: 'Quad 2-input NAND gate (74HC00D) with per-input 0/1 slide switches and SMD LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A3',
    code: 'A3',
    name: 'OR Gate Module',
    pcbTitle: 'OR Gate Module',
    pcbSubtitle: '74HC32D V1.0',
    ic: '74HC32D',
    category: 'gates',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-or',
    description: 'Quad 2-input OR gate (74HC32D) with per-input 0/1 slide switches and SMD LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A4',
    code: 'A4',
    name: 'NOR Gate Module',
    pcbTitle: 'NOR Gate Module',
    pcbSubtitle: '74HC02D V1.0',
    ic: '74HC02D',
    category: 'gates',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-nor',
    description: 'Quad 2-input NOR gate (74HC02D) with per-input 0/1 slide switches and SMD LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A5',
    code: 'A5',
    name: 'XOR Gate Module',
    pcbTitle: 'XOR Gate Module',
    pcbSubtitle: '74HC86D V1.0',
    ic: '74HC86D',
    category: 'gates',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-xor',
    description: 'Quad 2-input Exclusive-OR gate (74HC86D) with per-input 0/1 slide switches and SMD LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A6',
    code: 'A6',
    name: 'XNOR Gate Module',
    pcbTitle: 'XNOR Gate Module',
    pcbSubtitle: 'CD4077B V1.0',
    ic: 'CD4077B',
    category: 'gates',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-xnor',
    description: 'Quad 2-input Exclusive-NOR gate (CD4077B) with per-input 0/1 slide switches and SMD LEDs.',
    pins: makeQuadGatePins(),
  },
  {
    id: 'A7*',
    code: 'A7*',
    name: 'NOT Gate Module',
    pcbTitle: 'NOT Gate Module',
    pcbSubtitle: '74HC04D V1.0',
    ic: '74HC04D',
    category: 'gates',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'hex-not',
    description: 'Hex inverter (74HC04D) with 6 independent NOT gates, 3 above and 3 below the center band.',
    pins: makeHexNotPins(),
  },

  // =========================================================================
  // SERIES B — 8 SEQUENTIAL, ARITHMETIC & TRI-STATE MODULES (Exact UAEU IDs!)
  // B1: D Flip-Flop 74HC74D | B2: JK/T Flip-Flop CD4027B | B3: SR Latch 74HC00D
  // B4: Digital Comparator 74HC85D | B5: 4-Bit Adder CD74HC283E
  // B6: BCD Counter CD74HC190 | B7: 4-Bit Counter CD74HC193 | B10: Buffers 74HC125D
  // =========================================================================
  {
    id: 'B1',
    code: 'B1',
    name: 'D Flip-Flop Module',
    pcbTitle: 'D Flip-Flop Module',
    pcbSubtitle: '74HC74D V1.0',
    ic: '74HC74D',
    category: 'sequential',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'dual-dff',
    description: 'Dual positive-edge D flip-flop (74HC74D) with tactile SET/RST pushbuttons, D switches, and Q//Q outputs.',
    pins: [
      // FF1 (top half)
      { id: '1SET', label: 'SET', dir: 'in', x: 24, y: 40, hasButton: true, buttonX: 54, buttonY: 40, buttonActiveLow: true, hasLed: true, ledX: 78, ledY: 40, group: 'FF1' },
      { id: '1D', label: 'D', dir: 'in', x: 24, y: 66, hasSwitch: true, switchX: 54, switchY: 66, defaultSwitch: 0, hasLed: true, ledX: 78, ledY: 66, group: 'FF1' },
      { id: '1CLK', label: 'CLK', dir: 'in', x: 24, y: 92, hasLed: true, ledX: 78, ledY: 92, group: 'FF1' },
      { id: '1RST', label: 'RST', dir: 'in', x: 24, y: 118, hasButton: true, buttonX: 54, buttonY: 118, buttonActiveLow: true, hasLed: true, ledX: 78, ledY: 118, group: 'FF1' },
      { id: '1Q', label: 'Q', dir: 'out', x: 158, y: 66, hasLed: true, ledX: 138, ledY: 66, group: 'FF1' },
      { id: '1nQ', label: 'Q', dir: 'out', x: 158, y: 94, hasLed: true, ledX: 138, ledY: 94, inverted: true, group: 'FF1' },
      // FF2 (bottom half)
      { id: '2SET', label: 'SET', dir: 'in', x: 24, y: 184, hasButton: true, buttonX: 54, buttonY: 184, buttonActiveLow: true, hasLed: true, ledX: 78, ledY: 184, group: 'FF2' },
      { id: '2D', label: 'D', dir: 'in', x: 24, y: 210, hasSwitch: true, switchX: 54, switchY: 210, defaultSwitch: 0, hasLed: true, ledX: 78, ledY: 210, group: 'FF2' },
      { id: '2CLK', label: 'CLK', dir: 'in', x: 24, y: 236, hasLed: true, ledX: 78, ledY: 236, group: 'FF2' },
      { id: '2RST', label: 'RST', dir: 'in', x: 24, y: 262, hasButton: true, buttonX: 54, buttonY: 262, buttonActiveLow: true, hasLed: true, ledX: 78, ledY: 262, group: 'FF2' },
      { id: '2Q', label: 'Q', dir: 'out', x: 158, y: 210, hasLed: true, ledX: 138, ledY: 210, group: 'FF2' },
      { id: '2nQ', label: 'Q', dir: 'out', x: 158, y: 238, hasLed: true, ledX: 138, ledY: 238, inverted: true, group: 'FF2' },
    ],
  },
  {
    id: 'B2',
    code: 'B2',
    name: 'JK/T Flip-Flop Module',
    pcbTitle: 'JK/T Flip-Flop Module',
    pcbSubtitle: 'CD4027B V1.0',
    ic: 'CD4027B',
    category: 'sequential',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'dual-jkff',
    description: 'Dual positive-edge J-K / T flip-flop (CD4027B) with active-high SET/RST pushbuttons and J/K slide switches.',
    pins: [
      // FF1 (top half)
      { id: '1SET', label: 'SET', dir: 'in', x: 24, y: 38, hasButton: true, buttonX: 52, buttonY: 38, buttonActiveLow: false, hasLed: true, ledX: 74, ledY: 38, group: 'FF1' },
      { id: '1J', label: 'J', dir: 'in', x: 24, y: 60, hasSwitch: true, switchX: 52, switchY: 60, defaultSwitch: 1, hasLed: true, ledX: 74, ledY: 60, group: 'FF1' },
      { id: '1CLK', label: 'CLK', dir: 'in', x: 24, y: 82, hasLed: true, ledX: 74, ledY: 82, group: 'FF1' },
      { id: '1K', label: 'K', dir: 'in', x: 24, y: 104, hasSwitch: true, switchX: 52, switchY: 104, defaultSwitch: 1, hasLed: true, ledX: 74, ledY: 104, group: 'FF1' },
      { id: '1RST', label: 'RST', dir: 'in', x: 24, y: 126, hasButton: true, buttonX: 52, buttonY: 126, buttonActiveLow: false, hasLed: true, ledX: 74, ledY: 126, group: 'FF1' },
      { id: '1Q', label: 'Q', dir: 'out', x: 158, y: 62, hasLed: true, ledX: 138, ledY: 62, group: 'FF1' },
      { id: '1nQ', label: 'Q', dir: 'out', x: 158, y: 104, hasLed: true, ledX: 138, ledY: 104, inverted: true, group: 'FF1' },
      // FF2 (bottom half)
      { id: '2SET', label: 'SET', dir: 'in', x: 24, y: 180, hasButton: true, buttonX: 52, buttonY: 180, buttonActiveLow: false, hasLed: true, ledX: 74, ledY: 180, group: 'FF2' },
      { id: '2J', label: 'J', dir: 'in', x: 24, y: 202, hasSwitch: true, switchX: 52, switchY: 202, defaultSwitch: 1, hasLed: true, ledX: 74, ledY: 202, group: 'FF2' },
      { id: '2CLK', label: 'CLK', dir: 'in', x: 24, y: 224, hasLed: true, ledX: 74, ledY: 224, group: 'FF2' },
      { id: '2K', label: 'K', dir: 'in', x: 24, y: 246, hasSwitch: true, switchX: 52, switchY: 246, defaultSwitch: 1, hasLed: true, ledX: 74, ledY: 246, group: 'FF2' },
      { id: '2RST', label: 'RST', dir: 'in', x: 24, y: 268, hasButton: true, buttonX: 52, buttonY: 268, buttonActiveLow: false, hasLed: true, ledX: 74, ledY: 268, group: 'FF2' },
      { id: '2Q', label: 'Q', dir: 'out', x: 158, y: 204, hasLed: true, ledX: 138, ledY: 204, group: 'FF2' },
      { id: '2nQ', label: 'Q', dir: 'out', x: 158, y: 246, hasLed: true, ledX: 138, ledY: 246, inverted: true, group: 'FF2' },
    ],
  },
  {
    id: 'B3',
    code: 'B3',
    name: 'SR Latch Module',
    pcbTitle: 'SR Latch Module',
    pcbSubtitle: '74HC00D V1.0',
    ic: '74HC00D',
    category: 'sequential',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'dual-srlatch',
    description: 'Dual cross-coupled active-low NAND SR latches (74HC00D) with tactile SET/RST pushbuttons and Q//Q outputs.',
    pins: [
      // SR1 (top half)
      { id: '1SET', label: 'SET', dir: 'in', x: 24, y: 54, hasButton: true, buttonX: 54, buttonY: 54, buttonActiveLow: true, hasLed: true, ledX: 76, ledY: 54, group: 'SR1' },
      { id: '1RST', label: 'RST', dir: 'in', x: 24, y: 104, hasButton: true, buttonX: 54, buttonY: 104, buttonActiveLow: true, hasLed: true, ledX: 76, ledY: 104, group: 'SR1' },
      { id: '1Q', label: 'Q', dir: 'out', x: 158, y: 54, hasLed: true, ledX: 138, ledY: 54, group: 'SR1' },
      { id: '1nQ', label: 'Q', dir: 'out', x: 158, y: 104, hasLed: true, ledX: 138, ledY: 104, inverted: true, group: 'SR1' },
      // SR2 (bottom half)
      { id: '2SET', label: 'SET', dir: 'in', x: 24, y: 196, hasButton: true, buttonX: 54, buttonY: 196, buttonActiveLow: true, hasLed: true, ledX: 76, ledY: 196, group: 'SR2' },
      { id: '2RST', label: 'RST', dir: 'in', x: 24, y: 246, hasButton: true, buttonX: 54, buttonY: 246, buttonActiveLow: true, hasLed: true, ledX: 76, ledY: 246, group: 'SR2' },
      { id: '2Q', label: 'Q', dir: 'out', x: 158, y: 196, hasLed: true, ledX: 138, ledY: 196, group: 'SR2' },
      { id: '2nQ', label: 'Q', dir: 'out', x: 158, y: 246, hasLed: true, ledX: 138, ledY: 246, inverted: true, group: 'SR2' },
    ],
  },
  {
    id: 'B4',
    code: 'B4',
    name: 'Digital Comparator',
    pcbTitle: 'DIGITAL COMPARATOR',
    pcbSubtitle: '74HC85D V1.0',
    ic: '74HC85D',
    category: 'msi',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'comparator-4bit',
    description: '4-bit magnitude comparator (74HC85D) comparing A[3:0] vs B[3:0] with cascade inputs (IA<B, IA=B, IA>B) and outputs (QA>B, QA=B, QA<B).',
    pins: [
      // Top-left: A INPUTS
      ...[46, 70, 94, 118].map((y, i) => ({
        id: `A${i}`,
        label: `A${i}`,
        dir: 'in' as const,
        x: 23,
        y,
        hasSwitch: true,
        switchX: 51,
        switchY: y,
        defaultSwitch: 0 as const,
        hasLed: true,
        ledX: 74,
        ledY: y,
        group: 'A',
      })),
      // Bottom-left: B INPUTS
      ...[186, 210, 234, 258].map((y, i) => ({
        id: `B${i}`,
        label: `B${i}`,
        dir: 'in' as const,
        x: 23,
        y,
        hasSwitch: true,
        switchX: 51,
        switchY: y,
        defaultSwitch: 0 as const,
        hasLed: true,
        ledX: 74,
        ledY: y,
        group: 'B',
      })),
      // Top-right: RESULT OUTPUTS
      { id: 'Q_GT', label: 'QA>B', dir: 'out', x: 158, y: 54, hasLed: true, ledX: 135, ledY: 54, group: 'OUT' },
      { id: 'Q_EQ', label: 'QA=B', dir: 'out', x: 158, y: 82, hasLed: true, ledX: 135, ledY: 82, group: 'OUT' },
      { id: 'Q_LT', label: 'QA<B', dir: 'out', x: 158, y: 110, hasLed: true, ledX: 135, ledY: 110, group: 'OUT' },
      // Bottom-right: CASCADE INPUTS (1 0 orientation on real board!)
      { id: 'I_LT', label: 'IA<B', dir: 'in', x: 158, y: 192, hasSwitch: true, switchX: 130, switchY: 192, switchReversed: true, defaultSwitch: 0, hasLed: true, ledX: 108, ledY: 192, group: 'CASCADE' },
      { id: 'I_EQ', label: 'IA=B', dir: 'in', x: 158, y: 218, hasSwitch: true, switchX: 130, switchY: 218, switchReversed: true, defaultSwitch: 1, hasLed: true, ledX: 108, ledY: 218, group: 'CASCADE' },
      { id: 'I_GT', label: 'IA>B', dir: 'in', x: 158, y: 244, hasSwitch: true, switchX: 130, switchY: 244, switchReversed: true, defaultSwitch: 0, hasLed: true, ledX: 108, ledY: 244, group: 'CASCADE' },
    ],
  },
  {
    id: 'B5',
    code: 'B5',
    name: '4-Bit Adder Module',
    pcbTitle: 'Adder Module',
    pcbSubtitle: '4-Bit CD74HC283E V1.0',
    ic: 'CD74HC283E',
    category: 'msi',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'adder-4bit',
    description: '4-bit binary full adder (CD74HC283E) computing S0–S3 and COUT from A0–A3 + B0–B3 + CIN.',
    pins: [
      // Top-left: A0..A3
      ...[38, 63, 88, 113].map((y, i) => ({
        id: `A${i}`,
        label: `A${i}`,
        dir: 'in' as const,
        x: 23,
        y,
        hasSwitch: true,
        switchX: 50,
        switchY: y,
        defaultSwitch: 0 as const,
        hasLed: true,
        ledX: 72,
        ledY: y,
        group: 'A',
      })),
      // Middle-left: CIN
      { id: 'CIN', label: 'CI', dir: 'in', x: 23, y: 147, hasSwitch: true, switchX: 50, switchY: 147, defaultSwitch: 0, hasLed: true, ledX: 72, ledY: 147, group: 'C' },
      // Bottom-left: B0..B3
      ...[183, 208, 233, 258].map((y, i) => ({
        id: `B${i}`,
        label: `B${i}`,
        dir: 'in' as const,
        x: 23,
        y,
        hasSwitch: true,
        switchX: 50,
        switchY: y,
        defaultSwitch: 0 as const,
        hasLed: true,
        ledX: 72,
        ledY: y,
        group: 'B',
      })),
      // Right: S0..S3 + COUT
      { id: 'S0', label: 'S0', dir: 'out', x: 158, y: 112, hasLed: true, ledX: 136, ledY: 112, group: 'SUM' },
      { id: 'S1', label: 'S1', dir: 'out', x: 158, y: 138, hasLed: true, ledX: 136, ledY: 138, group: 'SUM' },
      { id: 'S2', label: 'S2', dir: 'out', x: 158, y: 164, hasLed: true, ledX: 136, ledY: 164, group: 'SUM' },
      { id: 'S3', label: 'S3', dir: 'out', x: 158, y: 190, hasLed: true, ledX: 136, ledY: 190, group: 'SUM' },
      { id: 'COUT', label: 'CO', dir: 'out', x: 158, y: 222, hasLed: true, ledX: 136, ledY: 222, group: 'SUM' },
    ],
  },
  {
    id: 'B6',
    code: 'B6',
    name: 'BCD Up/Down Counter',
    pcbTitle: 'BCD COUNTER',
    pcbSubtitle: 'CD74HC190 V1.0',
    ic: 'CD74HC190',
    category: 'sequential',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'counter-bcd',
    description: '4-bit up/down BCD decade counter (0–9, CD74HC190) with P0–P3 preset switches, CLK_UP/CLK_DN, LOAD/CLEAR buttons, and TCU/TCD carry outputs.',
    pins: makeCounterPins(),
  },
  {
    id: 'B7',
    code: 'B7',
    name: '4-Bit Up/Down Counter',
    pcbTitle: '4-BIT COUNTER',
    pcbSubtitle: 'CD74HC193 V1.0',
    ic: 'CD74HC193',
    category: 'sequential',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'counter-bin',
    description: '4-bit up/down binary counter (0–F, CD74HC193) with P0–P3 preset switches, CLK_UP/CLK_DN, LOAD/CLEAR buttons, and TCU/TCD carry outputs.',
    pins: makeCounterPins(),
  },
  {
    id: 'B10',
    code: 'B10',
    name: 'Buffers Module',
    pcbTitle: 'Buffers Module',
    pcbSubtitle: '74HC125D V1.0',
    ic: '74HC125D',
    category: 'msi',
    frameColor: 'black',
    powerInEdges: ['left', 'top'],
    powerOutEdges: ['right', 'bottom'],
    symbolKind: 'quad-tristate',
    description: 'Quad tri-state bus buffers (74HC125D) with active-low /EN1–/EN4 enables producing High-Z (Z) when disabled.',
    pins: [
      { id: 'A1', label: 'A1', dir: 'in', x: 24, y: 42, hasSwitch: true, switchX: 54, switchY: 42, defaultSwitch: 0, hasLed: true, ledX: 78, ledY: 42, group: 'G1' },
      { id: 'nEN1', label: 'EN1', dir: 'in', x: 24, y: 66, hasSwitch: true, switchX: 54, switchY: 66, defaultSwitch: 1, inverted: true, hasLed: true, ledX: 78, ledY: 66, group: 'G1' },
      { id: 'Y1', label: 'Y1', dir: 'out', x: 158, y: 48, hasLed: true, ledX: 138, ledY: 48, group: 'G1' },
      { id: 'A2', label: 'A2', dir: 'in', x: 24, y: 94, hasSwitch: true, switchX: 54, switchY: 94, defaultSwitch: 0, hasLed: true, ledX: 78, ledY: 94, group: 'G2' },
      { id: 'nEN2', label: 'EN2', dir: 'in', x: 24, y: 118, hasSwitch: true, switchX: 54, switchY: 118, defaultSwitch: 1, inverted: true, hasLed: true, ledX: 78, ledY: 118, group: 'G2' },
      { id: 'Y2', label: 'Y2', dir: 'out', x: 158, y: 100, hasLed: true, ledX: 138, ledY: 100, group: 'G2' },
      { id: 'A3', label: 'A3', dir: 'in', x: 24, y: 186, hasSwitch: true, switchX: 54, switchY: 186, defaultSwitch: 0, hasLed: true, ledX: 78, ledY: 186, group: 'G3' },
      { id: 'nEN3', label: 'EN3', dir: 'in', x: 24, y: 210, hasSwitch: true, switchX: 54, switchY: 210, defaultSwitch: 1, inverted: true, hasLed: true, ledX: 78, ledY: 210, group: 'G3' },
      { id: 'Y3', label: 'Y3', dir: 'out', x: 158, y: 192, hasLed: true, ledX: 138, ledY: 192, group: 'G3' },
      { id: 'A4', label: 'A4', dir: 'in', x: 24, y: 238, hasSwitch: true, switchX: 54, switchY: 238, defaultSwitch: 0, hasLed: true, ledX: 78, ledY: 238, group: 'G4' },
      { id: 'nEN4', label: 'EN4', dir: 'in', x: 24, y: 262, hasSwitch: true, switchX: 54, switchY: 262, defaultSwitch: 1, inverted: true, hasLed: true, ledX: 78, ledY: 262, group: 'G4' },
      { id: 'Y4', label: 'Y4', dir: 'out', x: 158, y: 244, hasLed: true, ledX: 138, ledY: 244, group: 'G4' },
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
    for (let i = 1; i <= 8; i++) switches[`SW${i}`] = 0;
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
  const defaultButtons: Record<string, boolean> = {};
  if (moduleId === '10') {
    for (let i = 1; i <= 8; i++) defaultButtons[`PB${i}`] = false;
  }
  for (const pin of MODULE_BY_ID[moduleId].pins) {
    if (pin.hasButton) {
      defaultButtons[pin.id] = false;
    }
  }
  return {
    instanceId,
    moduleId,
    col,
    row,
    switches: {
      ...createDefaultSwitches(moduleId),
      ...(overrides?.switches ?? {}),
    },
    buttons: Object.keys(defaultButtons).length > 0 ? { ...defaultButtons, ...(overrides?.buttons ?? {}) } : overrides?.buttons,
    clockHz: moduleId === '0' ? (overrides?.clockHz ?? 2) : undefined,
  };
}
