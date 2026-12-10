import React, { useState } from 'react';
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
  highlightedNetPins: Set<string>;
  onRemoveWire: (wireId: string) => void;
  onHoverWire: (info: string | null, hoveredPinKey?: string | null) => void;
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

/**
 * Generates graceful, physically distinct lab jumper lead arcs that fan cleanly
 * across parallel buses (like the 4 yellow B6->Module 6 leads in 4717.jpg).
 */
function computeLeadGeometry(x1: number, y1: number, x2: number, y2: number, idx: number, totalParallel: number, parallelSlot: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;

  // Perpendicular normal for clean bus fanning so parallel wires never pile on top of each other
  const nx = -dy / dist;
  const ny = dx / dist;
  const slotCentered = totalParallel > 1 ? parallelSlot - (totalParallel - 1) / 2 : 0;
  const fanOffset = slotCentered * 18;

  // Gentle organic upward/sideways arch matching real braided 2mm banana leads
  const arch = Math.min(86, Math.max(28, dist * 0.28)) + (idx % 3) * 6;
  const cx1 = x1 + dx * 0.26 + nx * (fanOffset + arch * 0.28);
  const cy1 = y1 + dy * 0.24 + ny * (fanOffset + arch * 0.28) - arch * 0.22;
  const cx2 = x2 - dx * 0.26 + nx * (fanOffset + arch * 0.22);
  const cy2 = y2 - dy * 0.24 + ny * (fanOffset + arch * 0.22) - arch * 0.22;

  const angle1 = (Math.atan2(cy1 - y1, cx1 - x1) * 180) / Math.PI;
  const angle2 = (Math.atan2(cy2 - y2, cx2 - x2) * 180) / Math.PI;

  return {
    path: `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`,
    angle1,
    angle2,
  };
}

/** Realistic molded stackable 2mm banana plug boot with grip ribs */
function renderBananaBoot(
  x: number,
  y: number,
  angleDeg: number,
  palette: { main: string; highlight: string; dark: string; boot: string },
  isStacked: boolean,
  isHigh: boolean,
  isHovered: boolean,
) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${angleDeg})`} pointerEvents="none">
      <rect x={-4} y={-3} width={15} height={9} rx={3} fill="rgba(15,18,24,0.28)" transform="translate(1.5, 2.5)" />
      <rect
        x={-4.5}
        y={-4.5}
        width={14}
        height={9}
        rx={2.8}
        fill={isHovered ? '#ef4444' : palette.boot}
        stroke={isHovered ? '#7f1d1d' : palette.dark}
        strokeWidth={1}
      />
      <line x1={3.5} y1={-3.4} x2={3.5} y2={3.4} stroke={palette.dark} strokeWidth={0.75} opacity={0.65} />
      <line x1={6.2} y1={-3.2} x2={6.2} y2={3.2} stroke={palette.dark} strokeWidth={0.75} opacity={0.65} />
      <line x1={-2} y1={-2.8} x2={7} y2={-2.8} stroke={palette.highlight} strokeWidth={1.1} opacity={0.7} strokeLinecap="round" />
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
  highlightedNetPins,
  onRemoveWire,
  onHoverWire,
}) => {
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const modById = new Map(modules.map((m) => [m.instanceId, m]));

  const pinWireCount = new Map<string, number>();
  // Group wires connecting the same unordered pair of modules so buses fan out cleanly
  const modulePairCounts = new Map<string, number>();
  const modulePairSeen = new Map<string, number>();

  for (const w of wires) {
    const a = pinKey(w.fromModule, w.fromPin);
    const b = pinKey(w.toModule, w.toPin);
    pinWireCount.set(a, (pinWireCount.get(a) ?? 0) + 1);
    pinWireCount.set(b, (pinWireCount.get(b) ?? 0) + 1);
    const pairKey = [w.fromModule, w.toModule].sort().join('--');
    modulePairCounts.set(pairKey, (modulePairCounts.get(pairKey) ?? 0) + 1);
  }

  let previewGeom: { path: string; angle1: number; angle2: number } | null = null;
  let previewStart: { x: number; y: number } | null = null;
  if (activeWireStart && pointerPos) {
    const startMod = modById.get(activeWireStart.instanceId);
    if (startMod) {
      previewStart = getPinBoardPos(startMod, activeWireStart.pinId, boardPadX, boardPadTop, cellGap);
      if (previewStart) {
        previewGeom = computeLeadGeometry(previewStart.x, previewStart.y, pointerPos.x, pointerPos.y, 0, 1, 0);
      }
    }
  }

  const hasNetHighlight = highlightedNetPins.size > 0;

  return (
    <g opacity={dimWires ? 0.24 : 0.98} style={{ transition: 'opacity 0.15s' }}>
      {wires.map((wire, idx) => {
        const m1 = modById.get(wire.fromModule);
        const m2 = modById.get(wire.toModule);
        if (!m1 || !m2) return null;
        const p1 = getPinBoardPos(m1, wire.fromPin, boardPadX, boardPadTop, cellGap);
        const p2 = getPinBoardPos(m2, wire.toPin, boardPadX, boardPadTop, cellGap);
        if (!p1 || !p2) return null;

        const pairKey = [wire.fromModule, wire.toModule].sort().join('--');
        const slot = modulePairSeen.get(pairKey) ?? 0;
        modulePairSeen.set(pairKey, slot + 1);
        const totalParallel = modulePairCounts.get(pairKey) ?? 1;

        const geom = computeLeadGeometry(p1.x, p1.y, p2.x, p2.y, idx, totalParallel, slot);
        const palette = WIRE_HEX[wire.color];
        const pkFrom = pinKey(wire.fromModule, wire.fromPin);
        const pkTo = pinKey(wire.toModule, wire.toPin);
        const level: LogicLevel = snapshot.pinLevels[pkFrom] ?? 'Z';
        const isHigh = level === 1;
        const isConflict = level === 'X';
        const isZ = level === 'Z';

        const stackA = (pinWireCount.get(pkFrom) ?? 1) > 1;
        const stackB = (pinWireCount.get(pkTo) ?? 1) > 1;
        const isOnHighlightedNet = highlightedNetPins.has(pkFrom) || highlightedNetPins.has(pkTo);
        const isHovered = hoveredWireId === wire.id;
        const wireOpacity = hasNetHighlight && !isOnHighlightedNet ? 0.28 : 1;

        return (
          <g
            key={wire.id}
            className="svg-wire-hit"
            opacity={wireOpacity}
            style={{ transition: 'opacity 140ms ease' }}
            onClick={(e) => {
              e.stopPropagation();
              setHoveredWireId(null);
              onRemoveWire(wire.id);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setHoveredWireId(null);
              onRemoveWire(wire.id);
            }}
            onMouseEnter={() => {
              setHoveredWireId(wire.id);
              onHoverWire(
                `Lead: ${wire.fromModule}:${wire.fromPin} ↔ ${wire.toModule}:${wire.toPin} · Level = ${String(level)} (Click to unplug)`,
                pkFrom,
              );
            }}
            onMouseLeave={() => {
              setHoveredWireId(null);
              onHoverWire(null, null);
            }}
          >
            <path d={geom.path} fill="none" stroke="transparent" strokeWidth={15} strokeLinecap="round" />

            {/* Soft 3D wire shadow on PCB */}
            <path
              d={geom.path}
              fill="none"
              stroke="rgba(15, 18, 24, 0.26)"
              strokeWidth={6.4}
              strokeLinecap="round"
              transform="translate(2.5, 6)"
              filter="url(#wire-shadow-blur)"
              pointerEvents="none"
            />

            {/* Net highlight or conflict halo */}
            {(isConflict || isOnHighlightedNet) && (
              <path
                d={geom.path}
                fill="none"
                stroke={isConflict ? '#f59e0b' : isHovered ? '#ef4444' : '#38bdf8'}
                strokeWidth={9}
                strokeOpacity={isConflict ? 0.55 : 0.42}
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}

            {/* Outer insulation edge */}
            <path
              d={geom.path}
              fill="none"
              stroke={isHovered ? '#991b1b' : palette.dark}
              strokeWidth={5.4}
              strokeLinecap="round"
              pointerEvents="none"
            />

            {/* Main PVC jacket */}
            <path
              d={geom.path}
              fill="none"
              stroke={palette.main}
              strokeWidth={3.8}
              strokeDasharray={isZ ? '6 4' : undefined}
              strokeLinecap="round"
              pointerEvents="none"
            />

            {/* Cylindrical specular sheen */}
            <path
              d={geom.path}
              fill="none"
              stroke={palette.highlight}
              strokeWidth={1.15}
              strokeOpacity={isHigh ? 0.92 : 0.55}
              strokeLinecap="round"
              transform="translate(-0.6, -0.7)"
              pointerEvents="none"
            />

            {renderBananaBoot(p1.x, p1.y, geom.angle1, palette, stackA, isHigh, isHovered)}
            {renderBananaBoot(p2.x, p2.y, geom.angle2, palette, stackB, isHigh, isHovered)}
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
          {renderBananaBoot(previewStart.x, previewStart.y, previewGeom.angle1, WIRE_HEX[activeWireColor], false, true, false)}
          <circle
            cx={pointerPos.x}
            cy={pointerPos.y}
            r={4.5}
            fill={WIRE_HEX[activeWireColor].highlight}
            stroke={WIRE_HEX[activeWireColor].dark}
            strokeWidth={1}
          />
        </g>
      )}
    </g>
  );
};
