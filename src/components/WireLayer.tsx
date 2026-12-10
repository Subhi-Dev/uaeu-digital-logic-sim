import React from 'react';
import {
  getModuleSpec,
  pinKey,
  TILE_H,
  TILE_W,
  type LogicLevel,
  type PlacedModule,
  type SimulationSnapshot,
  type Wire,
  type WireColor,
} from '../engine';

export const WIRE_HEX: Record<WireColor, { main: string; highlight: string; dark: string }> = {
  yellow: { main: '#f0c419', highlight: '#fef08a', dark: '#9a7808' },
  green: { main: '#16a34a', highlight: '#86efac', dark: '#14532d' },
  blue: { main: '#2563eb', highlight: '#93c5fd', dark: '#1e3a8a' },
  red: { main: '#dc2626', highlight: '#fca5a5', dark: '#7f1d1d' },
};

export interface WireLayerProps {
  modules: PlacedModule[];
  wires: Wire[];
  snapshot: SimulationSnapshot;
  dimWires: boolean;
  boardPadX: number;
  boardPadTop: number;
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
  boardPadX: number,
  boardPadTop: number,
  cellGap: number,
): { x: number; y: number } | null {
  const spec = getModuleSpec(mod.moduleId);
  const pin = spec.pins.find((p) => p.id === pinId);
  if (!pin) return null;
  const tileX = boardPadX + mod.col * (TILE_W + cellGap);
  const tileY = boardPadTop + mod.row * (TILE_H + cellGap);
  return { x: tileX + pin.x, y: tileY + pin.y };
}

function makeLeadCurve(x1: number, y1: number, x2: number, y2: number, idx: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  // Natural supple lab jumper lead arc (matches the gentle looping yellow/green leads in 4717.jpg)
  const arch = Math.min(82, Math.max(28, dist * 0.28)) + (idx % 4) * 8;
  const fanX = (idx % 2 === 0 ? -1 : 1) * (10 + (idx % 3) * 8);
  const cx1 = x1 + dx * 0.25 + fanX;
  const cy1 = y1 + dy * 0.25 - arch * 0.45;
  const cx2 = x2 - dx * 0.25 + fanX;
  const cy2 = y2 - dy * 0.25 - arch * 0.45;
  return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
}

export const WireLayer: React.FC<WireLayerProps> = ({
  modules,
  wires,
  snapshot,
  dimWires,
  boardPadX,
  boardPadTop,
  cellGap,
  activeWireStart,
  pointerPos,
  activeWireColor,
  onRemoveWire,
  onHoverWire,
}) => {
  const modById = new Map(modules.map((m) => [m.instanceId, m]));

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
      previewStart = getPinBoardPos(startMod, activeWireStart.pinId, boardPadX, boardPadTop, cellGap);
      if (previewStart) {
        previewPath = makeLeadCurve(previewStart.x, previewStart.y, pointerPos.x, pointerPos.y, 0);
      }
    }
  }

  return (
    <g opacity={dimWires ? 0.26 : 0.96} style={{ transition: 'opacity 0.15s' }}>
      {wires.map((wire, idx) => {
        const m1 = modById.get(wire.fromModule);
        const m2 = modById.get(wire.toModule);
        if (!m1 || !m2) return null;
        const p1 = getPinBoardPos(m1, wire.fromPin, boardPadX, boardPadTop, cellGap);
        const p2 = getPinBoardPos(m2, wire.toPin, boardPadX, boardPadTop, cellGap);
        if (!p1 || !p2) return null;

        const path = makeLeadCurve(p1.x, p1.y, p2.x, p2.y, idx);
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
                `Lead: ${wire.fromModule}:${wire.fromPin} ↔ ${wire.toModule}:${wire.toPin} · Level = ${String(level)} (Click lead to unplug)`,
              )
            }
            onMouseLeave={() => onHoverWire(null)}
          >
            {/* Wide hit area */}
            <path d={path} fill="none" stroke="transparent" strokeWidth={14} strokeLinecap="round" />

            {/* Soft physical lead shadow on white PCB */}
            <path
              d={path}
              fill="none"
              stroke="rgba(15, 18, 24, 0.26)"
              strokeWidth={6}
              strokeLinecap="round"
              transform="translate(1.5, 4.5)"
              pointerEvents="none"
            />

            {isConflict && (
              <path
                d={path}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={8.5}
                strokeOpacity={0.5}
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}

            {/* Insulation outline */}
            <path d={path} fill="none" stroke={palette.dark} strokeWidth={5} strokeLinecap="round" pointerEvents="none" />

            {/* Main PVC jacket */}
            <path
              d={path}
              fill="none"
              stroke={palette.main}
              strokeWidth={3.5}
              strokeDasharray={isZ ? '6 4' : undefined}
              strokeLinecap="round"
              pointerEvents="none"
            />

            {/* Specular sheen */}
            <path
              d={path}
              fill="none"
              stroke={palette.highlight}
              strokeWidth={1}
              strokeOpacity={isHigh ? 0.85 : 0.45}
              strokeLinecap="round"
              pointerEvents="none"
            />

            {/* Molded stackable banana plug boots */}
            <circle
              cx={p1.x}
              cy={p1.y}
              r={stackA > 1 ? 6.4 : 5.4}
              fill={palette.main}
              stroke={palette.dark}
              strokeWidth={1.4}
              pointerEvents="none"
            />
            <circle cx={p1.x} cy={p1.y} r={2} fill={isHigh ? '#ffffff' : '#18191c'} pointerEvents="none" />

            <circle
              cx={p2.x}
              cy={p2.y}
              r={stackB > 1 ? 6.4 : 5.4}
              fill={palette.main}
              stroke={palette.dark}
              strokeWidth={1.4}
              pointerEvents="none"
            />
            <circle cx={p2.x} cy={p2.y} r={2} fill={isHigh ? '#ffffff' : '#18191c'} pointerEvents="none" />
          </g>
        );
      })}

      {previewPath && previewStart && pointerPos && (
        <g pointerEvents="none">
          <path
            d={previewPath}
            fill="none"
            stroke={WIRE_HEX[activeWireColor].main}
            strokeWidth={3.8}
            strokeDasharray="6 4"
            strokeLinecap="round"
          />
          <circle
            cx={previewStart.x}
            cy={previewStart.y}
            r={5.5}
            fill={WIRE_HEX[activeWireColor].main}
            stroke="#18191c"
            strokeWidth={1.4}
          />
          <circle cx={pointerPos.x} cy={pointerPos.y} r={4.5} fill={WIRE_HEX[activeWireColor].highlight} />
        </g>
      )}
    </g>
  );
};
