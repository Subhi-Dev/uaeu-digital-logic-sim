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

describe('UAEU 19-Module Inventory', () => {
  it('contains all 19 expected modules (0, 6, A9, 10, A1-A6, A7*, B1-B7, B10)', () => {
    const ids = MODULE_CATALOG.map((m) => m.id);
    expect(ids).toHaveLength(19);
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
    const notMod = MODULE_CATALOG.find((m) => m.id === 'A7*');
    expect(notMod?.ic).toBe('74HC04D');
    const pwrMod = MODULE_CATALOG.find((m) => m.id === '0');
    expect(pwrMod?.pcbColor).toBe('red');
    expect(pwrMod?.powerOutEdges).toEqual(['top', 'right', 'bottom']);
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
      createPlacedModule('m-top', 'A1', 1, 0), // above Module 0 -> powered via top OUT
      createPlacedModule('m-top-right', 'A2', 2, 0), // right of m-top -> powered
      createPlacedModule('m-right', 'A3', 2, 1), // right of Module 0 -> powered
      createPlacedModule('m-bottom', 'A4', 1, 2), // below Module 0 -> powered
      createPlacedModule('m-left', 'A5', 0, 1), // left of Module 0 -> NOT powered (no left OUT)
      createPlacedModule('m-top-left', 'A6', 0, 0), // left of m-top -> NOT powered (no leftward backfeed)
      createPlacedModule('m-detached', 'B6', 4, 0), // gap -> NOT powered
    ];

    const res = propagateMagneticPower(modules);
    expect(res.poweredModules.has('m-0')).toBe(true);
    expect(res.poweredModules.has('m-top')).toBe(true);
    expect(res.poweredModules.has('m-top-right')).toBe(true);
    expect(res.poweredModules.has('m-right')).toBe(true);
    expect(res.poweredModules.has('m-bottom')).toBe(true);
    expect(res.poweredModules.has('m-left')).toBe(false);
    expect(res.poweredModules.has('m-top-left')).toBe(false);
    expect(res.poweredModules.has('m-detached')).toBe(false);
  });

  it('prevents upward backfeeding from regular modules', () => {
    const modules = [
      createPlacedModule('m-0', '0', 0, 1),
      createPlacedModule('m-r', 'A1', 1, 1), // powered via 0 right
      createPlacedModule('m-above-r', 'A2', 1, 0), // above A1 -> NOT powered (A1 has no top OUT)
    ];
    const res = propagateMagneticPower(modules);
    expect(res.poweredModules.has('m-r')).toBe(true);
    expect(res.poweredModules.has('m-above-r')).toBe(false);
  });

  it('cuts off downstream power and resets sequential counter when Module 0 power switch turns OFF', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 2 }),
        createPlacedModule('m-B6', 'B6', 1, 0),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6', toPin: 'CLK', color: 'yellow' }],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    // Clock 3 times -> count = 3
    for (let i = 0; i < 3; i++) {
      snap = stepClockFullCycle(circuit, snap.runtime);
    }
    expect(snap.pinLevels[pinKey('m-B6', 'Q0')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-B6', 'Q1')]).toBe(1);

    // Cut Module 0 power switch -> B6 loses power, outputs Z, resets internal state
    circuit.modules[0].switches['POWER'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.poweredModules.size).toBe(0);
    expect(snap.pinLevels[pinKey('m-B6', 'Q0')]).toBe('Z');

    // Restore power -> counter starts back at 0
    circuit.modules[0].switches['POWER'] = 1;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.poweredModules.has('m-B6')).toBe(true);
    expect(snap.pinLevels[pinKey('m-B6', 'Q0')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-B6', 'Q1')]).toBe(0);
  });
});

describe('Series-A Gate IC Truth Tables (A1–A6, A7*)', () => {
  const gateExpectations: Array<{ id: ModuleId; table: [0 | 1, 0 | 1, 0 | 1][] }> = [
    { id: 'A1', table: [[0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 1]] }, // AND
    { id: 'A2', table: [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 1]] }, // OR
    { id: 'A3', table: [[0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]] }, // NAND
    { id: 'A4', table: [[0, 0, 1], [0, 1, 0], [1, 0, 0], [1, 1, 0]] }, // NOR
    { id: 'A5', table: [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0]] }, // XOR
    { id: 'A6', table: [[0, 0, 1], [0, 1, 0], [1, 0, 0], [1, 1, 1]] }, // XNOR
  ];

  for (const { id, table } of gateExpectations) {
    it(`verifies full truth table for ${id}`, () => {
      for (const [a, b, expectedY] of table) {
        const circuit = makePoweredSingleCircuit(id, { '1A': a, '1B': b });
        const snap = evaluateCircuit(circuit, createInitialRuntime());
        expect(snap.pinLevels[pinKey('m-dut', '1Y')]).toBe(expectedY);
      }
    });
  }

  it('verifies A7* (74HC04D Hex NOT) for all 6 inverters', () => {
    const circuit = makePoweredSingleCircuit('A7*', {
      '1A': 0,
      '2A': 1,
      '3A': 0,
      '4A': 1,
      '5A': 0,
      '6A': 1,
    });
    const snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-dut', '1Y')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-dut', '2Y')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-dut', '3Y')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-dut', '4Y')]).toBe(0);
    expect(snap.pinLevels[pinKey('m-dut', '5Y')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-dut', '6Y')]).toBe(0);
  });
});

describe('Series-B MSI & Sequential ICs (B1–B7, B10)', () => {
  it('B1 (74HC138D) 3-to-8 active-low decoder decodes all 8 addresses and respects enables', () => {
    for (let addr = 0; addr < 8; addr++) {
      const circuit = makePoweredSingleCircuit('B1', {
        A0: (addr & 1) as 0 | 1,
        A1: ((addr >> 1) & 1) as 0 | 1,
        A2: ((addr >> 2) & 1) as 0 | 1,
        G1: 1,
        nG2A: 0,
        nG2B: 0,
      });
      const snap = evaluateCircuit(circuit, createInitialRuntime());
      for (let i = 0; i < 8; i++) {
        expect(snap.pinLevels[pinKey('m-dut', `nY${i}`)]).toBe(i === addr ? 0 : 1);
      }
    }

    // Disable via G1=0 -> all outputs HIGH (1)
    const disabled = makePoweredSingleCircuit('B1', { G1: 0, nG2A: 0, nG2B: 0, A0: 1 });
    const dSnap = evaluateCircuit(disabled, createInitialRuntime());
    for (let i = 0; i < 8; i++) {
      expect(dSnap.pinLevels[pinKey('m-dut', `nY${i}`)]).toBe(1);
    }
  });

  it('B2 (74HC151D) 8-to-1 multiplexer routes selected channel and obeys active-low strobe /E', () => {
    for (let sel = 0; sel < 8; sel++) {
      const switches: Record<string, 0 | 1> = {
        S0: (sel & 1) as 0 | 1,
        S1: ((sel >> 1) & 1) as 0 | 1,
        S2: ((sel >> 2) & 1) as 0 | 1,
        nE: 0,
      };
      for (let d = 0; d < 8; d++) switches[`D${d}`] = d === sel ? 1 : 0;
      const snap = evaluateCircuit(makePoweredSingleCircuit('B2', switches), createInitialRuntime());
      expect(snap.pinLevels[pinKey('m-dut', 'Y')]).toBe(1);
      expect(snap.pinLevels[pinKey('m-dut', 'nY')]).toBe(0);
    }

    // Strobe disabled (nE=1) -> Y=0, nY=1 regardless of data
    const offSnap = evaluateCircuit(
      makePoweredSingleCircuit('B2', { D0: 1, S0: 0, S1: 0, S2: 0, nE: 1 }),
      createInitialRuntime(),
    );
    expect(offSnap.pinLevels[pinKey('m-dut', 'Y')]).toBe(0);
    expect(offSnap.pinLevels[pinKey('m-dut', 'nY')]).toBe(1);
  });

  it('B3 (74HC283D) 4-bit full adder computes sums and carry-out accurately', () => {
    const cases = [
      { a: 5, b: 3, cin: 0, sum: 8, cout: 0 },
      { a: 15, b: 1, cin: 0, sum: 0, cout: 1 },
      { a: 9, b: 6, cin: 1, sum: 0, cout: 1 },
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
      const snap = evaluateCircuit(makePoweredSingleCircuit('B3', sw), createInitialRuntime());
      const got =
        ((snap.pinLevels[pinKey('m-dut', 'S0')] as number) << 0) |
        ((snap.pinLevels[pinKey('m-dut', 'S1')] as number) << 1) |
        ((snap.pinLevels[pinKey('m-dut', 'S2')] as number) << 2) |
        ((snap.pinLevels[pinKey('m-dut', 'S3')] as number) << 3);
      expect(got).toBe(c.sum);
      expect(snap.pinLevels[pinKey('m-dut', 'COUT')]).toBe(c.cout);
    }
  });

  it('B4 (74HC74D) dual positive-edge D flip-flop latches on rising edge and obeys async /PRE and /CLR', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B4', 'B4', 1, 0, { switches: { '1D': 1, '1nPRE': 1, '1nCLR': 1 } }),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B4', toPin: '1CLK', color: 'yellow' }],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-B4', '1Q')]).toBe(0);

    // Rising edge latches D=1
    snap = stepClockHalfCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B4', '1Q')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-B4', '1nQ')]).toBe(0);

    // Changing D while CLK=1 does not change Q
    circuit.modules[1].switches['1D'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B4', '1Q')]).toBe(1);

    // Falling edge does not latch D=0
    snap = stepClockHalfCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B4', '1Q')]).toBe(1);

    // Next rising edge latches D=0
    snap = stepClockHalfCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B4', '1Q')]).toBe(0);

    // Async /PRE=0 immediately sets Q=1
    circuit.modules[1].switches['1nPRE'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B4', '1Q')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-B4', '1nQ')]).toBe(0);

    // Both /PRE=0 & /CLR=0 sets both Q=1 and nQ=1 (74HC74 datasheet)
    circuit.modules[1].switches['1nCLR'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B4', '1Q')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-B4', '1nQ')]).toBe(1);
  });

  it('B5 (74HC112D) dual negative-edge J-K flip-flop supports hold, set, reset, and toggle', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B5', 'B5', 1, 0, { switches: { '1J': 1, '1K': 1 } }),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B5', toPin: '1nCLK', color: 'yellow' }],
    };

    let snap = evaluateCircuit(circuit, createInitialRuntime()); // CLK=0
    expect(snap.pinLevels[pinKey('m-B5', '1Q')]).toBe(0);

    // Rising edge (0 -> 1): should NOT toggle
    snap = stepClockHalfCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B5', '1Q')]).toBe(0);

    // Falling edge (1 -> 0) with J=1, K=1: toggles 0 -> 1
    snap = stepClockHalfCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B5', '1Q')]).toBe(1);

    // Next full cycle with J=0, K=0: holds 1
    circuit.modules[1].switches['1J'] = 0;
    circuit.modules[1].switches['1K'] = 0;
    snap = stepClockFullCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B5', '1Q')]).toBe(1);

    // Next full cycle with J=0, K=1: resets 1 -> 0
    circuit.modules[1].switches['1K'] = 1;
    snap = stepClockFullCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B5', '1Q')]).toBe(0);

    // Next full cycle with J=1, K=0: sets 0 -> 1
    circuit.modules[1].switches['1J'] = 1;
    circuit.modules[1].switches['1K'] = 0;
    snap = stepClockFullCycle(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-B5', '1Q')]).toBe(1);
  });

  it('B6 (74HC160D) BCD counter counts 0..9, asserts RCO at 9, rolls over 9->0, and supports sync /LOAD & async /CLR', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B6', 'B6', 1, 0),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6', toPin: 'CLK', color: 'yellow' }],
    };

    const readCount = (pinLevels: Record<string, LogicLevel>) =>
      ((pinLevels[pinKey('m-B6', 'Q0')] as number) << 0) |
      ((pinLevels[pinKey('m-B6', 'Q1')] as number) << 1) |
      ((pinLevels[pinKey('m-B6', 'Q2')] as number) << 2) |
      ((pinLevels[pinKey('m-B6', 'Q3')] as number) << 3);

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    const seq: number[] = [readCount(snap.pinLevels)];
    const rcos: LogicLevel[] = [snap.pinLevels[pinKey('m-B6', 'RCO')]];

    for (let i = 0; i < 11; i++) {
      snap = stepClockFullCycle(circuit, snap.runtime);
      seq.push(readCount(snap.pinLevels));
      rcos.push(snap.pinLevels[pinKey('m-B6', 'RCO')]);
    }

    expect(seq).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1]);
    expect(rcos[9]).toBe(1);
    expect(rcos[8]).toBe(0);
    expect(rcos[10]).toBe(0);

    // Sync parallel load of 7 (0111)
    circuit.modules[1].switches['nLOAD'] = 0;
    circuit.modules[1].switches['D0'] = 1;
    circuit.modules[1].switches['D1'] = 1;
    circuit.modules[1].switches['D2'] = 1;
    circuit.modules[1].switches['D3'] = 0;
    snap = stepClockFullCycle(circuit, snap.runtime);
    expect(readCount(snap.pinLevels)).toBe(7);

    // Async clear immediately resets to 0 without clock
    circuit.modules[1].switches['nLOAD'] = 1;
    circuit.modules[1].switches['nCLR'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(readCount(snap.pinLevels)).toBe(0);
  });

  it('B7 (74HC161D) 4-bit binary counter counts 0..15, asserts RCO at 15, and rolls over 15->0', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B7', 'B7', 1, 0),
      ],
      wires: [{ id: 'w1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B7', toPin: 'CLK', color: 'yellow' }],
    };

    const readCount = (pinLevels: Record<string, LogicLevel>) =>
      ((pinLevels[pinKey('m-B7', 'Q0')] as number) << 0) |
      ((pinLevels[pinKey('m-B7', 'Q1')] as number) << 1) |
      ((pinLevels[pinKey('m-B7', 'Q2')] as number) << 2) |
      ((pinLevels[pinKey('m-B7', 'Q3')] as number) << 3);

    let snap = evaluateCircuit(circuit, createInitialRuntime());
    for (let expected = 0; expected <= 15; expected++) {
      expect(readCount(snap.pinLevels)).toBe(expected);
      expect(snap.pinLevels[pinKey('m-B7', 'RCO')]).toBe(expected === 15 ? 1 : 0);
      snap = stepClockFullCycle(circuit, snap.runtime);
    }
    // Rolled over 15 -> 0
    expect(readCount(snap.pinLevels)).toBe(0);
    expect(snap.pinLevels[pinKey('m-B7', 'RCO')]).toBe(0);
  });

  it('B10 (74HC125D) tri-state buffer produces Z when disabled and triggers conflict X when two opposing drivers enable', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-B10', 'B10', 1, 0, {
          switches: { '1A': 1, '1nOE': 1, '2A': 0, '2nOE': 1 },
        }),
        createPlacedModule('m-10', '10', 2, 0),
      ],
      wires: [
        { id: 'w1', fromModule: 'm-B10', fromPin: '1Y', toModule: 'm-10', toPin: 'L0', color: 'yellow' },
        { id: 'w2', fromModule: 'm-B10', fromPin: '2Y', toModule: 'm-10', toPin: 'L0', color: 'blue' },
      ],
    };

    // Both disabled -> bus floats High-Z
    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-10', 'L0')]).toBe('Z');
    expect(snap.conflicts).toHaveLength(0);

    // Enable buffer 1 (1A=1) -> bus is 1
    circuit.modules[1].switches['1nOE'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-10', 'L0')]).toBe(1);
    expect(snap.conflicts).toHaveLength(0);

    // Enable buffer 2 (2A=0) simultaneously -> bus conflict X!
    circuit.modules[1].switches['2nOE'] = 0;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-10', 'L0')]).toBe('X');
    expect(snap.conflicts.length).toBeGreaterThan(0);

    // Disable buffer 1 -> buffer 2 drives 0 cleanly
    circuit.modules[1].switches['1nOE'] = 1;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.pinLevels[pinKey('m-10', 'L0')]).toBe(0);
    expect(snap.conflicts).toHaveLength(0);
  });
});

describe('Wire-Overrides-Switch vs Bus-Conflict Mode', () => {
  it('overrides local slide switch in override mode, and flags bus conflict X in conflict mode', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-A1', 'A1', 1, 0, { switches: { '1A': 0, '1B': 1 } }),
      ],
      wires: [{ id: 'w-vcc', fromModule: 'm-0', fromPin: 'VCC', toModule: 'm-A1', toPin: '1A', color: 'red' }],
    };

    // Override mode: VCC (1) overrides 1A local switch (0) -> 1 AND 1 = 1
    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-A1', '1A')]).toBe(1);
    expect(snap.pinLevels[pinKey('m-A1', '1Y')]).toBe(1);
    expect(snap.conflicts).toHaveLength(0);

    // Conflict mode: VCC (1) conflicts with 1A local switch (0) -> X!
    circuit.conflictMode = 'conflict';
    snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.pinLevels[pinKey('m-A1', '1A')]).toBe('X');
    expect(snap.pinLevels[pinKey('m-A1', '1Y')]).toBe('X');
    expect(snap.conflicts).toHaveLength(1);
  });
});

describe('Bounded 64-Step Feedback Settling & High-Frequency Clock Batching', () => {
  it('detects gated NAND ring oscillation without infinite loop at 64 iterations', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0),
        createPlacedModule('m-A3', 'A3', 1, 0, { switches: { '1B': 0 } }),
      ],
      wires: [{ id: 'w-ring', fromModule: 'm-A3', fromPin: '1Y', toModule: 'm-A3', toPin: '1A', color: 'red' }],
    };

    // With 1B=0, NAND output 1Y is known 1 (stable)
    let snap = evaluateCircuit(circuit, createInitialRuntime());
    expect(snap.oscillating).toBe(false);
    expect(snap.pinLevels[pinKey('m-A3', '1Y')]).toBe(1);

    // Enabling 1B=1 turns it into an active odd-inverter feedback loop: 1 -> 0 -> 1 -> ...
    circuit.modules[1].switches['1B'] = 1;
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(snap.oscillating).toBe(true);
    expect(snap.settleIterations).toBe(MAX_SETTLE_ITERATIONS);
  });

  it('batches 10 kHz clock accurately across a 16ms frame', () => {
    const circuit: CircuitState = {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 10000 }),
        createPlacedModule('m-B7', 'B7', 1, 0),
      ],
      wires: [{ id: 'w-clk', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B7', toPin: 'CLK', color: 'yellow' }],
    };

    const init = evaluateCircuit(circuit, createInitialRuntime());
    // 10 kHz over 0.005s = 50 full cycles = 100 half-cycles -> B7 count = 50 % 16 = 2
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

describe('IMG_4448.mov 2 Hz BCD Counter Sequence & Lab Presets', () => {
  it('reproduces the exact IMG_4448.mov 2 Hz BCD counter sequence (Module 0 -> B6 -> Module 6 counting 00 to 09)', () => {
    const preset = LAB_PRESETS[0];
    expect(preset.id).toBe('img4448-bcd-demo');
    // All 8 board modules placed
    expect(preset.circuit.modules).toHaveLength(8);

    // Clone circuit so test mutations don't leak
    const circuit = deserializeCircuit(serializeCircuit(preset.circuit));
    let snap = evaluateCircuit(circuit, createInitialRuntime());

    // All 8 modules must be magnetically powered via Module 0
    expect(snap.poweredModules.size).toBe(8);
    expect(snap.conflicts).toHaveLength(0);

    const observed: string[] = [];
    const readDisplay = () => {
      const d = snap.displays['m-6'];
      return `${d.tensDigit}${d.onesDigit}`;
    };

    observed.push(readDisplay());

    // Advance 5.5 seconds at 2 Hz in 0.5s full-cycle increments (11 full cycles: 00 -> 01..09 -> 00 -> 01)
    for (let step = 0; step < 11; step++) {
      const res = advanceSimulationTime(circuit, snap.runtime, 0.5, preset.defaultTracePins);
      snap = res.snapshot;
      expect(res.halfCyclesExecuted).toBe(2);
      observed.push(readDisplay());
    }

    expect(observed).toEqual(['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '00', '01']);

    // Pressing A9 P0 asynchronously clears B6 back to 00
    const a9 = circuit.modules.find((m) => m.instanceId === 'm-A9')!;
    a9.buttons = { P0: true, P1: false };
    snap = evaluateCircuit(circuit, snap.runtime);
    expect(readDisplay()).toBe('00');
  });

  it('verifies Preset 2 cascaded 00-99 BCD counter rolls over 09 -> 10', () => {
    const preset = LAB_PRESETS[1];
    const circuit = deserializeCircuit(serializeCircuit(preset.circuit));
    let snap = evaluateCircuit(circuit, createInitialRuntime());

    for (let i = 0; i < 10; i++) {
      snap = stepClockFullCycle(circuit, snap.runtime);
    }
    const d = snap.displays['m-6'];
    expect(`${d.tensDigit}${d.onesDigit}`).toBe('10');
  });

  it('verifies all 5 presets evaluate with zero conflicts and zero oscillation', () => {
    expect(LAB_PRESETS).toHaveLength(5);
    for (const preset of LAB_PRESETS) {
      const snap = evaluateCircuit(preset.circuit, createInitialRuntime());
      expect(snap.conflicts).toHaveLength(0);
      expect(snap.oscillating).toBe(false);
      expect(snap.poweredModules.size).toBe(preset.circuit.modules.length);
    }
  });
});
