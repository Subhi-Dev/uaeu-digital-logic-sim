import {
  bitsToInt,
  intToBits,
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

function decodeCd4511Nibble(bits: [LogicLevel, LogicLevel, LogicLevel, LogicLevel]): {
  digit: string;
  value: number | null;
  conflict: boolean;
} {
  // Real UAEU CD4511B board has onboard pulldowns so unwired ('Z') inputs default to 0
  const pulled = bits.map((b) => (b === 'Z' ? 0 : b));
  if (pulled.some((b) => b === 'X')) {
    return { digit: 'E', value: null, conflict: true };
  }
  const val = bitsToInt(pulled);
  if (val === null) return { digit: 'E', value: null, conflict: true };
  if (val <= 9) return { digit: String(val), value: val, conflict: false };
  // CD4511B blanks 10..15 on hardware, or show hex for B7 convenience — CD4511 blanks >9, show blank or hex?
  // Showing hex A..F lets B7 users inspect 0..F cleanly while B6 strictly stays 00..09
  return { digit: val.toString(16).toUpperCase(), value: val, conflict: false };
}

/**
 * Evaluates one UAEU module (15 IC models + 4 utility/I/O models = all 19 real kit modules).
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
        ledBits: ['Z', 'Z', 'Z', 'Z', 'Z', 'Z', 'Z', 'Z'],
      };
    }
    if (mod.moduleId === 'A9' || mod.moduleId === '10') {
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
      const hz = mod.clockHz ?? 2;
      const clk: 0 | 1 = hz === 0 ? 0 : clockLevel;
      return {
        outputs: {
          GND1: 0,
          GND2: 0,
          GND3: 0,
          VCC1: 1,
          VCC2: 1,
          VCC3: 1,
          CLK: clk,
        },
        nextState: state,
      };
    }

    case '6': {
      // A2..D2 = Tens (A2=1, B2=2, C2=4, D2=8); A1..D1 = Ones (A1=1, B1=2, C1=4, D1=8)
      const a2 = getIn('A2');
      const b2 = getIn('B2');
      const c2 = getIn('C2');
      const d2 = getIn('D2');
      const a1 = getIn('A1');
      const b1 = getIn('B1');
      const c1 = getIn('C1');
      const d1 = getIn('D1');
      const tens = decodeCd4511Nibble([a2, b2, c2, d2]);
      const ones = decodeCd4511Nibble([a1, b1, c1, d1]);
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
          // Physical SMD LED row order on Module 6: D2 C2 B2 A2  D1 C1 B1 A1
          ledBits: [
            d2 === 'Z' ? 0 : d2,
            c2 === 'Z' ? 0 : c2,
            b2 === 'Z' ? 0 : b2,
            a2 === 'Z' ? 0 : a2,
            d1 === 'Z' ? 0 : d1,
            c1 === 'Z' ? 0 : c1,
            b1 === 'Z' ? 0 : b1,
            a1 === 'Z' ? 0 : a1,
          ],
        },
      };
    }

    case 'A9': {
      // 8 LED probe inputs (L1..L8) + 8 latching switch outputs (SW1..SW8)
      const outputs: Record<string, LogicLevel> = {};
      const ledBar: LogicLevel[] = [];
      for (let i = 1; i <= 8; i++) {
        outputs[`SW${i}`] = (mod.switches[`SW${i}`] ?? 0) as 0 | 1;
        ledBar.push(getIn(`L${i}`));
      }
      return { outputs, nextState: state, ledBar };
    }

    case '10': {
      // 8 LED probe inputs (L1..L8) + 8 momentary pushbutton outputs (PB1..PB8)
      const outputs: Record<string, LogicLevel> = {};
      const ledBar: LogicLevel[] = [];
      for (let i = 1; i <= 8; i++) {
        outputs[`PB${i}`] = mod.buttons?.[`PB${i}`] ? 1 : 0;
        ledBar.push(getIn(`L${i}`));
      }
      return { outputs, nextState: state, ledBar };
    }

    // =========================================================================
    // 7 SERIES-A LOGIC GATE MODULES (Exact UAEU IDs!)
    // A1=AND, A2=NAND, A3=OR, A4=NOR, A5=XOR, A6=XNOR, A7*=NOT
    // =========================================================================
    case 'A1': {
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) outputs[`Y${i}`] = logicAnd(getIn(`A${i}`), getIn(`B${i}`));
      return { outputs, nextState: state };
    }

    case 'A2': {
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) outputs[`Y${i}`] = logicNand(getIn(`A${i}`), getIn(`B${i}`));
      return { outputs, nextState: state };
    }

    case 'A3': {
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) outputs[`Y${i}`] = logicOr(getIn(`A${i}`), getIn(`B${i}`));
      return { outputs, nextState: state };
    }

    case 'A4': {
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) outputs[`Y${i}`] = logicNor(getIn(`A${i}`), getIn(`B${i}`));
      return { outputs, nextState: state };
    }

    case 'A5': {
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) outputs[`Y${i}`] = logicXor(getIn(`A${i}`), getIn(`B${i}`));
      return { outputs, nextState: state };
    }

    case 'A6': {
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) outputs[`Y${i}`] = logicXnor(getIn(`A${i}`), getIn(`B${i}`));
      return { outputs, nextState: state };
    }

    case 'A7*': {
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 6; i++) outputs[`Y${i}`] = logicNot(getIn(`A${i}`));
      return { outputs, nextState: state };
    }

    // =========================================================================
    // 8 SERIES-B SEQUENTIAL, ARITHMETIC & TRI-STATE MODULES (Exact UAEU IDs!)
    // =========================================================================
    case 'B1': {
      // D Flip-Flop Module (74HC74D) — positive-edge CLK, active-low async SET & RST
      const outputs: Record<string, LogicLevel> = {};
      for (const idx of ['1', '2'] as const) {
        const set = getIn(`${idx}SET`);
        const rst = getIn(`${idx}RST`);
        const clk = getIn(`${idx}CLK`);
        const d = getIn(`${idx}D`);
        const prevClk = state.prevClk[idx];
        let q: LogicLevel = state.q[idx] ?? 0;
        let nq: LogicLevel = logicNot(q);

        if (set === 0 && rst === 0) {
          q = 1;
          nq = 1;
          state.q[idx] = 1;
        } else if (set === 0 && rst === 1) {
          q = 1;
          nq = 0;
          state.q[idx] = 1;
        } else if (set === 1 && rst === 0) {
          q = 0;
          nq = 1;
          state.q[idx] = 0;
        } else if (!isKnown(set) || !isKnown(rst)) {
          q = 'X';
          nq = 'X';
          state.q[idx] = 'X';
        } else {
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

    case 'B2': {
      // JK/T Flip-Flop Module (CD4027B) — positive-edge CLK, active-HIGH async SET & RST
      const outputs: Record<string, LogicLevel> = {};
      for (const idx of ['1', '2'] as const) {
        const set = getIn(`${idx}SET`);
        const rst = getIn(`${idx}RST`);
        const clk = getIn(`${idx}CLK`);
        const j = getIn(`${idx}J`);
        const k = getIn(`${idx}K`);
        const prevClk = state.prevClk[idx];
        let q: LogicLevel = state.q[idx] ?? 0;
        let nq: LogicLevel = logicNot(q);

        if (set === 1 && rst === 1) {
          // CD4027B datasheet: S=1, R=1 drives both Q=1 and /Q=1
          q = 1;
          nq = 1;
          state.q[idx] = 1;
        } else if (set === 1 && rst === 0) {
          q = 1;
          nq = 0;
          state.q[idx] = 1;
        } else if (set === 0 && rst === 1) {
          q = 0;
          nq = 1;
          state.q[idx] = 0;
        } else if (!isKnown(set) || !isKnown(rst)) {
          q = 'X';
          nq = 'X';
          state.q[idx] = 'X';
        } else {
          if (isRisingEdge(prevClk, clk)) {
            if (!isKnown(j) || !isKnown(k)) q = 'X';
            else if (j === 0 && k === 0) {
              // hold
            } else if (j === 0 && k === 1) q = 0;
            else if (j === 1 && k === 0) q = 1;
            else q = logicNot(q);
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

    case 'B3': {
      // SR Latch Module (74HC00D cross-coupled NAND, LOW ACTIVE)
      const outputs: Record<string, LogicLevel> = {};
      for (const idx of ['1', '2'] as const) {
        const nS = getIn(`${idx}SET`);
        const nR = getIn(`${idx}RST`);
        let q: LogicLevel = state.q[idx] ?? 0;
        let nq: LogicLevel = logicNot(q);

        if (nS === 0 && nR === 0) {
          // Active-low NAND latch forbidden state: both outputs HIGH
          q = 1;
          nq = 1;
          state.q[idx] = 1;
        } else if (nS === 0 && nR === 1) {
          q = 1;
          nq = 0;
          state.q[idx] = 1;
        } else if (nS === 1 && nR === 0) {
          q = 0;
          nq = 1;
          state.q[idx] = 0;
        } else if (nS === 1 && nR === 1) {
          nq = logicNot(q);
        } else {
          q = 'X';
          nq = 'X';
          state.q[idx] = 'X';
        }
        outputs[`${idx}Q`] = q;
        outputs[`${idx}nQ`] = nq;
      }
      return { outputs, nextState: state };
    }

    case 'B4': {
      // 4-Bit Digital Comparator (74HC85D)
      const a = bitsToInt([getIn('A0'), getIn('A1'), getIn('A2'), getIn('A3')]);
      const b = bitsToInt([getIn('B0'), getIn('B1'), getIn('B2'), getIn('B3')]);
      if (a === null || b === null) {
        return { outputs: { Q_GT: 'X', Q_EQ: 'X', Q_LT: 'X' }, nextState: state };
      }
      if (a > b) {
        return { outputs: { Q_GT: 1, Q_EQ: 0, Q_LT: 0 }, nextState: state };
      }
      if (a < b) {
        return { outputs: { Q_GT: 0, Q_EQ: 0, Q_LT: 1 }, nextState: state };
      }
      // A === B: resolve cascade inputs per 74HC85D datasheet
      const iGt = getIn('I_GT');
      const iEq = getIn('I_EQ');
      const iLt = getIn('I_LT');
      if (!isKnown(iGt) || !isKnown(iEq) || !isKnown(iLt)) {
        return { outputs: { Q_GT: 'X', Q_EQ: 'X', Q_LT: 'X' }, nextState: state };
      }
      if (iEq === 1) {
        return { outputs: { Q_GT: 0, Q_EQ: 1, Q_LT: 0 }, nextState: state };
      }
      if (iGt === 1 && iLt === 0) {
        return { outputs: { Q_GT: 1, Q_EQ: 0, Q_LT: 0 }, nextState: state };
      }
      if (iLt === 1 && iGt === 0) {
        return { outputs: { Q_GT: 0, Q_EQ: 0, Q_LT: 1 }, nextState: state };
      }
      if (iGt === 0 && iLt === 0) {
        return { outputs: { Q_GT: 1, Q_EQ: 0, Q_LT: 1 }, nextState: state };
      }
      return { outputs: { Q_GT: 0, Q_EQ: 0, Q_LT: 0 }, nextState: state };
    }

    case 'B5': {
      // 4-Bit Binary Full Adder (CD74HC283E)
      const a = bitsToInt([getIn('A0'), getIn('A1'), getIn('A2'), getIn('A3')]);
      const b = bitsToInt([getIn('B0'), getIn('B1'), getIn('B2'), getIn('B3')]);
      const cin = getIn('CIN');
      if (a === null || b === null || !isKnown(cin)) {
        return { outputs: { S0: 'X', S1: 'X', S2: 'X', S3: 'X', COUT: 'X' }, nextState: state };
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

    case 'B6':
    case 'B7': {
      // B6: BCD Up/Down Counter 0–9 (CD74HC190 / dual-clock board wrapper)
      // B7: 4-Bit Binary Up/Down Counter 0–F (CD74HC193)
      const isBcd = mod.moduleId === 'B6';
      const maxVal = isBcd ? 9 : 15;
      const clkUp = getIn('CLK_UP');
      const clkDn = getIn('CLK_DN');
      const load = getIn('LOAD');
      const clear = getIn('CLEAR');
      const prevUp = state.prevClk['UP'];
      const prevDn = state.prevClk['DN'];

      if (clear === 1) {
        state.count = 0;
        state.countX = false;
      } else if (!isKnown(clear)) {
        state.countX = true;
      } else if (load === 1) {
        const presetVal = bitsToInt([getIn('P0'), getIn('P1'), getIn('P2'), getIn('P3')]);
        if (presetVal === null) {
          state.countX = true;
        } else {
          state.count = isBcd ? Math.min(9, presetVal) : presetVal;
          state.countX = false;
        }
      } else if (!isKnown(load)) {
        state.countX = true;
      } else {
        if (isRisingEdge(prevUp, clkUp)) {
          if (!state.countX) {
            state.count = state.count >= maxVal ? 0 : state.count + 1;
          }
        } else if (isRisingEdge(prevDn, clkDn)) {
          if (!state.countX) {
            state.count = state.count <= 0 ? maxVal : state.count - 1;
          }
        }
      }

      state.prevClk['UP'] = clkUp;
      state.prevClk['DN'] = clkDn;

      if (state.countX) {
        return {
          outputs: { Q0: 'X', Q1: 'X', Q2: 'X', Q3: 'X', TCU: 'X', TCD: 'X' },
          nextState: state,
        };
      }

      const bits = intToBits(state.count, 4);
      return {
        outputs: {
          Q0: bits[0],
          Q1: bits[1],
          Q2: bits[2],
          Q3: bits[3],
          TCU: state.count === maxVal ? 1 : 0,
          TCD: state.count === 0 ? 1 : 0,
        },
        nextState: state,
      };
    }

    case 'B10': {
      // Quad Tri-State Bus Buffers (74HC125D)
      const outputs: Record<string, LogicLevel> = {};
      for (let i = 1; i <= 4; i++) {
        outputs[`Y${i}`] = logicTriState(getIn(`A${i}`), getIn(`nEN${i}`));
      }
      return { outputs, nextState: state };
    }
  }
}
