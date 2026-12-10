import { resolveBus } from './logic';
import { MODULE_BY_ID } from './modules';
import type { BusConflict, LogicLevel, PlacedModule, SwitchConflictMode, Wire } from './types';
import { pinKey } from './types';

export interface NetlistResolution {
  pinLevels: Record<string, LogicLevel>;
  conflicts: BusConflict[];
}

class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    const p = this.parent.get(x);
    if (p === undefined) {
      this.parent.set(x, x);
      return x;
    }
    if (p === x) return x;
    const root = this.find(p);
    this.parent.set(x, root);
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

/**
 * Resolves every pin's logic level across all connected jumper wire nets.
 *
 * - Wires are stackable: multiple wires sharing any jack merge into one electrical net.
 * - Powered module outputs drive their computed LogicLevel onto their net.
 * - Unpowered modules drive 'Z' on outputs and do not drive local switches.
 * - Local input slide switches:
 *   - In 'override' mode: plugging ANY jumper wire into an input jack overrides/bypasses
 *     that jack's local slide switch, so the wire (even if High-Z) governs the pin.
 *     Unwired input jacks with local switches read their local slide switch.
 *   - In 'conflict' mode: the local slide switch remains connected alongside plugged wires.
 *     If a wire drives 1 while the local switch is 0 (or vice versa), the net resolves to 'X'
 *     and is flagged as a BusConflict.
 */
export function resolveNetlist(
  modules: PlacedModule[],
  wires: Wire[],
  poweredModules: Set<string>,
  outputLevels: Record<string, LogicLevel>,
  conflictMode: SwitchConflictMode,
): NetlistResolution {
  const uf = new UnionFind();
  const validPins = new Set<string>();
  const wiredPinSet = new Set<string>();

  for (const mod of modules) {
    const spec = MODULE_BY_ID[mod.moduleId];
    for (const pin of spec.pins) {
      const k = pinKey(mod.instanceId, pin.id);
      validPins.add(k);
      uf.find(k);
    }
  }

  for (const wire of wires) {
    const a = pinKey(wire.fromModule, wire.fromPin);
    const b = pinKey(wire.toModule, wire.toPin);
    if (!validPins.has(a) || !validPins.has(b)) continue;
    uf.union(a, b);
    wiredPinSet.add(a);
    wiredPinSet.add(b);
  }

  // Group all pins by net root
  const nets = new Map<
    string,
    Array<{
      instanceId: string;
      pinId: string;
      key: string;
      dir: 'in' | 'out';
      hasSwitch: boolean;
      powered: boolean;
      switchVal: 0 | 1;
    }>
  >();

  for (const mod of modules) {
    const spec = MODULE_BY_ID[mod.moduleId];
    const powered = poweredModules.has(mod.instanceId);
    for (const pin of spec.pins) {
      const key = pinKey(mod.instanceId, pin.id);
      const root = uf.find(key);
      let list = nets.get(root);
      if (!list) {
        list = [];
        nets.set(root, list);
      }
      list.push({
        instanceId: mod.instanceId,
        pinId: pin.id,
        key,
        dir: pin.dir,
        hasSwitch: Boolean(pin.hasSwitch),
        powered,
        switchVal: (mod.switches[pin.id] ?? pin.defaultSwitch ?? 0) as 0 | 1,
      });
    }
  }

  const pinLevels: Record<string, LogicLevel> = {};
  const conflicts: BusConflict[] = [];

  for (const [netId, members] of nets.entries()) {
    const drivers: LogicLevel[] = [];
    const activeDriverSources: Array<{ kind: 'output' | 'switch'; label: string; val: LogicLevel }> = [];

    for (const m of members) {
      if (!m.powered) continue;

      if (m.dir === 'out') {
        const outVal = outputLevels[m.key] ?? 'Z';
        drivers.push(outVal);
        if (outVal !== 'Z') {
          activeDriverSources.push({ kind: 'output', label: m.key, val: outVal });
        }
      } else if (m.dir === 'in' && m.hasSwitch) {
        const isWired = wiredPinSet.has(m.key);
        if (!isWired || conflictMode === 'conflict') {
          drivers.push(m.switchVal);
          activeDriverSources.push({ kind: 'switch', label: `${m.key}(SW)`, val: m.switchVal });
        }
      }
    }

    const resolved = resolveBus(drivers);
    for (const m of members) {
      pinLevels[m.key] = resolved;
    }

    if (resolved === 'X') {
      // Check if this 'X' comes from opposing 0/1 bus contention (as opposed to propagated X)
      const has0 = activeDriverSources.some((d) => d.val === 0);
      const has1 = activeDriverSources.some((d) => d.val === 1);
      if (has0 && has1) {
        const hasSwitchDriver = activeDriverSources.some((d) => d.kind === 'switch');
        const hasOutputDriver = activeDriverSources.some((d) => d.kind === 'output');
        const reason =
          hasSwitchDriver && hasOutputDriver
            ? 'Wire output conflicts with local slide switch'
            : hasSwitchDriver
              ? 'Opposing local slide switches wired together'
              : 'Multiple outputs driving opposite logic levels (0 vs 1)';
        conflicts.push({
          netId,
          pins: members.map((m) => ({ instanceId: m.instanceId, pinId: m.pinId })),
          reason,
        });
      }
    }
  }

  return { pinLevels, conflicts };
}
