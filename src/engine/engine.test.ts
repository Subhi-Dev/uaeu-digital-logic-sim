import { describe, expect, it } from 'vitest';
import {
  advanceSimulationTime,
  createInitialRuntime,
  createPlacedModule,
  deserializeCircuit,
  evaluateCircuit,
  LAB_PRESETS,
  MAX_SETTLE_ITERATIONS,
  MODULE_CATALOG,
  pinKey,
  propagateMagneticPower,
  resolveBus,
  serializeCircuit,
  stepClockFullCycle,
  stepClockHalfCycle,
  type CircuitState,
  type LogicLevel,
  type ModuleId,
} from './index';

function makePoweredSingleCircuit(
  moduleId: ModuleId,
  switches?: Record<string, 0 | 1>,
  conflictMode: 'override' | 'conflict' = 'override',
): CircuitState {
  return {
    conflictMode,
    modules: [
      createPlacedModule('m-0', '0', 0, 0, { clockHz: 2 }),
      createPlacedModule('m-dut', moduleId, 1, 0, { switches }),
    ],
    wires: [],
  };
}

describe('UAEU 19-Module Exact Physical Inventory', () => {
  it('contains all 19 physical kit modules with exact IC part numbers from the photos', () => {
    const ids = MODULE_CATALOG.map((m) => m.id);
    expect(ids).toEqual([
      '0',
      '6',
      'A9',
      '10',
      'A1',
      'A2',
      'A3',
      'A4',
      'A5',
      'A6',
      'A7*',
      'B1',
      'B2',
      'B3',
      'B4',
      'B5',
      'B6',
      'B7',
      'B10',
    ]);
    const byId = Object.fromEntries(MODULE_CATALOG.map((m) => [m.id, m]));
    expect(byId['0'].frameColor).toBe('red');
    expect(byId['6'].ic).toBe('CD4511B');
    expect(byId['A1'].ic).toBe('74HC08');
    expect(byId['A2'].ic).toBe('74HC00D');
    expect(byId['A3'].ic).toBe('74HC32D');
    expect(byId['A4'].ic).toBe('74HC02D');
    expect(byId['A5'].ic).toBe('74HC86D');
    expect(byId['A6'].ic).toBe('CD4077B');
    expect(byId['A7*'].ic).toBe('74HC04D');
    expect(byId['B1'].ic).toBe('74HC74D');
    expect(byId['B2'].ic).toBe('CD4027B');
    expect(byId['B3'].ic).toBe('74HC00D');
    expect(byId['B4'].ic).toBe('74HC85D');
    expect(byId['B5'].ic).toBe('CD74HC283E');
    expect(byId['B6'].ic).toBe('CD74HC190');
    expect(byId['B7'].ic).toBe('CD74HC193');
    expect(byId['B10'].ic).toBe('74HC125D');
  });
});

describe('4-Value Logic Bus Resolution', () => {
  it('resolves Z, 0, 1, and conflict X correctly', () => {
    expect(resolveBus([])).toBe('Z');
    expect(resolveBus(['Z', 'Z'])).toBe('Z');
    expect(resolveBus(['Z', 1, 'Z'])).toBe(1);
    expect(resolveBus([0, 0, 'Z'])).toBe(0);
    expect(resolveBus([0, 1])).toBe('X');
    expect(resolveBus([1, 'X'])).toBe('X');
  });
});

describe('Magnetic Edge Power Propagation (BFS)', () => {
  it('propagates from Module 0 OUT (top/right/bottom) and standard OUT (right/bottom) only', () => {
    const modules = [
      createPlacedModule('m-0', '0', 1, 1),
      createPlacedModule('m-top', 'A1', 1, 0),
      createPlacedModule('m-top-right', 'A2', 2, 0),
      createPlacedModule('m-right', 'A3', 2, 1),
      createPlacedModule('m-bottom', 'A4', 1, 2),
      createPlacedModule('m-left', 'A5', 0, 1),
      createPlacedModule('m-detached', 'B6', 4, 0),
    ];

    const res = propagateMagneticPower(modules);
    expect(res.poweredModules.has('m-0')).toBe(true);
    expect(res.poweredModules.has('m-top')).toBe(true);
    expect(res.poweredModules.has('m-top-right')).toBe(true);
    expect(res.poweredModules.has('m-right')).toBe(true);
    expect(res.poweredModules.has('m-bottom')).toBe(true);
    expect(res.poweredModules.has('m-left')).toBe(false);
    expect(res.poweredModules.has('m-detached')).toBe(false);
  });

  it('cuts off downstream power and resets B6 counter when Module 0 POWER turns OFF', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 2 }),
        createPlacedModule('m-B6', 'B6', 0, 1),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6', toPin: 'CLK_UP', color: 'green' }],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    for (let i = 0; i < 3; i++) snap = stepClockFullCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B6', 'Q0')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-B6', 'Q1')]).toBe(1);

    circuit.modules[0].switches['POWER'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.poweredModules.size).toBe(0);
    expect(snap.pinLevels[pinKey('m-B6', 'Q0')]).toBe('Z');

    circuit.modules[0].switches['POWER'] = 1;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.poweredModules.has('m-B6')).toBe(true);
    expect(snap.pinLevels[pinKey('m-B6', 'Q0')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-B6', 'Q1')]).toBe(0);
  });
});

describe('Series-A Gate IC Truth Tables (A1–A6, A7*)', () => {
  const gateExpectations: Array<{ id: ModuleId; table: [0 | 1, 0 | 1, 0 | 1][] }> = [
    { id: 'A1', table: [[0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 1]] }, // AND (74HC08)
    { id: 'A2', table: [[0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]] }, // NAND (74HC00D)
    { id: 'A3', table: [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 1]] }, // OR (74HC32D)
    { id: 'A4', table: [[0, 0, 1], [0, 1, 0], [1, 0, 0], [1, 1, 0]] }, // NOR (74HC02D)
    { id: 'A5', table: [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0]] }, // XOR (74HC86D)
    { id: 'A6', table: [[0, 0, 1], [0, 1, 0], [1, 0, 0], [1, 1, 1]] }, // XNOR (CD4077B)
  ];

  for (const { id, table } of gateExpectations) {
    it(`verifies full truth table for ${id}`, () => {
      for (const [a, b, expectedY] of table) {
        const circuit = makePoweredSingleCircuit(id, { A1: a, B1: b });
        const snap = evaluateCircuit(circuit, createInitialRuntime());
        expect(snap.pinLevels[pinKey('m-dut', 'Y1')]).toBe(expectedY);
      }
    });
  }

  it('verifies A7* (74HC04D Hex NOT) for all 6 inverters', () => {
    const circuit = makePoweredSingleCircuit('A7*', { A1: 0, A2: 1, A3: 0, A4: 1, A5: 0, A6: 1 });
    const snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-dut', 'Y1')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-dut', 'Y2')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-dut', 'Y3')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-dut', 'Y4')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-dut', 'Y5')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-dut', 'Y6')]).toBe(0);
  });
});

describe('Series-B Sequential, Arithmetic & Tri-State Modules (B1–B7, B10)', () => {
  it('B1 (74HC74D) dual positive-edge D flip-flop latches on rising edge and obeys active-low SET/RST', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B1', 'B1', 1, 0, { switches: { '1D': 1 } }),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B1', toPin: '1CLK', color: 'green' }],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-B1', '1Q')]).toBe(0);

    // Rising edge latches D=1
    snap = stepClockHalfCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B1', '1Q')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-B1', '1nQ')]).toBe(0);

    // Press RST pushbutton -> immediately resets Q=0
    circuit.modules[1].buttons = { ...(circuit.modules[1].buttons ?? {}), '1RST': true };
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B1', '1Q')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-B1', '1nQ')]).toBe(1);
  });

  it('B2 (CD4027B) dual positive-edge JK flip-flop supports toggle, hold, reset, set, and active-high SET/RST', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B2', 'B2', 1, 0, { switches: { '1J': 1, '1K': 1 } }),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B2', toPin: '1CLK', color: 'green' }],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-B2', '1Q')]).toBe(0);

    // Rising edge with J=1, K=1 toggles 0 -> 1
    snap = stepClockFullCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B2', '1Q')]).toBe(1);

    // J=0, K=0 holds 1
    circuit.modules[1].switches['1J'] = 0;
    circuit.modules[1].switches['1K'] = 0;
    snap = stepClockFullCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B2', '1Q')]).toBe(1);

    // J=0, K=1 resets to 0
    circuit.modules[1].switches['1K'] = 1;
    snap = stepClockFullCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B2', '1Q')]).toBe(0);

    // Active-high SET button immediately sets Q=1
    circuit.modules[1].buttons = { ...(circuit.modules[1].buttons ?? {}), '1SET': true };
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B2', '1Q')]).toBe(1);
  });

  it('B3 (74HC00D) dual active-low SR latch sets, holds, and resets properly', () => {
    const circuit = makePoweredSingleCircuit('B3');
    let snap = evaluateCircuit(circuit, createInitialRuntime());

    // Press SET (active-low -> 0) -> Q=1, nQ=0
    circuit.modules[1].buttons = { ...(circuit.modules[1].buttons ?? {}), '1SET': true };
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-dut', '1Q')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-dut', '1nQ')]).toBe(0);

    // Release SET -> holds Q=1
    circuit.modules[1].buttons['1SET'] = false;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-dut', '1Q')]).toBe(1);

    // Press RST -> Q=0, nQ=1
    circuit.modules[1].buttons['1RST'] = true;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-dut', '1Q')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-dut', '1nQ')]).toBe(1);
  });

  it('B4 (74HC85D) 4-bit digital comparator evaluates A>B, A=B, A<B and cascade inputs', () => {
    // A = 7 (0111), B = 5 (0101) => QA>B = 1
    let snap = evaluateCircuit(
      makePoweredSingleCircuit('B4', { A0: 1, A1: 1, A2: 1, A3: 0, B0: 1, B1: 0, B2: 1, B3: 0 }),
      createInitialRuntime(),
    );
    expect(snap.pinLevels[pinKey('m-dut', 'Q_GT')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-dut', 'Q_EQ')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-dut', 'Q_LT')]).toBe(0);

    // A = 5, B = 5 with default I_EQ=1 => QA=B = 1
    snap = evaluateCircuit(
      makePoweredSingleCircuit('B4', { A0: 1, A1: 0, A2: 1, A3: 0, B0: 1, B1: 0, B2: 1, B3: 0, I_EQ: 1 }),
      createInitialRuntime(),
    );
    expect(snap.pinLevels[pinKey('m-dut', 'Q_EQ')]).toBe(1);

    // A = 2, B = 9 => QA<B = 1
    snap = evaluateCircuit(
      makePoweredSingleCircuit('B4', { A0: 0, A1: 1, A2: 0, A3: 0, B0: 1, B1: 0, B2: 0, B3: 1 }),
      createInitialRuntime(),
    );
    expect(snap.pinLevels[pinKey('m-dut', 'Q_LT')]).toBe(1);
  });

  it('B5 (CD74HC283E) 4-bit full adder computes sums and carry-out accurately', () => {
    const cases = [
      { a: 5, b: 3, cin: 0, sum: 8, cout: 0 },
      { a: 15, b: 1, cin: 0, sum: 0, cout: 1 },
      { a: 15, b: 15, cin: 1, sum: 15, cout: 1 },
    ];
    for (const c of cases) {
      const sw: Record<string, 0 | 1> = {
        A0: (c.a & 1) as 0 | 1,
        A1: ((c.a >> 1) & 1) as 0 | 1,
        A2: ((c.a >> 2) & 1) as 0 | 1,
        A3: ((c.a >> 3) & 1) as 0 | 1,
        B0: (c.b & 1) as 0 | 1,
        B1: ((c.b >> 1) & 1) as 0 | 1,
        B2: ((c.b >> 2) & 1) as 0 | 1,
        B3: ((c.b >> 3) & 1) as 0 | 1,
        CIN: c.cin as 0 | 1,
      };
      const snap = evaluateCircuit(makePoweredSingleCircuit('B5', sw), createInitialRuntime());
      const got =
        ((snap.pinLevels[pinKey('m-dut', 'S0')] as number) << 0) |
        ((snap.pinLevels[pinKey('m-dut', 'S1')] as number) << 1) |
        ((snap.pinLevels[pinKey('m-dut', 'S2')] as number) << 2) |
        ((snap.pinLevels[pinKey('m-dut', 'S3')] as number) << 3);
      expect(got).toBe(c.sum);
      expect(snap.pinLevels[pinKey('m-dut', 'COUT')]).toBe(c.cout);
    }
  });

  it('B6 (CD74HC190) BCD up/down counter counts 0..9, rolls over, loads preset, and clears', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B6', 'B6', 1, 0),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6', toPin: 'CLK_UP', color: 'green' }],
    };

    const readCount = (pinLevels: Record<string, LogicLevel>) =>
      ((pinLevels[pinKey('m-B6', 'Q0')] as number) << 0) |
      ((pinLevels[pinKey('m-B6', 'Q1')] as number) << 1) |
      ((pinLevels[pinKey('m-B6', 'Q2')] as number) << 2) |
      ((pinLevels[pinKey('m-B6', 'Q3')] as number) << 3);

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    const seq = [readCount(snap.pinLevels)];
    for (let i = 0; i < 10; i++) {
      snap = stepClockFullCycle(circuit, snap.runtime);
      seq.push(readCount(snap.pinLevels));
    }
    expect(seq).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);

    // Load preset 6 (0110)
    circuit.modules[1].switches = { P0: 0, P1: 1, P2: 1, P3: 0 };
    circuit.modules[1].buttons = { LOAD: true, CLEAR: false };
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(readCount(snap.pinLevels)).toBe(6);

    // Clear resets to 0
    circuit.modules[1].buttons = { LOAD: false, CLEAR: true };
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(readCount(snap.pinLevels)).toBe(0);
  });

  it('B7 (CD74HC193) 4-bit binary counter counts 0..15 up and rolls over 15->0 with TCU', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B7', 'B7', 1, 0),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B7', toPin: 'CLK_UP', color: 'green' }],
    };

    const readCount = (pinLevels: Record<string, LogicLevel>) =>
      ((pinLevels[pinKey('m-B7', 'Q0')] as number) << 0) |
      ((pinLevels[pinKey('m-B7', 'Q1')] as number) << 1) |
      ((pinLevels[pinKey('m-B7', 'Q2')] as number) << 2) |
      ((pinLevels[pinKey('m-B7', 'Q3')] as number) << 3);

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    for (let expected = 0; expected <= 15; expected++) {
      expect(readCount(snap.pinLevels)).toBe(expected);
      expect(snap.pinLevels[pinKey('m-B7', 'TCU')]).toBe(expected === 15 ? 1 : 0);
      snap = stepClockFullCycle(circuit, snap.runtime);
    }
    expect(readCount(snap.pinLevels)).toBe(0);
  });

  it('B10 (74HC125D) tri-state buffer produces Z when disabled and conflict X when two opposing drivers enable', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B10', 'B10', 1, 0, { switches: { A1: 1, nEN1: 1, A2: 0, nEN2: 1 } }),
        createPlacedModule('m-A9', 'A9', 2, 0),
      ],
      wires: [
        { id: 'w1', fromModule: 'm-B10', fromPin: 'Y1', toModule: 'm-A9', toPin: 'L1', color: 'yellow' },
        { id: 'w2', fromModule: 'm-B10', fromPin: 'Y2', toModule: 'm-A9', toPin: 'L1', color: 'blue' },
      ],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-A9', 'L1')]).toBe('Z');
    expect(snap.conflicts).toHaveLength(0);

    circuit.modules[1].switches['nEN1'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-A9', 'L1')]).toBe(1);

    circuit.modules[1].switches['nEN2'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-A9', 'L1')]).toBe('X');
    expect(snap.conflicts.length).toBeGreaterThan(0);
  });
});

describe('Wire-Overrides-Switch vs Bus-Conflict Mode', () => {
  it('overrides local switch in override mode and flags bus conflict X in conflict mode', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-A1', 'A1', 1, 0, { switches: { A1: 0, B1: 1 } }),
      ],
      wires: [{ id: 'w-vcc', fromModule: 'm-0', fromPin: 'VCC1', toModule: 'm-A1', toPin: 'A1', color: 'red' }],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-A1', 'A1')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-A1', 'Y1')]).toBe(1);
    expect(snap.conflicts).toHaveLength(0);

    circuit.conflictMode = 'conflict';
    snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-A1', 'A1')]).toBe('X');
    expect(snap.pinLevels[pinKey('m-A1', 'Y1')]).toBe('X');
    expect(snap.conflicts).toHaveLength(1);
  });
});

describe('Bounded 64-Step Feedback Settling & High-Frequency Clock Batching', () => {
  it('detects gated NAND (A2) ring oscillation at 64 iterations', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-A2', 'A2', 1, 0, { switches: { B1: 0 } }),
      ],
      wires: [{ id: 'w-ring', fromModule: 'm-A2', fromPin: 'Y1', toModule: 'm-A2', toPin: 'A1', color: 'red' }],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.oscillating).toBe(false);
    expect(snap.pinLevels[pinKey('m-A2', 'Y1')]).toBe(1);

    circuit.modules[1].switches['B1'] = 1;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.oscillating).toBe(true);
    expect(snap.settleIterations).toBe(MAX_SETTLE_ITERATIONS);
  });

  it('batches 10 kHz clock accurately across a frame', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 10000 }),
        createPlacedModule('m-B7', 'B7', 1, 0),
      ],
      wires: [{ id: 'w-clk', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B7', toPin: 'CLK_UP', color: 'green' }],
    };

    const init = evaluateCircuit(circuit, createInitialRuntime());
    const { snapshot, halfCyclesExecuted } = advanceSimulationTime(circuit, init.runtime, 0.005, ['m-0:CLK', 'm-B7:Q0']);
    expect(halfCyclesExecuted).toBe(100);
    const count =
      ((snapshot.pinLevels[pinKey('m-B7', 'Q0')] as number) << 0) |
      ((snapshot.pinLevels[pinKey('m-B7', 'Q1')] as number) << 1) |
      ((snapshot.pinLevels[pinKey('m-B7', 'Q2')] as number) << 2) |
      ((snapshot.pinLevels[pinKey('m-B7', 'Q3')] as number) << 3);
    expect(count).toBe(50 % 16);
  });
});

describe('IMG_4448.mov 2 Hz BCD Counter Sequence & All 5 Presets', () => {
  it('reproduces exact IMG_4448.mov 8-module board counting 00 to 09 at 2 Hz', () => {
    const preset = LAB_PRESETS[0];
    expect(preset.circuit.modules.map((m) => m.moduleId)).toEqual(['0', '6', 'B7', '10', 'B5', 'B6', 'A5', 'A2']);

    const circuit = deserializeCircuit(serializeCircuit(preset.circuit));
    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.poweredModules.size).toBe(8);
    expect(snap.conflicts).toHaveLength(0);

    const readDisplay = () => `${snap.displays['m-6'].tensDigit}${snap.displays['m-6'].onesDigit}`;
    const observed = [readDisplay()];

    for (let step = 0; step < 11; step++) {
      const res = advanceSimulationTime(circuit, snap.runtime, 0.5, preset.defaultTracePins);
      snap = res.snapshot;
      observed.push(readDisplay());
    }
    expect(observed).toEqual(['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '00', '01']);
  });

  it('verifies all 5 presets evaluate with zero conflicts, zero oscillation, and 100% power', () => {
    expect(LAB_PRESETS).toHaveLength(5);
    for (const preset of LAB_PRESETS) {
      const snap = evaluateCircuit(preset.circuit, createInitialRuntime());
      expect(snap.conflicts).toHaveLength(0);
      expect(snap.oscillating).toBe(false);
      expect(snap.poweredModules.size).toBe(preset.circuit.modules.length);
    }
  });
});
