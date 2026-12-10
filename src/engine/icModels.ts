import {
  bitsToInt,
  intToBits,
  isFallingEdge,
  isKnown,
  isRisingEdge,
  logicAnd,
  logicNand,
  logicNor,
  logicNot,
  logicOr,
  logicTriState,
  logicXnor,
  logicXor,
} from './logic';
import type { DualSevenSegReading, IcInternalState, LogicLevel, PlacedModule } from './types';

export function createInitialInternalState(): IcInternalState {
  return {
    prevClk: {},
    q: { '1': 0, '2': 0 },
    count: 0,
    countX: false,
  };
}

export interface ModuleEvalResult {
  outputs: Record<string, LogicLevel>;
  nextState: IcInternalState;
  display?: DualSevenSegReading;
  ledBar?: LogicLevel[];
}

function cloneState(s?: IcInternalState): IcInternalState {
  if (!s) return createInitialInternalState();
  return {
    prevClk: { ...s.prevClk },
    q: { ...s.q },
    count: s.count,
    countX: s.countX,
  };
}

function decodeSevenSegNibble(bits: [LogicLevel, LogicLevel, LogicLevel, LogicLevel]): {
  digit: string;
  value: number | null;
  conflict: boolean;
} {
  if (bits.some((b) => b === 'X')) {
    return { digit: 'E', value: null, conflict: true };
  }
  if (bits.every((b) => b === 'Z')) {
    return { digit: '-', value: null, conflict: false };
  }
  if (bits.some((b) => b === 'Z')) {
    return { digit: '-', value: null, conflict: false };
  }
  const val = bitsToInt(bits);
  if (val === null) return { digit: 'E', value: null, conflict: true };
  if (val <= 9) return { digit: String(val), value: val, conflict: false };
  // For values 10..15, show hex A..F so students testing binary counter B7 can also inspect hex
  return { digit: val.toString(16).toUpperCase(), value: val, conflict: false };
}

/**
 * Evaluates one UAEU module (15 IC models + 4 utility/I/O models = all 19 modules).
 */
export function evaluateModule(
  mod: PlacedModule,
  inputs: Record<string, LogicLevel>,
  prevState: IcInternalState | undefined,
  clockLevel: 0 | 1,
  powered: boolean,
): ModuleEvalResult {
  const state = cloneState(prevState);

  if (!powered) {
    // Unpowered module resets sequential state and outputs High-Z
    const reset = createInitialInternalState();
    const result: ModuleEvalResult = { outputs: {}, nextState: reset };
    if (mod.moduleId === '6') {
      result.display = {
        tensDigit: ' ',
        onesDigit: ' ',
        tensValue: null,
        onesValue: null,
        tensConflict: false,
        onesConflict: false,
        powered: false,
      };
    }
    if (mod.moduleId === '10') {
      result.ledBar = ['Z', 'Z', 'Z', 'Z', 'Z', 'Z', 'Z', 'Z'];
    }
    return result;
  }

  const getIn = (id: string): LogicLevel => inputs[id] ?? 'Z';

  switch (mod.moduleId) {
    // =========================================================================
    // 4 UTILITY / I/O MODULES (0, 6, A9, 10)
    // =========================================================================
    case '0': {
      const clk: 0 | 1 = clockLevel;
      const nClk: 0 | 1 = clk === 1 ? 0 : 1;
      return {
        outputs: {
          CLK: clk,
          nCLK: nClk,
          VCC: 1,
          GND: 0,
        },
        nextState: state,
      };
    }

    case '6': {
      const tens = decodeSevenSegNibble([getIn('T1'), getIn('T2'), getIn('T4'), getIn('T8')]);
      const ones = decodeSevenSegNibble([getIn('U1'), getIn('U2'), getIn('U4'), getIn('U8')]);
      return {
        outputs: {},
        nextState: state,
        display: {
          tensDigit: tens.digit,
          onesDigit: ones.digit,
          tensValue: tens.value,
          onesValue: ones.value,
          tensConflict: tens.conflict,
          onesConflict: ones.conflict,
          powered: true,
        },
      };
    }

    case 'A9': {
      const p0: 0 | 1 = mod.buttons?.['P0'] ? 1 : 0;
      const p1: 0 | 1 = mod.buttons?.['P1'] ? 1 : 0;
      return {
        outputs: {
          S0: (mod.switches['S0'] ?? 0) as 0 | 1,
          S1: (mod.switches['S1'] ?? 0) as 0 | 1,
          S2: (mod.switches['S2'] ?? 0) as 0 | 1,
          S3: (mod.switches['S3'] ?? 0) as 0 | 1,
          P0: p0,
          nP0: p0 === 1 ? 0 : 1,
          P1: p1,
          nP1: p1 === 1 ? 0 : 1,
        },
        nextState: state,
      };
    }

    case '10': {
      const ledBar: LogicLevel[] = [
        getIn('L7'),
        getIn('L6'),
        getIn('L5'),
        getIn('L4'),
        getIn('L3'),
        getIn('L2'),
        getIn('L1'),
        getIn('L0'),
      ];
      return {
        outputs: {},
        nextState: state,
        ledBar,
      };
    }

    // =========================================================================
    // 7 SERIES-A GATE IC MODELS (A1..A6, A7*)
    // =========================================================================
    case 'A1': {
      // Quad 2-Input AND (74HC08D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) {
        outputs[`${i}Y`] = logicAnd(getIn(`${i}A`), getIn(`${i}B`));
      }
      return { outputs, nextState: state };
    }

    case 'A2': {
      // Quad 2-Input OR (74HC32D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) {
        outputs[`${i}Y`] = logicOr(getIn(`${i}A`), getIn(`${i}B`));
      }
      return { outputs, nextState: state };
    }

    case 'A3': {
      // Quad 2-Input NAND (74HC00D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) {
        outputs[`${i}Y`] = logicNand(getIn(`${i}A`), getIn(`${i}B`));
      }
      return { outputs, nextState: state };
    }

    case 'A4': {
      // Quad 2-Input NOR (74HC02D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) {
        outputs[`${i}Y`] = logicNor(getIn(`${i}A`), getIn(`${i}B`));
      }
      return { outputs, nextState: state };
    }

    case 'A5': {
      // Quad 2-Input XOR (74HC86D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) {
        outputs[`${i}Y`] = logicXor(getIn(`${i}A`), getIn(`${i}B`));
      }
      return { outputs, nextState: state };
    }

    case 'A6': {
      // Quad 2-Input XNOR (74HC266D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) {
        outputs[`${i}Y`] = logicXnor(getIn(`${i}A`), getIn(`${i}B`));
      }
      return { outputs, nextState: state };
    }

    case 'A7*': {
      // Hex NOT Inverter (74HC04D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 6; i++) {
        outputs[`${i}Y`] = logicNot(getIn(`${i}A`));
      }
      return { outputs, nextState: state };
    }

    // =========================================================================
    // 8 SERIES-B MSI, SEQUENTIAL & TRI-STATE IC MODELS (B1..B7, B10)
    // =========================================================================
    case 'B1': {
      // 3-to-8 Line Decoder (74HC138D), active-low outputs nY0..nY7
      const g1 = getIn('G1');
      const ng2a = getIn('nG2A');
      const ng2b = getIn('nG2B');
      const outputs: Record<string, LogicLevel> = {};

      // Definitely disabled if G1=0 or nG2A=1 or nG2B=1
      if (g1 === 0 || ng2a === 1 || ng2b === 1) {
        for (let i = 0; i < 8; i++) outputs[`nY${i}`] = 1;
        return { outputs, nextState: state };
      }

      // Unknown enable state
      if (g1 !== 1 || ng2a !== 0 || ng2b !== 0) {
        for (let i = 0; i < 8; i++) outputs[`nY${i}`] = 'X';
        return { outputs, nextState: state };
      }

      const addr = bitsToInt([getIn('A0'), getIn('A1'), getIn('A2')]);
      if (addr === null) {
        for (let i = 0; i < 8; i++) outputs[`nY${i}`] = 'X';
        return { outputs, nextState: state };
      }

      for (let i = 0; i < 8; i++) {
        outputs[`nY${i}`] = i === addr ? 0 : 1;
      }
      return { outputs, nextState: state };
    }

    case 'B2': {
      // 8-to-1 Line Multiplexer (74HC151D)
      const nE = getIn('nE');
      if (nE === 1) {
        return { outputs: { Y: 0, nY: 1 }, nextState: state };
      }
      if (nE !== 0) {
        return { outputs: { Y: 'X', nY: 'X' }, nextState: state };
      }
      const sel = bitsToInt([getIn('S0'), getIn('S1'), getIn('S2')]);
      if (sel === null) {
        return { outputs: { Y: 'X', nY: 'X' }, nextState: state };
      }
      const d = getIn(`D${sel}`);
      const y: LogicLevel = isKnown(d) ? d : 'X';
      return {
        outputs: { Y: y, nY: logicNot(y) },
        nextState: state,
      };
    }

    case 'B3': {
      // 4-Bit Binary Full Adder (74HC283D)
      const a = bitsToInt([getIn('A0'), getIn('A1'), getIn('A2'), getIn('A3')]);
      const b = bitsToInt([getIn('B0'), getIn('B1'), getIn('B2'), getIn('B3')]);
      const cin = getIn('CIN');
      if (a === null || b === null || !isKnown(cin)) {
        return {
          outputs: { S0: 'X', S1: 'X', S2: 'X', S3: 'X', COUT: 'X' },
          nextState: state,
        };
      }
      const sum = a + b + cin;
      const bits = intToBits(sum & 0xf, 4);
      return {
        outputs: {
          S0: bits[0],
          S1: bits[1],
          S2: bits[2],
          S3: bits[3],
          COUT: ((sum >> 4) & 1) as 0 | 1,
        },
        nextState: state,
      };
    }

    case 'B4': {
      // Dual Positive-Edge D Flip-Flop (74HC74D)
      const outputs: Record<string, LogicLevel> = {};
      for (const idx of ['1', '2'] as const) {
        const nPre = getIn(`${idx}nPRE`);
        const nClr = getIn(`${idx}nCLR`);
        const clk = getIn(`${idx}CLK`);
        const d = getIn(`${idx}D`);
        const prevClk = state.prevClk[idx];
        let q: LogicLevel = state.q[idx] ?? 0;
        let nq: LogicLevel = logicNot(q);

        if (nPre === 0 && nClr === 0) {
          // 74HC74 datasheet: both active-low PRE and CLR drive both Q and /Q HIGH
          q = 1;
          nq = 1;
          state.q[idx] = 1;
        } else if (nPre === 0 && nClr === 1) {
          q = 1;
          nq = 0;
          state.q[idx] = 1;
        } else if (nPre === 1 && nClr === 0) {
          q = 0;
          nq = 1;
          state.q[idx] = 0;
        } else if (!isKnown(nPre) || !isKnown(nClr)) {
          q = 'X';
          nq = 'X';
          state.q[idx] = 'X';
        } else {
          // Synchronous positive edge
          if (isRisingEdge(prevClk, clk)) {
            q = isKnown(d) ? d : 'X';
            state.q[idx] = q;
          }
          nq = logicNot(q);
        }

        state.prevClk[idx] = clk;
        outputs[`${idx}Q`] = q;
        outputs[`${idx}nQ`] = nq;
      }
      return { outputs, nextState: state };
    }

    case 'B5': {
      // Dual Negative-Edge J-K Flip-Flop (74HC112D)
      const outputs: Record<string, LogicLevel> = {};
      for (const idx of ['1', '2'] as const) {
        const nPre = getIn(`${idx}nPRE`);
        const nClr = getIn(`${idx}nCLR`);
        const nClk = getIn(`${idx}nCLK`);
        const j = getIn(`${idx}J`);
        const k = getIn(`${idx}K`);
        const prevClk = state.prevClk[idx];
        let q: LogicLevel = state.q[idx] ?? 0;
        let nq: LogicLevel = logicNot(q);

        if (nPre === 0 && nClr === 0) {
          q = 1;
          nq = 1;
          state.q[idx] = 1;
        } else if (nPre === 0 && nClr === 1) {
          q = 1;
          nq = 0;
          state.q[idx] = 1;
        } else if (nPre === 1 && nClr === 0) {
          q = 0;
          nq = 1;
          state.q[idx] = 0;
        } else if (!isKnown(nPre) || !isKnown(nClr)) {
          q = 'X';
          nq = 'X';
          state.q[idx] = 'X';
        } else {
          if (isFallingEdge(prevClk, nClk)) {
            if (!isKnown(j) || !isKnown(k)) {
              q = 'X';
            } else if (j === 0 && k === 0) {
              // Hold
            } else if (j === 0 && k === 1) {
              q = 0;
            } else if (j === 1 && k === 0) {
              q = 1;
            } else {
              // J=1, K=1 -> Toggle
              q = logicNot(q);
            }
            state.q[idx] = q;
          }
          nq = logicNot(q);
        }

        state.prevClk[idx] = nClk;
        outputs[`${idx}Q`] = q;
        outputs[`${idx}nQ`] = nq;
      }
      return { outputs, nextState: state };
    }

    case 'B6':
    case 'B7': {
      // B6: 4-Bit Synchronous BCD Decade Counter (74HC160D, terminal=9, rollover 9->0)
      // B7: 4-Bit Synchronous Binary Counter (74HC161D, terminal=15, rollover 15->0)
      const isBcd = mod.moduleId === 'B6';
      const terminal = isBcd ? 9 : 15;
      const clk = getIn('CLK');
      const nClr = getIn('nCLR');
      const nLoad = getIn('nLOAD');
      const enp = getIn('ENP');
      const ent = getIn('ENT');
      const prevClk = state.prevClk['CLK'];

      if (nClr === 0) {
        state.count = 0;
        state.countX = false;
      } else if (!isKnown(nClr)) {
        state.countX = true;
      } else if (isRisingEdge(prevClk, clk)) {
        if (nLoad === 0) {
          const loadVal = bitsToInt([getIn('D0'), getIn('D1'), getIn('D2'), getIn('D3')]);
          if (loadVal === null) {
            state.countX = true;
          } else {
            state.count = loadVal;
            state.countX = false;
          }
        } else if (!isKnown(nLoad)) {
          state.countX = true;
        } else if (enp === 1 && ent === 1) {
          if (!state.countX) {
            if (isBcd) {
              if (state.count === 9) {
                state.count = 0;
              } else if (state.count < 9) {
                state.count = state.count + 1;
              } else {
                // Standard 74HC160 recovery from invalid BCD states 10..15
                state.count = (state.count + 1) & 0xf;
                if (state.count === 12) state.count = 4;
                else if (state.count === 14) state.count = 0;
              }
            } else {
              state.count = (state.count + 1) & 0xf;
            }
          }
        } else if (!isKnown(enp) || !isKnown(ent)) {
          state.countX = true;
        }
      }

      state.prevClk['CLK'] = clk;

      if (state.countX) {
        return {
          outputs: { Q0: 'X', Q1: 'X', Q2: 'X', Q3: 'X', RCO: 'X' },
          nextState: state,
        };
      }

      const bits = intToBits(state.count, 4);
      let rco: LogicLevel;
      if (ent === 0) {
        rco = 0;
      } else if (ent === 1) {
        rco = state.count === terminal ? 1 : 0;
      } else {
        rco = state.count === terminal ? 'X' : 0;
      }

      return {
        outputs: {
          Q0: bits[0],
          Q1: bits[1],
          Q2: bits[2],
          Q3: bits[3],
          RCO: rco,
        },
        nextState: state,
      };
    }

    case 'B10': {
      // Quad Tri-State Bus Buffer (74HC125D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) {
        outputs[`${i}Y`] = logicTriState(getIn(`${i}A`), getIn(`${i}nOE`));
      }
      return { outputs, nextState: state };
    }
  }
}
