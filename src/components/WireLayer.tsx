import React from 'react';
import {
  getModuleSpec,
  pinKey,
  type LogicLevel,
  type PlacedModule,
  type SimulationSnapshot,
  type Wire,
  type WireColor,
} from '../engine';
import { TILE_SIZE } from './ModuleTile';

export const WIRE_HEX: Record<WireColor, { main: string; highlight: string; dark: string }> = {
  yellow: { main: '#facc15', highlight: '#fef08a', dark: '#a16207' },
  green: { main: '#22c55e', highlight: '#86efac', dark: '#15803d' },
  blue: { main: '#3b82f6', highlight: '#93c5fd', dark: '#1d4ed8' },
  red: { main: '#ef4444', highlight: '#fca5a5', dark: '#b91c1c' },
};

export interface WireLayerProps {
  modules: PlacedModule[];
  wires: Wire[];
  snapshot: SimulationSnapshot;
  dimWires: boolean;
  boardPadding: number;
  cellGap: number;
  activeWireStart: { instanceId: string; pinId: string } | null;
  pointerPos: { x: number; y: number } | null;
  activeWireColor: WireColor;
  onRemoveWire: (wireId: string) => void;
  onHoverWire: (info: string | null) => void;
}

export function getPinBoardPos(
  mod: PlacedModule,
  pinId: string,
  boardPadding: number,
  cellGap: number,
): { x: number; y: number } | null {
  const spec = getModuleSpec(mod.moduleId);
  const pin = spec.pins.find((p) => p.id === pinId);
  if (!pin) return null;
  const tileX = boardPadding + mod.col * (TILE_SIZE + cellGap);
  const tileY = boardPadding + mod.row * (TILE_SIZE + cellGap);
  return { x: tileX + pin.x, y: tileY + pin.y };
}

function makeCatenaryPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  indexOffset: number,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  // Natural lab jumper wire droop + subtle fan separation so parallel leads stay distinct
  const droop = Math.min(72, Math.max(22, dist * 0.24)) + (indexOffset % 3) * 9;
  const sideBias = ((indexOffset % 2 === 0 ? 1 : -1) * (indexOffset % 3) * 5);
  const cx1 = x1 + dx * 0.28 + sideBias;
  const cy1 = y1 + dy * 0.22 + droop;
  const cx2 = x2 - dx * 0.28 + sideBias;
  const cy2 = y2 - dy * 0.22 + droop;
  return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
}

export const WireLayer: React.FC<WireLayerProps> = ({
  modules,
  wires,
  snapshot,
  dimWires,
  boardPadding,
  cellGap,
  activeWireStart,
  pointerPos,
  activeWireColor,
  onRemoveWire,
  onHoverWire,
}) => {
  const modById = new Map(modules.map((m) => [m.instanceId, m]));

  // Count stack depth per pin to show crisp stacked jack boots
  const pinWireCount = new Map<string, number>();
  for (const w of wires) {
    const a = pinKey(w.fromModule, w.fromPin);
    const b = pinKey(w.toModule, w.toPin);
    pinWireCount.set(a, (pinWireCount.get(a) ?? 0) + 1);
    pinWireCount.set(b, (pinWireCount.get(b) ?? 0) + 1);
  }

  let previewPath: string | null = null;
  let previewStart: { x: number; y: number } | null = null;
  if (activeWireStart && pointerPos) {
    const startMod = modById.get(activeWireStart.instanceId);
    if (startMod) {
      previewStart = getPinBoardPos(startMod, activeWireStart.pinId, boardPadding, cellGap);
      if (previewStart) {
        previewPath = makeCatenaryPath(previewStart.x, previewStart.y, pointerPos.x, pointerPos.y, 0);
      }
    }
  }

  return (
    <g opacity={dimWires ? 0.26 : 0.96} style={{ transition: 'opacity 0.15s' }}>
      {wires.map((wire, idx) => {
        const m1 = modById.get(wire.fromModule);
        const m2 = modById.get(wire.toModule);
        if (!m1 || !m2) return null;
        const p1 = getPinBoardPos(m1, wire.fromPin, boardPadding, cellGap);
        const p2 = getPinBoardPos(m2, wire.toPin, boardPadding, cellGap);
        if (!p1 || !p2) return null;

        const path = makeCatenaryPath(p1.x, p1.y, p2.x, p2.y, idx);
        const palette = WIRE_HEX[wire.color];
        const level: LogicLevel = snapshot.pinLevels[pinKey(wire.fromModule, wire.fromPin)] ?? 'Z';
        const isHigh = level === 1;
        const isConflict = level === 'X';
        const isZ = level === 'Z';

        const stackA = pinWireCount.get(pinKey(wire.fromModule, wire.fromPin)) ?? 1;
        const stackB = pinWireCount.get(pinKey(wire.toModule, wire.toPin)) ?? 1;

        return (
          <g
            key={wire.id}
            className="svg-wire-hit"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveWire(wire.id);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onRemoveWire(wire.id);
            }}
            onMouseEnter={() =>
              onHoverWire(
                `Wire: ${wire.fromModule}:${wire.fromPin} ↔ ${wire.toModule}:${wire.toPin} · Level = ${String(level)}  (Click wire to unplug)`,
              )
            }
            onMouseLeave={() => onHoverWire(null)}
          >
            {/* Invisible wide hit-target for effortless unplugging */}
            <path d={path} fill="none" stroke="transparent" strokeWidth={14} strokeLinecap="round" />

            {/* Wire drop shadow */}
            <path
              d={path}
              fill="none"
              stroke="rgba(0,0,0,0.55)"
              strokeWidth={6.5}
              strokeLinecap="round"
              transform="translate(0, 4)"
              pointerEvents="none"
            />

            {/* Conflict or HIGH signal outer aura */}
            {(isConflict || isHigh) && (
              <path
                d={path}
                fill="none"
                stroke={isConflict ? '#f59e0b' : '#ffffff'}
                strokeWidth={isConflict ? 8.5 : 6.2}
                strokeOpacity={isConflict ? 0.55 : 0.25}
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}

            {/* Outer dark insulation border */}
            <path
              d={path}
              fill="none"
              stroke={palette.dark}
              strokeWidth={5.2}
              strokeLinecap="round"
              pointerEvents="none"
            />

            {/* Main wire jacket */}
            <path
              d={path}
              fill="none"
              stroke={palette.main}
              strokeWidth={3.6}
              strokeDasharray={isZ ? '7 4' : undefined}
              strokeLinecap="round"
              pointerEvents="none"
            />

            {/* Specular rubber sheen */}
            <path
              d={path}
              fill="none"
              stroke={palette.highlight}
              strokeWidth={1.1}
              strokeOpacity={isHigh ? 0.9 : 0.45}
              strokeLinecap="round"
              pointerEvents="none"
            />

            {/* Molded stackable banana plug boots at both endpoints */}
            <circle
              cx={p1.x}
              cy={p1.y}
              r={stackA > 1 ? 6.2 : 5}
              fill={palette.main}
              stroke={palette.dark}
              strokeWidth={1.5}
              pointerEvents="none"
            />
            <circle cx={p1.x} cy={p1.y} r={2} fill={isHigh ? '#ffffff' : '#111827'} pointerEvents="none" />

            <circle
              cx={p2.x}
              cy={p2.y}
              r={stackB > 1 ? 6.2 : 5}
              fill={palette.main}
              stroke={palette.dark}
              strokeWidth={1.5}
              pointerEvents="none"
            />
            <circle cx={p2.x} cy={p2.y} r={2} fill={isHigh ? '#ffffff' : '#111827'} pointerEvents="none" />
          </g>
        );
      })}

      {/* Live rubber-band wire preview while connecting */}
      {previewPath && previewStart && pointerPos && (
        <g pointerEvents="none">
          <path
            d={previewPath}
            fill="none"
            stroke={WIRE_HEX[activeWireColor].main}
            strokeWidth={4}
            strokeDasharray="6 4"
            strokeLinecap="round"
          />
          <circle cx={previewStart.x} cy={previewStart.y} r={5.5} fill={WIRE_HEX[activeWireColor].main} stroke="#ffffff" strokeWidth={1.5} />
          <circle cx={pointerPos.x} cy={pointerPos.y} r={4.5} fill={WIRE_HEX[activeWireColor].highlight} />
        </g>
      )}
    </g>
  );
};
