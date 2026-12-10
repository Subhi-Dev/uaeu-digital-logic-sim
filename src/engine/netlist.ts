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

  const nets = new Map<
    string,
    Array<{
      instanceId: string;
      pinId: string;
      key: string;
      dir: 'in' | 'out';
      hasLocalDriver: boolean;
      powered: boolean;
      localVal: 0 | 1;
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
      let hasLocalDriver = false;
      let localVal: 0 | 1 = 0;
      if (pin.hasSwitch) {
        hasLocalDriver = true;
        localVal = (mod.switches[pin.id] ?? pin.defaultSwitch ?? 0) as 0 | 1;
      } else if (pin.hasButton) {
        hasLocalDriver = true;
        const pressed = Boolean(mod.buttons?.[pin.id]);
        localVal = pin.buttonActiveLow ? (pressed ? 0 : 1) : pressed ? 1 : 0;
      }
      list.push({
        instanceId: mod.instanceId,
        pinId: pin.id,
        key,
        dir: pin.dir,
        hasLocalDriver,
        powered,
        localVal,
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
      } else if (m.dir === 'in' && m.hasLocalDriver) {
        const isWired = wiredPinSet.has(m.key);
        if (!isWired || conflictMode === 'conflict') {
          drivers.push(m.localVal);
          activeDriverSources.push({ kind: 'switch', label: `${m.key}(SW)`, val: m.localVal });
        }
      }
    }

    const resolved = resolveBus(drivers);
    for (const m of members) {
      pinLevels[m.key] = resolved;
    }

    if (resolved === 'X') {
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
