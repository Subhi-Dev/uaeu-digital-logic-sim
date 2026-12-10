import { createPlacedModule } from './modules';
import type { CircuitState } from './types';

export interface LabPreset {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  circuit: CircuitState;
  defaultTracePins: string[];
}

export const LAB_PRESETS: LabPreset[] = [
  {
    id: 'img4448-bcd-demo',
    name: '1. 2 Hz BCD Counter (Lab Demo)',
    subtitle: 'Exact 8-module board · 0 → B6 → 6 counting 00–09',
    description:
      'Exact physical board setup from the UAEU lab demo: Row 0 has 0, 6, B7, 10, B5; Row 1 has B6, A5, A2. Green lead clocks B6 CLK_UP at 2 Hz; 4 yellow leads drive Module 6 Ones digit (A1–D1) from 00 to 09.',
    circuit: {
      conflictMode: 'override',
      modules: [
        // Row 0: Exact 5 modules from photo 4717.jpg & vid_02.jpg
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 2 }),
        createPlacedModule('m-6', '6', 1, 0),
        createPlacedModule('m-B7', 'B7', 2, 0),
        createPlacedModule('m-10', '10', 3, 0),
        createPlacedModule('m-B5', 'B5', 4, 0),
        // Row 1: Exact 3 modules from photo 4717.jpg & vid_02.jpg
        createPlacedModule('m-B6', 'B6', 0, 1),
        createPlacedModule('m-A5', 'A5', 1, 1),
        createPlacedModule('m-A2', 'A2', 2, 1),
      ],
      wires: [
        // Green lead: Module 0 CLK Out -> B6 CLK_UP
        { id: 'w-clk', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6', toPin: 'CLK_UP', color: 'green' },
        // 4 Yellow leads: B6 Q0..Q3 -> Module 6 A1..D1 (Ones digit)
        { id: 'w-q0-a1', fromModule: 'm-B6', fromPin: 'Q0', toModule: 'm-6', toPin: 'A1', color: 'yellow' },
        { id: 'w-q1-b1', fromModule: 'm-B6', fromPin: 'Q1', toModule: 'm-6', toPin: 'B1', color: 'yellow' },
        { id: 'w-q2-c1', fromModule: 'm-B6', fromPin: 'Q2', toModule: 'm-6', toPin: 'C1', color: 'yellow' },
        { id: 'w-q3-d1', fromModule: 'm-B6', fromPin: 'Q3', toModule: 'm-6', toPin: 'D1', color: 'yellow' },
      ],
    },
    defaultTracePins: ['m-0:CLK', 'm-B6:Q0', 'm-B6:Q1', 'm-B6:Q2', 'm-B6:Q3', 'm-B6:TCU'],
  },
  {
    id: 'cascaded-bcd-00-99',
    name: '2. Cascaded 00–99 BCD Counter',
    subtitle: 'Two B6 decade counters linked via TCU carry into Module 6',
    description:
      'Two B6 (CD74HC190) BCD counters cascade via Ones TCU → Tens CLK_UP, counting 00 through 99 on Module 6 at 10 Hz.',
    circuit: {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 10 }),
        createPlacedModule('m-6', '6', 1, 0),
        createPlacedModule('m-B6-ones', 'B6', 0, 1),
        createPlacedModule('m-B6-tens', 'B6', 1, 1),
      ],
      wires: [
        { id: 'w-clk', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6-ones', toPin: 'CLK_UP', color: 'green' },
        { id: 'w-carry', fromModule: 'm-B6-ones', fromPin: 'TCU', toModule: 'm-B6-tens', toPin: 'CLK_UP', color: 'blue' },
        { id: 'w-o0', fromModule: 'm-B6-ones', fromPin: 'Q0', toModule: 'm-6', toPin: 'A1', color: 'yellow' },
        { id: 'w-o1', fromModule: 'm-B6-ones', fromPin: 'Q1', toModule: 'm-6', toPin: 'B1', color: 'yellow' },
        { id: 'w-o2', fromModule: 'm-B6-ones', fromPin: 'Q2', toModule: 'm-6', toPin: 'C1', color: 'yellow' },
        { id: 'w-o3', fromModule: 'm-B6-ones', fromPin: 'Q3', toModule: 'm-6', toPin: 'D1', color: 'yellow' },
        { id: 'w-t0', fromModule: 'm-B6-tens', fromPin: 'Q0', toModule: 'm-6', toPin: 'A2', color: 'blue' },
        { id: 'w-t1', fromModule: 'm-B6-tens', fromPin: 'Q1', toModule: 'm-6', toPin: 'B2', color: 'blue' },
        { id: 'w-t2', fromModule: 'm-B6-tens', fromPin: 'Q2', toModule: 'm-6', toPin: 'C2', color: 'blue' },
        { id: 'w-t3', fromModule: 'm-B6-tens', fromPin: 'Q3', toModule: 'm-6', toPin: 'D2', color: 'blue' },
      ],
    },
    defaultTracePins: ['m-0:CLK', 'm-B6-ones:Q0', 'm-B6-ones:TCU', 'm-B6-tens:Q0', 'm-B6-tens:Q1'],
  },
  {
    id: 'adder-4bit-lab',
    name: '3. 4-Bit Binary Adder Lab',
    subtitle: 'B5 (CD74HC283E) + Module 6 + A9 LEDs',
    description:
      'Add two 4-bit numbers on B5 (A = 5, B = 3 by default), displaying the sum on Module 6 and carry-out on A9 LED L1.',
    circuit: {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 1 }),
        createPlacedModule('m-B5', 'B5', 1, 0, {
          switches: { A0: 1, A1: 0, A2: 1, A3: 0, B0: 1, B1: 1, B2: 0, B3: 0, CIN: 0 },
        }),
        createPlacedModule('m-6', '6', 2, 0),
        createPlacedModule('m-A9', 'A9', 3, 0),
      ],
      wires: [
        { id: 'w-s0', fromModule: 'm-B5', fromPin: 'S0', toModule: 'm-6', toPin: 'A1', color: 'yellow' },
        { id: 'w-s1', fromModule: 'm-B5', fromPin: 'S1', toModule: 'm-6', toPin: 'B1', color: 'yellow' },
        { id: 'w-s2', fromModule: 'm-B5', fromPin: 'S2', toModule: 'm-6', toPin: 'C1', color: 'yellow' },
        { id: 'w-s3', fromModule: 'm-B5', fromPin: 'S3', toModule: 'm-6', toPin: 'D1', color: 'yellow' },
        { id: 'w-co', fromModule: 'm-B5', fromPin: 'COUT', toModule: 'm-6', toPin: 'A2', color: 'red' },
        { id: 'w-co-led', fromModule: 'm-B5', fromPin: 'COUT', toModule: 'm-A9', toPin: 'L1', color: 'green' },
      ],
    },
    defaultTracePins: ['m-B5:S0', 'm-B5:S1', 'm-B5:S2', 'm-B5:S3', 'm-B5:COUT'],
  },
  {
    id: 'tristate-bus-lab',
    name: '4. Tri-State Bus & Conflict Lab',
    subtitle: 'B10 (74HC125D) shared bus arbitration & X contention',
    description:
      'Buffers 1 and 2 on B10 share a bus wired to A9 LED L1. Enable one /EN at a time, disable both for High-Z (Z), or enable both with opposite inputs for conflict (X).',
    circuit: {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 1 }),
        createPlacedModule('m-B10', 'B10', 1, 0, { switches: { A1: 1, nEN1: 0, A2: 0, nEN2: 1 } }),
        createPlacedModule('m-A9', 'A9', 2, 0),
      ],
      wires: [
        { id: 'w-bus1', fromModule: 'm-B10', fromPin: 'Y1', toModule: 'm-A9', toPin: 'L1', color: 'yellow' },
        { id: 'w-bus2', fromModule: 'm-B10', fromPin: 'Y2', toModule: 'm-A9', toPin: 'L1', color: 'blue' },
      ],
    },
    defaultTracePins: ['m-B10:nEN1', 'm-B10:nEN2', 'm-B10:Y1', 'm-A9:L1'],
  },
  {
    id: 'comparator-counter-lab',
    name: '5. Counter vs Comparator Lab',
    subtitle: 'B6 counter compared live against B = 5 on B4 (74HC85D)',
    description:
      'B6 counts 0–9 at 2 Hz and feeds A0–A3 of B4 (74HC85D Digital Comparator) with B fixed at 5 (0101), lighting QA<B, QA=B, and QA>B live.',
    circuit: {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 2 }),
        createPlacedModule('m-6', '6', 1, 0),
        createPlacedModule('m-B6', 'B6', 0, 1),
        createPlacedModule('m-B4', 'B4', 1, 1, { switches: { B0: 1, B1: 0, B2: 1, B3: 0, I_EQ: 1 } }),
        createPlacedModule('m-A9', 'A9', 2, 1),
      ],
      wires: [
        { id: 'w-clk', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6', toPin: 'CLK_UP', color: 'green' },
        { id: 'w-q0', fromModule: 'm-B6', fromPin: 'Q0', toModule: 'm-B4', toPin: 'A0', color: 'yellow' },
        { id: 'w-q1', fromModule: 'm-B6', fromPin: 'Q1', toModule: 'm-B4', toPin: 'A1', color: 'yellow' },
        { id: 'w-q2', fromModule: 'm-B6', fromPin: 'Q2', toModule: 'm-B4', toPin: 'A2', color: 'yellow' },
        { id: 'w-q3', fromModule: 'm-B6', fromPin: 'Q3', toModule: 'm-B4', toPin: 'A3', color: 'yellow' },
        { id: 'w-d0', fromModule: 'm-B6', fromPin: 'Q0', toModule: 'm-6', toPin: 'A1', color: 'blue' },
        { id: 'w-d1', fromModule: 'm-B6', fromPin: 'Q1', toModule: 'm-6', toPin: 'B1', color: 'blue' },
        { id: 'w-d2', fromModule: 'm-B6', fromPin: 'Q2', toModule: 'm-6', toPin: 'C1', color: 'blue' },
        { id: 'w-d3', fromModule: 'm-B6', fromPin: 'Q3', toModule: 'm-6', toPin: 'D1', color: 'blue' },
        { id: 'w-gt', fromModule: 'm-B4', fromPin: 'Q_GT', toModule: 'm-A9', toPin: 'L1', color: 'red' },
        { id: 'w-eq', fromModule: 'm-B4', fromPin: 'Q_EQ', toModule: 'm-A9', toPin: 'L2', color: 'green' },
        { id: 'w-lt', fromModule: 'm-B4', fromPin: 'Q_LT', toModule: 'm-A9', toPin: 'L3', color: 'blue' },
      ],
    },
    defaultTracePins: ['m-0:CLK', 'm-B4:Q_LT', 'm-B4:Q_EQ', 'm-B4:Q_GT'],
  },
];
