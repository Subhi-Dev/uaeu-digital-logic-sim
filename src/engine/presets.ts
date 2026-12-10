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
    name: '1. IMG_4448.mov — 2 Hz BCD Counter',
    subtitle: '8-module UAEU board · 0 → B6 → 6 counting 00–09',
    description:
      'Exact recreation of the IMG_4448.mov demonstration: all 8 modules magnetically powered from red Module 0 at 2 Hz, driving B6 (74HC160D) into Dual 7-Segment Module 6 (00 to 09) and 8-Bit LED Probe 10. Press P0 on A9 for async clear.',
    circuit: {
      conflictMode: 'override',
      modules: [
        // Row 0: active signal chain
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 2 }),
        createPlacedModule('m-B6', 'B6', 1, 0),
        createPlacedModule('m-6', '6', 2, 0),
        createPlacedModule('m-10', '10', 3, 0),
        // Row 1: companion kit modules magnetically powered below
        createPlacedModule('m-A9', 'A9', 0, 1),
        createPlacedModule('m-A1', 'A1', 1, 1),
        createPlacedModule('m-A3', 'A3', 2, 1),
        createPlacedModule('m-A7', 'A7*', 3, 1),
      ],
      wires: [
        // Module 0 CLK -> B6 CLK
        { id: 'w-clk', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6', toPin: 'CLK', color: 'yellow' },
        // A9 /P0 -> B6 /CLR (momentary async reset to 00)
        { id: 'w-clr', fromModule: 'm-A9', fromPin: 'nP0', toModule: 'm-B6', toPin: 'nCLR', color: 'red' },
        // B6 Q0..Q3 -> Module 6 Ones digit (U1, U2, U4, U8)
        { id: 'w-q0-u1', fromModule: 'm-B6', fromPin: 'Q0', toModule: 'm-6', toPin: 'U1', color: 'green' },
        { id: 'w-q1-u2', fromModule: 'm-B6', fromPin: 'Q1', toModule: 'm-6', toPin: 'U2', color: 'blue' },
        { id: 'w-q2-u4', fromModule: 'm-B6', fromPin: 'Q2', toModule: 'm-6', toPin: 'U4', color: 'yellow' },
        { id: 'w-q3-u8', fromModule: 'm-B6', fromPin: 'Q3', toModule: 'm-6', toPin: 'U8', color: 'red' },
        // Stackable taps from Module 6 / B6 to Module 10 LED indicator
        { id: 'w-u1-l0', fromModule: 'm-6', fromPin: 'U1', toModule: 'm-10', toPin: 'L0', color: 'green' },
        { id: 'w-u2-l1', fromModule: 'm-6', fromPin: 'U2', toModule: 'm-10', toPin: 'L1', color: 'blue' },
        { id: 'w-u4-l2', fromModule: 'm-6', fromPin: 'U4', toModule: 'm-10', toPin: 'L2', color: 'yellow' },
        { id: 'w-u8-l3', fromModule: 'm-6', fromPin: 'U8', toModule: 'm-10', toPin: 'L3', color: 'red' },
        { id: 'w-rco-l4', fromModule: 'm-B6', fromPin: 'RCO', toModule: 'm-10', toPin: 'L4', color: 'green' },
      ],
    },
    defaultTracePins: ['m-0:CLK', 'm-B6:Q0', 'm-B6:Q1', 'm-B6:Q2', 'm-B6:Q3', 'm-B6:RCO'],
  },
  {
    id: 'cascaded-bcd-00-99',
    name: '2. Cascaded 00–99 BCD Counter',
    subtitle: 'Synchronous two-decade counter via RCO carry',
    description:
      'Two B6 (74HC160D) BCD counters share the 5 Hz clock from Module 0. The Ones counter RCO enables the Tens counter (ENP + ENT), counting smoothly from 00 through 99.',
    circuit: {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 5 }),
        createPlacedModule('m-B6-ones', 'B6', 1, 0),
        createPlacedModule('m-B6-tens', 'B6', 2, 0),
        createPlacedModule('m-6', '6', 3, 0),
      ],
      wires: [
        { id: 'w-c1', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B6-ones', toPin: 'CLK', color: 'yellow' },
        { id: 'w-c2', fromModule: 'm-B6-ones', fromPin: 'CLK', toModule: 'm-B6-tens', toPin: 'CLK', color: 'yellow' },
        { id: 'w-rco1', fromModule: 'm-B6-ones', fromPin: 'RCO', toModule: 'm-B6-tens', toPin: 'ENP', color: 'red' },
        { id: 'w-rco2', fromModule: 'm-B6-tens', fromPin: 'ENP', toModule: 'm-B6-tens', toPin: 'ENT', color: 'red' },
        // Ones -> U1..U8
        { id: 'w-o0', fromModule: 'm-B6-ones', fromPin: 'Q0', toModule: 'm-6', toPin: 'U1', color: 'green' },
        { id: 'w-o1', fromModule: 'm-B6-ones', fromPin: 'Q1', toModule: 'm-6', toPin: 'U2', color: 'blue' },
        { id: 'w-o2', fromModule: 'm-B6-ones', fromPin: 'Q2', toModule: 'm-6', toPin: 'U4', color: 'yellow' },
        { id: 'w-o3', fromModule: 'm-B6-ones', fromPin: 'Q3', toModule: 'm-6', toPin: 'U8', color: 'red' },
        // Tens -> T1..T8
        { id: 'w-t0', fromModule: 'm-B6-tens', fromPin: 'Q0', toModule: 'm-6', toPin: 'T1', color: 'green' },
        { id: 'w-t1', fromModule: 'm-B6-tens', fromPin: 'Q1', toModule: 'm-6', toPin: 'T2', color: 'blue' },
        { id: 'w-t2', fromModule: 'm-B6-tens', fromPin: 'Q2', toModule: 'm-6', toPin: 'T4', color: 'yellow' },
        { id: 'w-t3', fromModule: 'm-B6-tens', fromPin: 'Q3', toModule: 'm-6', toPin: 'T8', color: 'red' },
      ],
    },
    defaultTracePins: ['m-0:CLK', 'm-B6-ones:Q0', 'm-B6-ones:RCO', 'm-B6-tens:Q0', 'm-B6-tens:Q1'],
  },
  {
    id: 'adder-4bit-lab',
    name: '3. 4-Bit Binary Full Adder',
    subtitle: 'A9 switches + B3 (74HC283D) → 7-Seg & LEDs',
    description:
      'Add two 4-bit numbers using B3 (74HC283D). Operand A is driven by A9 switches (default 5) and operand B by B3 local switches (default 3), displaying sum 8 and COUT.',
    circuit: {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 1 }),
        createPlacedModule('m-A9', 'A9', 1, 0, { switches: { S0: 1, S1: 0, S2: 1, S3: 0 } }),
        createPlacedModule('m-B3', 'B3', 2, 0, { switches: { B0: 1, B1: 1, B2: 0, B3: 0, CIN: 0 } }),
        createPlacedModule('m-6', '6', 3, 0),
        createPlacedModule('m-10', '10', 3, 1),
      ],
      wires: [
        { id: 'w-a0', fromModule: 'm-A9', fromPin: 'S0', toModule: 'm-B3', toPin: 'A0', color: 'green' },
        { id: 'w-a1', fromModule: 'm-A9', fromPin: 'S1', toModule: 'm-B3', toPin: 'A1', color: 'blue' },
        { id: 'w-a2', fromModule: 'm-A9', fromPin: 'S2', toModule: 'm-B3', toPin: 'A2', color: 'yellow' },
        { id: 'w-a3', fromModule: 'm-A9', fromPin: 'S3', toModule: 'm-B3', toPin: 'A3', color: 'red' },
        { id: 'w-s0', fromModule: 'm-B3', fromPin: 'S0', toModule: 'm-6', toPin: 'U1', color: 'green' },
        { id: 'w-s1', fromModule: 'm-B3', fromPin: 'S1', toModule: 'm-6', toPin: 'U2', color: 'blue' },
        { id: 'w-s2', fromModule: 'm-B3', fromPin: 'S2', toModule: 'm-6', toPin: 'U4', color: 'yellow' },
        { id: 'w-s3', fromModule: 'm-B3', fromPin: 'S3', toModule: 'm-6', toPin: 'U8', color: 'red' },
        { id: 'w-co', fromModule: 'm-B3', fromPin: 'COUT', toModule: 'm-6', toPin: 'T1', color: 'red' },
        { id: 'w-l0', fromModule: 'm-B3', fromPin: 'S0', toModule: 'm-10', toPin: 'L0', color: 'green' },
        { id: 'w-l1', fromModule: 'm-B3', fromPin: 'S1', toModule: 'm-10', toPin: 'L1', color: 'blue' },
        { id: 'w-l2', fromModule: 'm-B3', fromPin: 'S2', toModule: 'm-10', toPin: 'L2', color: 'yellow' },
        { id: 'w-l3', fromModule: 'm-B3', fromPin: 'S3', toModule: 'm-10', toPin: 'L3', color: 'red' },
        { id: 'w-l4', fromModule: 'm-B3', fromPin: 'COUT', toModule: 'm-10', toPin: 'L4', color: 'red' },
      ],
    },
    defaultTracePins: ['m-B3:S0', 'm-B3:S1', 'm-B3:S2', 'm-B3:S3', 'm-B3:COUT'],
  },
  {
    id: 'tristate-bus-lab',
    name: '4. Tri-State Shared Bus & Conflict Lab',
    subtitle: 'B10 (74HC125D) High-Z arbitration and X contention',
    description:
      'Buffers 1 and 2 on B10 share a single bus line to LED L0. Enable only one /OE at a time to drive 1 or 0 cleanly, disable both for High-Z (Z), or enable both simultaneously to observe bus conflict (X).',
    circuit: {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 1 }),
        createPlacedModule('m-A9', 'A9', 1, 0, { switches: { S0: 1, S1: 0, S2: 0, S3: 1 } }),
        createPlacedModule('m-B10', 'B10', 2, 0, { switches: { '1A': 1, '1nOE': 0, '2A': 0, '2nOE': 1 } }),
        createPlacedModule('m-10', '10', 3, 0),
      ],
      wires: [
        // S0 -> 1A, S1 -> 2A, S2 -> 1nOE (0=enabled), S3 -> 2nOE (1=disabled)
        { id: 'w-d1', fromModule: 'm-A9', fromPin: 'S0', toModule: 'm-B10', toPin: '1A', color: 'green' },
        { id: 'w-d2', fromModule: 'm-A9', fromPin: 'S1', toModule: 'm-B10', toPin: '2A', color: 'blue' },
        { id: 'w-oe1', fromModule: 'm-A9', fromPin: 'S2', toModule: 'm-B10', toPin: '1nOE', color: 'yellow' },
        { id: 'w-oe2', fromModule: 'm-A9', fromPin: 'S3', toModule: 'm-B10', toPin: '2nOE', color: 'red' },
        // Shared bus: 1Y and 2Y tied together onto LED L0
        { id: 'w-bus1', fromModule: 'm-B10', fromPin: '1Y', toModule: 'm-10', toPin: 'L0', color: 'yellow' },
        { id: 'w-bus2', fromModule: 'm-B10', fromPin: '2Y', toModule: 'm-10', toPin: 'L0', color: 'yellow' },
      ],
    },
    defaultTracePins: ['m-A9:S2', 'm-A9:S3', 'm-B10:1Y', 'm-10:L0'],
  },
  {
    id: 'decoder-chaser-lab',
    name: '5. Binary Counter → 3-to-8 Decoder Chaser',
    subtitle: 'B7 (74HC161D) + B1 (74HC138D) → 8-Bit LED Walking Zero',
    description:
      'Module 0 clocks B7 (4-bit binary counter) at 2 Hz. Its lower 3 bits drive B1 (74HC138D 3-to-8 active-low decoder), sweeping a walking-zero pattern across Module 10 LEDs L0–L7.',
    circuit: {
      conflictMode: 'override',
      modules: [
        createPlacedModule('m-0', '0', 0, 0, { clockHz: 2 }),
        createPlacedModule('m-B7', 'B7', 1, 0),
        createPlacedModule('m-B1', 'B1', 2, 0),
        createPlacedModule('m-10', '10', 3, 0),
      ],
      wires: [
        { id: 'w-clk', fromModule: 'm-0', fromPin: 'CLK', toModule: 'm-B7', toPin: 'CLK', color: 'yellow' },
        { id: 'w-a0', fromModule: 'm-B7', fromPin: 'Q0', toModule: 'm-B1', toPin: 'A0', color: 'green' },
        { id: 'w-a1', fromModule: 'm-B7', fromPin: 'Q1', toModule: 'm-B1', toPin: 'A1', color: 'blue' },
        { id: 'w-a2', fromModule: 'm-B7', fromPin: 'Q2', toModule: 'm-B1', toPin: 'A2', color: 'red' },
        { id: 'w-y0', fromModule: 'm-B1', fromPin: 'nY0', toModule: 'm-10', toPin: 'L0', color: 'yellow' },
        { id: 'w-y1', fromModule: 'm-B1', fromPin: 'nY1', toModule: 'm-10', toPin: 'L1', color: 'green' },
        { id: 'w-y2', fromModule: 'm-B1', fromPin: 'nY2', toModule: 'm-10', toPin: 'L2', color: 'blue' },
        { id: 'w-y3', fromModule: 'm-B1', fromPin: 'nY3', toModule: 'm-10', toPin: 'L3', color: 'red' },
        { id: 'w-y4', fromModule: 'm-B1', fromPin: 'nY4', toModule: 'm-10', toPin: 'L4', color: 'yellow' },
        { id: 'w-y5', fromModule: 'm-B1', fromPin: 'nY5', toModule: 'm-10', toPin: 'L5', color: 'green' },
        { id: 'w-y6', fromModule: 'm-B1', fromPin: 'nY6', toModule: 'm-10', toPin: 'L6', color: 'blue' },
        { id: 'w-y7', fromModule: 'm-B1', fromPin: 'nY7', toModule: 'm-10', toPin: 'L7', color: 'red' },
      ],
    },
    defaultTracePins: ['m-0:CLK', 'm-B7:Q0', 'm-B7:Q1', 'm-B7:Q2', 'm-B1:nY0', 'm-B1:nY7'],
  },
];
