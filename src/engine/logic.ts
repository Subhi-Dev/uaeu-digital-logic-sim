import type { LogicLevel } from './types';

/**
 * 4-value IEEE-1364 / CMOS bus resolution.
 * - 'Z' is high-impedance (non-driving).
 * - Multiple drivers agreeing on 0 or 1 resolve cleanly to 0 or 1.
 * - Conflicting 0 and 1 drivers, or any 'X' driver, resolve to 'X'.
 * - Zero active drivers resolve to 'Z'.
 */
export function resolveBus(drivers: LogicLevel[]): LogicLevel {
  let has0 = false;
  let has1 = false;
  for (let i = 0; i < drivers.length; i++) {
    const d = drivers[i];
    if (d === 'Z') continue;
    if (d === 'X') return 'X';
    if (d === 0) has0 = true;
    else if (d === 1) has1 = true;
    if (has0 && has1) return 'X';
  }
  if (has1) return 1;
  if (has0) return 0;
  return 'Z';
}

export function logicNot(a: LogicLevel): LogicLevel {
  if (a === 0) return 1;
  if (a === 1) return 0;
  return 'X';
}

export function logicAnd(a: LogicLevel, b: LogicLevel): LogicLevel {
  if (a === 0 || b === 0) return 0;
  if (a === 1 && b === 1) return 1;
  return 'X';
}

export function logicOr(a: LogicLevel, b: LogicLevel): LogicLevel {
  if (a === 1 || b === 1) return 1;
  if (a === 0 && b === 0) return 0;
  return 'X';
}

export function logicNand(a: LogicLevel, b: LogicLevel): LogicLevel {
  return logicNot(logicAnd(a, b));
}

export function logicNor(a: LogicLevel, b: LogicLevel): LogicLevel {
  return logicNot(logicOr(a, b));
}

export function logicXor(a: LogicLevel, b: LogicLevel): LogicLevel {
  if ((a !== 0 && a !== 1) || (b !== 0 && b !== 1)) return 'X';
  return a !== b ? 1 : 0;
}

export function logicXnor(a: LogicLevel, b: LogicLevel): LogicLevel {
  return logicNot(logicXor(a, b));
}

/**
 * Active-low output enable tri-state buffer (74HC125D).
 * nOE = 1 => High-Z ('Z')
 * nOE = 0 => passes A (0/1, or 'X' if A is Z/X)
 * nOE = X/Z => 'X'
 */
export function logicTriState(a: LogicLevel, nOE: LogicLevel): LogicLevel {
  if (nOE === 1) return 'Z';
  if (nOE === 0) {
    if (a === 0 || a === 1) return a;
    return 'X';
  }
  return 'X';
}

export function isKnown(v: LogicLevel): v is 0 | 1 {
  return v === 0 || v === 1;
}

export function isRisingEdge(prev: LogicLevel | undefined, curr: LogicLevel): boolean {
  return prev === 0 && curr === 1;
}

export function isFallingEdge(prev: LogicLevel | undefined, curr: LogicLevel): boolean {
  return prev === 1 && curr === 0;
}

/** Convert 4 bits (LSB first) into integer 0..15, or null if any bit is X/Z */
export function bitsToInt(bits: LogicLevel[]): number | null {
  let val = 0;
  for (let i = 0; i < bits.length; i++) {
    const b = bits[i];
    if (b !== 0 && b !== 1) return null;
    if (b === 1) val |= 1 << i;
  }
  return val;
}

export function intToBits(val: number, width: number): (0 | 1)[] {
  const out: (0 | 1)[] = [];
  for (let i = 0; i < width; i++) {
    out.push(((val >> i) & 1) as 0 | 1);
  }
  return out;
}
