import { MODULE_BY_ID } from './modules';
import type { PlacedModule, PowerEdge, PowerSeam } from './types';

export interface PowerPropagationResult {
  poweredModules: Set<string>;
  activeSeams: PowerSeam[];
}

function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

/**
 * BFS magnetic edge power propagation starting from all enabled Module 0 instances.
 *
 * Physical UAEU kit power rules:
 * - Module 0 has Power OUT on: top, right, bottom (no left OUT).
 * - All other modules have Power IN on: left, top; Power OUT on: right, bottom.
 * - A tile directly above Module 0 receives power from Module 0's top magnetic contact.
 * - Standard tiles strictly propagate rightward (OUT right -> neighbor IN left)
 *   and downward (OUT bottom -> neighbor IN top). No leftward or upward backfeeding.
 */
export function propagateMagneticPower(modules: PlacedModule[]): PowerPropagationResult {
  const byCell = new Map<string, PlacedModule>();
  for (const mod of modules) {
    byCell.set(cellKey(mod.col, mod.row), mod);
  }

  const poweredModules = new Set<string>();
  const activeSeams: PowerSeam[] = [];
  const seamSet = new Set<string>();
  const queue: PlacedModule[] = [];

  for (const mod of modules) {
    if (mod.moduleId === '0' && (mod.switches['POWER'] ?? 1) === 1) {
      poweredModules.add(mod.instanceId);
      queue.push(mod);
    }
  }

  const edgeVectors: Record<'top' | 'right' | 'bottom', { dc: number; dr: number; requiredIn: PowerEdge | null }> = {
    top: { dc: 0, dr: -1, requiredIn: null }, // Module 0 top rail feeds any tile snapped directly above it
    right: { dc: 1, dr: 0, requiredIn: 'left' },
    bottom: { dc: 0, dr: 1, requiredIn: 'top' },
  };

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentSpec = MODULE_BY_ID[current.moduleId];

    for (const outEdge of currentSpec.powerOutEdges) {
      if (outEdge === 'left') continue;
      const vec = edgeVectors[outEdge];
      const neighbor = byCell.get(cellKey(current.col + vec.dc, current.row + vec.dr));
      if (!neighbor) continue;
      if (neighbor.moduleId === '0') continue; // Power sources do not consume rail power

      const neighborSpec = MODULE_BY_ID[neighbor.moduleId];
      // For right/bottom edges, neighbor must accept IN on left/top respectively.
      // For Module 0's top edge, any non-0 tile directly above Module 0 receives power.
      const canReceive =
        outEdge === 'top'
          ? current.moduleId === '0'
          : vec.requiredIn !== null && neighborSpec.powerInEdges.includes(vec.requiredIn);

      if (!canReceive) continue;

      const seamKey = `${current.instanceId}:${outEdge}:${neighbor.instanceId}`;
      if (!seamSet.has(seamKey)) {
        seamSet.add(seamKey);
        activeSeams.push({
          fromModule: current.instanceId,
          toModule: neighbor.instanceId,
          fromCol: current.col,
          fromRow: current.row,
          edge: outEdge,
        });
      }

      if (!poweredModules.has(neighbor.instanceId)) {
        poweredModules.add(neighbor.instanceId);
        queue.push(neighbor);
      }
    }
  }

  return { poweredModules, activeSeams };
}
