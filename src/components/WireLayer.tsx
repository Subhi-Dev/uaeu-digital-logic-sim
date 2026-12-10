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

export const WIRE_HEX: Record<WireColor, { main: string; highlight: string; dark: string; boot: string }> = {
  yellow: { main: '#f3cb1c', highlight: '#fef08a', dark: '#9c7c08', boot: '#eab308' },
  green: { main: '#16a34a', highlight: '#86efac', dark: '#14532d', boot: '#15803d' },
  blue: { main: '#2563eb', highlight: '#93c5fd', dark: '#1e3a8a', boot: '#1d4ed8' },
  red: { main: '#dc2626', highlight: '#fca5a5', dark: '#7f1d1d', boot: '#b91c1c' },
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

function computeLeadGeometry(x1: number, y1: number, x2: number, y2: number, idx: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  // Natural supple lab jumper loop mimicking 4717.jpg & vid_02.jpg
  const arch = Math.min(92, Math.max(34, dist * 0.34)) + (idx % 4) * 14;
  const spread = ((idx % 4) - 1.5) * 14;
  const cx1 = x1 + dx * 0.22 + spread;
  const cy1 = y1 + dy * 0.18 - arch * 0.52;
  const cx2 = x2 - dx * 0.22 + spread * 0.7;
  const cy2 = y2 - dy * 0.18 - arch * 0.52;

  const angle1 = (Math.atan2(cy1 - y1, cx1 - x1) * 180) / Math.PI;
  const angle2 = (Math.atan2(cy2 - y2, cx2 - x2) * 180) / Math.PI;

  return {
    path: `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`,
    angle1,
    angle2,
  };
}

/** Realistic molded stackable 2mm banana plug boot (matching the yellow/green plug shrouds in 4717.jpg!) */
function renderBananaBoot(
  x: number,
  y: number,
  angleDeg: number,
  palette: { main: string; highlight: string; dark: string; boot: string },
  isStacked: boolean,
  isHigh: boolean,
) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${angleDeg})`} pointerEvents="none">
      {/* Subtle 3D cast shadow on PCB */}
      <rect x={-4} y={-3} width={15} height={9} rx={3} fill="rgba(15,18,24,0.28)" transform="translate(1.5, 2.5)" />
      {/* Molded rectangular strain-relief collar pointing along wire tangent */}
      <rect
        x={-4.5}
        y={-4.5}
        width={14}
        height={9}
        rx={2.8}
        fill={palette.boot}
        stroke={palette.dark}
        strokeWidth={1}
      />
      {/* Grip ribs on molded plug */}
      <line x1={3.5} y1={-3.4} x2={3.5} y2={3.4} stroke={palette.dark} strokeWidth={0.75} opacity={0.65} />
      <line x1={6.2} y1={-3.2} x2={6.2} y2={3.2} stroke={palette.dark} strokeWidth={0.75} opacity={0.65} />
      {/* Glossy top ridge highlight */}
      <line x1={-2} y1={-2.8} x2={7} y2={-2.8} stroke={palette.highlight} strokeWidth={1.1} opacity={0.7} strokeLinecap="round" />
      {/* Stackable top socket bore */}
      <circle
        cx={0}
        cy={0}
        r={isStacked ? 3.5 : 2.8}
        fill={palette.main}
        stroke={palette.dark}
        strokeWidth={0.9}
      />
      <circle cx={0} cy={0} r={1.5} fill={isHigh ? '#ffffff' : '#18191c'} opacity={isHigh ? 0.9 : 0.75} />
    </g>
  );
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

  let previewGeom: { path: string; angle1: number; angle2: number } | null = null;
  let previewStart: { x: number; y: number } | null = null;
  if (activeWireStart && pointerPos) {
    const startMod = modById.get(activeWireStart.instanceId);
    if (startMod) {
      previewStart = getPinBoardPos(startMod, activeWireStart.pinId, boardPadX, boardPadTop, cellGap);
      if (previewStart) {
        previewGeom = computeLeadGeometry(previewStart.x, previewStart.y, pointerPos.x, pointerPos.y, 0);
      }
    }
  }

  return (
    <g opacity={dimWires ? 0.24 : 0.98} style={{ transition: 'opacity 0.15s' }}>
      {wires.map((wire, idx) => {
        const m1 = modById.get(wire.fromModule);
        const m2 = modById.get(wire.toModule);
        if (!m1 || !m2) return null;
        const p1 = getPinBoardPos(m1, wire.fromPin, boardPadX, boardPadTop, cellGap);
        const p2 = getPinBoardPos(m2, wire.toPin, boardPadX, boardPadTop, cellGap);
        if (!p1 || !p2) return null;

        const geom = computeLeadGeometry(p1.x, p1.y, p2.x, p2.y, idx);
        const palette = WIRE_HEX[wire.color];
        const level: LogicLevel = snapshot.pinLevels[pinKey(wire.fromModule, wire.fromPin)] ?? 'Z';
        const isHigh = level === 1;
        const isConflict = level === 'X';
        const isZ = level === 'Z';

        const stackA = (pinWireCount.get(pinKey(wire.fromModule, wire.fromPin)) ?? 1) > 1;
        const stackB = (pinWireCount.get(pinKey(wire.toModule, wire.toPin)) ?? 1) > 1;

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
            {/* Generous hit path */}
            <path d={geom.path} fill="none" stroke="transparent" strokeWidth={15} strokeLinecap="round" />

            {/* Soft physical 3D shadow cast onto the PCBs below */}
            <path
              d={geom.path}
              fill="none"
              stroke="rgba(15, 18, 24, 0.28)"
              strokeWidth={6.5}
              strokeLinecap="round"
              transform="translate(2.5, 6.5)"
              filter="url(#wire-shadow-blur)"
              pointerEvents="none"
            />

            {isConflict && (
              <path
                d={geom.path}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={9}
                strokeOpacity={0.55}
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}

            {/* Outer dark jacket edge */}
            <path d={geom.path} fill="none" stroke={palette.dark} strokeWidth={5.4} strokeLinecap="round" pointerEvents="none" />

            {/* Glossy PVC wire jacket */}
            <path
              d={geom.path}
              fill="none"
              stroke={palette.main}
              strokeWidth={3.8}
              strokeDasharray={isZ ? '6 4' : undefined}
              strokeLinecap="round"
              pointerEvents="none"
            />

            {/* Specular cylindrical sheen */}
            <path
              d={geom.path}
              fill="none"
              stroke={palette.highlight}
              strokeWidth={1.15}
              strokeOpacity={isHigh ? 0.9 : 0.55}
              strokeLinecap="round"
              transform="translate(-0.6, -0.7)"
              pointerEvents="none"
            />

            {/* Molded stackable banana plug boots at both ends */}
            {renderBananaBoot(p1.x, p1.y, geom.angle1, palette, stackA, isHigh)}
            {renderBananaBoot(p2.x, p2.y, geom.angle2, palette, stackB, isHigh)}
          </g>
        );
      })}

      {previewGeom && previewStart && pointerPos && (
        <g pointerEvents="none">
          <path
            d={previewGeom.path}
            fill="none"
            stroke={WIRE_HEX[activeWireColor].main}
            strokeWidth={3.8}
            strokeDasharray="6 4"
            strokeLinecap="round"
          />
          {renderBananaBoot(previewStart.x, previewStart.y, previewGeom.angle1, WIRE_HEX[activeWireColor], false, true)}
          <circle cx={pointerPos.x} cy={pointerPos.y} r={4.5} fill={WIRE_HEX[activeWireColor].highlight} stroke={WIRE_HEX[activeWireColor].dark} strokeWidth={1} />
        </g>
      )}
    </g>
  );
};
