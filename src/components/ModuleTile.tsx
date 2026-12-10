import React from 'react';
import {
  CLOCK_FREQUENCIES,
  getModuleSpec,
  pinKey,
  type ClockFrequencyHz,
  type LogicLevel,
  type PinSpec,
  type PlacedModule,
  type SimulationSnapshot,
  type SwitchConflictMode,
} from '../engine';
import { SevenSegment } from './SevenSegment';

export const TILE_SIZE = 200;

interface ModuleTileProps {
  mod: PlacedModule;
  x: number;
  y: number;
  snapshot: SimulationSnapshot;
  wiredPins: Set<string>;
  conflictMode: SwitchConflictMode;
  activeWireStart: { instanceId: string; pinId: string } | null;
  tracedPins: Set<string>;
  isDragging?: boolean;
  onStartDrag: (e: React.PointerEvent, instanceId: string) => void;
  onPinClick: (e: React.MouseEvent, instanceId: string, pinId: string) => void;
  onToggleSwitch: (instanceId: string, switchKey: string) => void;
  onSetButton: (instanceId: string, buttonKey: string, pressed: boolean) => void;
  onChangeClockHz: (instanceId: string, hz: ClockFrequencyHz) => void;
  onManualStep: () => void;
  onRemoveModule: (instanceId: string) => void;
  onHoverPin: (info: string | null) => void;
}

function ledColor(level: LogicLevel | undefined, powered: boolean): { fill: string; stroke: string; glow?: string } {
  if (!powered) return { fill: '#2a2f3a', stroke: '#475569' };
  if (level === 1) return { fill: '#22c55e', stroke: '#15803d', glow: 'url(#led-glow-green)' };
  if (level === 0) return { fill: '#334155', stroke: '#1e293b' };
  if (level === 'X') return { fill: '#f59e0b', stroke: '#b45309', glow: 'url(#led-glow-amber)' };
  return { fill: '#38bdf8', stroke: '#0369a1' }; // 'Z' High-Z
}

function formatFreq(hz: number): string {
  if (hz >= 1000) return `${hz / 1000}kHz`;
  return `${hz}Hz`;
}

function renderGateSymbol(kind: string, cx: number, cy: number) {
  // Compact crisp IEEE logic gate symbol centered at (cx, cy)
  const stroke = '#111827';
  const fill = '#ffffff';
  switch (kind) {
    case 'quad-and':
      return (
        <g transform={`translate(${cx - 14}, ${cy - 10})`}>
          <path d="M0,0 L12,0 A10,10 0 0,1 12,20 L0,20 Z" fill={fill} stroke={stroke} strokeWidth={1.6} />
          <line x1={-12} y1={5} x2={0} y2={5} stroke={stroke} strokeWidth={1.2} />
          <line x1={-12} y1={15} x2={0} y2={15} stroke={stroke} strokeWidth={1.2} />
          <line x1={22} y1={10} x2={34} y2={10} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case 'quad-nand':
      return (
        <g transform={`translate(${cx - 14}, ${cy - 10})`}>
          <path d="M0,0 L11,0 A10,10 0 0,1 11,20 L0,20 Z" fill={fill} stroke={stroke} strokeWidth={1.6} />
          <circle cx={24} cy={10} r={2.8} fill={fill} stroke={stroke} strokeWidth={1.5} />
          <line x1={-12} y1={5} x2={0} y2={5} stroke={stroke} strokeWidth={1.2} />
          <line x1={-12} y1={15} x2={0} y2={15} stroke={stroke} strokeWidth={1.2} />
          <line x1={27} y1={10} x2={35} y2={10} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case 'quad-or':
      return (
        <g transform={`translate(${cx - 14}, ${cy - 10})`}>
          <path d="M0,0 Q6,10 0,20 L10,20 Q20,20 24,10 Q20,0 10,0 Z" fill={fill} stroke={stroke} strokeWidth={1.6} />
          <line x1={-12} y1={5} x2={3} y2={5} stroke={stroke} strokeWidth={1.2} />
          <line x1={-12} y1={15} x2={3} y2={15} stroke={stroke} strokeWidth={1.2} />
          <line x1={24} y1={10} x2={35} y2={10} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case 'quad-nor':
      return (
        <g transform={`translate(${cx - 15}, ${cy - 10})`}>
          <path d="M0,0 Q6,10 0,20 L9,20 Q18,20 22,10 Q18,0 9,0 Z" fill={fill} stroke={stroke} strokeWidth={1.6} />
          <circle cx={25} cy={10} r={2.8} fill={fill} stroke={stroke} strokeWidth={1.5} />
          <line x1={-11} y1={5} x2={3} y2={5} stroke={stroke} strokeWidth={1.2} />
          <line x1={-11} y1={15} x2={3} y2={15} stroke={stroke} strokeWidth={1.2} />
          <line x1={28} y1={10} x2={36} y2={10} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case 'quad-xor':
      return (
        <g transform={`translate(${cx - 14}, ${cy - 10})`}>
          <path d="M-4,0 Q2,10 -4,20" fill="none" stroke={stroke} strokeWidth={1.5} />
          <path d="M0,0 Q6,10 0,20 L10,20 Q20,20 24,10 Q20,0 10,0 Z" fill={fill} stroke={stroke} strokeWidth={1.6} />
          <line x1={-12} y1={5} x2={0} y2={5} stroke={stroke} strokeWidth={1.2} />
          <line x1={-12} y1={15} x2={0} y2={15} stroke={stroke} strokeWidth={1.2} />
          <line x1={24} y1={10} x2={35} y2={10} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case 'quad-xnor':
      return (
        <g transform={`translate(${cx - 15}, ${cy - 10})`}>
          <path d="M-4,0 Q2,10 -4,20" fill="none" stroke={stroke} strokeWidth={1.5} />
          <path d="M0,0 Q6,10 0,20 L9,20 Q18,20 22,10 Q18,0 9,0 Z" fill={fill} stroke={stroke} strokeWidth={1.6} />
          <circle cx={25} cy={10} r={2.8} fill={fill} stroke={stroke} strokeWidth={1.5} />
          <line x1={-11} y1={5} x2={0} y2={5} stroke={stroke} strokeWidth={1.2} />
          <line x1={-11} y1={15} x2={0} y2={15} stroke={stroke} strokeWidth={1.2} />
          <line x1={28} y1={10} x2={36} y2={10} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    default:
      return null;
  }
}

export const ModuleTile: React.FC<ModuleTileProps> = ({
  mod,
  x,
  y,
  snapshot,
  wiredPins,
  conflictMode,
  activeWireStart,
  tracedPins,
  isDragging = false,
  onStartDrag,
  onPinClick,
  onToggleSwitch,
  onSetButton,
  onChangeClockHz,
  onManualStep,
  onRemoveModule,
  onHoverPin,
}) => {
  const spec = getModuleSpec(mod.moduleId);
  const powered = snapshot.poweredModules.has(mod.instanceId);
  const isRed = spec.pcbColor === 'red';
  const counterState = snapshot.runtime.internalStates[mod.instanceId];

  const handleCycleFreq = (delta: number) => {
    const curr = mod.clockHz ?? 2;
    const idx = CLOCK_FREQUENCIES.indexOf(curr);
    const nextIdx = Math.max(0, Math.min(CLOCK_FREQUENCIES.length - 1, (idx === -1 ? 2 : idx) + delta));
    onChangeClockHz(mod.instanceId, CLOCK_FREQUENCIES[nextIdx]);
  };

  // Determine compact slide-switch position relative to each input pin
  const getSwitchOffset = (pin: PinSpec): { dx: number; dy: number } => {
    if (mod.moduleId === '6') {
      // Bottom row of 8 pins on Module 6 -> switches sit directly below each jack
      return { dx: 0, dy: 21 };
    }
    if (mod.moduleId === 'B2' && pin.group === 'SEL') {
      return { dx: 0, dy: 16 };
    }
    if (mod.moduleId === 'A7*') {
      return { dx: -15, dy: 0 };
    }
    // Default: tactile micro-slide switch sits right next to jack on its left/bottom
    return { dx: -16, dy: 0 };
  };

  return (
    <g
      transform={`translate(${x}, ${y})`}
      opacity={isDragging ? 0.86 : 1}
      style={{ transition: isDragging ? 'none' : 'opacity 0.15s' }}
    >
      {/* Tile drop shadow */}
      <rect x={3} y={5} width={TILE_SIZE - 4} height={TILE_SIZE - 4} rx={10} fill="rgba(0,0,0,0.45)" />

      {/* Main PCB Body */}
      <rect
        x={2}
        y={2}
        width={TILE_SIZE - 4}
        height={TILE_SIZE - 4}
        rx={9}
        fill={isRed ? 'url(#pcb-red-grad)' : 'url(#pcb-white-grad)'}
        stroke={powered ? (isRed ? '#f87171' : '#cbd5e1') : '#475569'}
        strokeWidth={1.6}
      />

      {/* Subtle dim veil when unpowered */}
      {!powered && (
        <rect
          x={2}
          y={2}
          width={TILE_SIZE - 4}
          height={TILE_SIZE - 4}
          rx={9}
          fill="rgba(15, 23, 42, 0.36)"
          pointerEvents="none"
        />
      )}

      {/* Magnetic power edge gold contact pads */}
      {spec.powerInEdges.includes('left') && (
        <g>
          <rect x={0} y={84} width={4} height={32} rx={1.5} fill="#d4a843" stroke="#78350f" strokeWidth={0.6} />
          <text x={7} y={103} fontSize={6.5} fontWeight={800} fill={isRed ? '#fecaca' : '#64748b'}>
            IN
          </text>
        </g>
      )}
      {spec.powerInEdges.includes('top') && (
        <rect x={84} y={0} width={32} height={4} rx={1.5} fill="#d4a843" stroke="#78350f" strokeWidth={0.6} />
      )}
      {spec.powerOutEdges.includes('top') && (
        <rect x={84} y={0} width={32} height={4} rx={1.5} fill="#facc15" stroke="#78350f" strokeWidth={0.6} />
      )}
      {spec.powerOutEdges.includes('right') && (
        <rect x={TILE_SIZE - 4} y={84} width={4} height={32} rx={1.5} fill="#facc15" stroke="#78350f" strokeWidth={0.6} />
      )}
      {spec.powerOutEdges.includes('bottom') && (
        <rect x={84} y={TILE_SIZE - 4} width={32} height={4} rx={1.5} fill="#facc15" stroke="#78350f" strokeWidth={0.6} />
      )}

      {/* Draggable Silkscreen Header Bar */}
      <g
        style={{ cursor: 'grab' }}
        onPointerDown={(e) => onStartDrag(e, mod.instanceId)}
      >
        <rect
          x={5}
          y={5}
          width={TILE_SIZE - 10}
          height={26}
          rx={6}
          fill={isRed ? '#7f1d1d' : '#111827'}
        />
        {/* Module ID badge */}
        <rect
          x={9}
          y={9}
          width={spec.code.length > 2 ? 32 : 24}
          height={18}
          rx={4}
          fill={isRed ? '#ffffff' : '#f8fafc'}
        />
        <text
          x={9 + (spec.code.length > 2 ? 16 : 12)}
          y={21.5}
          textAnchor="middle"
          fontSize={10.5}
          fontWeight={900}
          fontFamily="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
          fill={isRed ? '#991b1b' : '#0f172a'}
        >
          {spec.code}
        </text>

        {/* Short Name & IC part */}
        <text
          x={spec.code.length > 2 ? 46 : 38}
          y={16.5}
          fontSize={9.5}
          fontWeight={800}
          fill="#ffffff"
          letterSpacing={0.3}
        >
          {spec.shortName}
        </text>
        <text
          x={spec.code.length > 2 ? 46 : 38}
          y={26.5}
          fontSize={7.8}
          fontFamily="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
          fill={isRed ? '#fca5a5' : '#94a3b8'}
        >
          {spec.ic}
        </text>

        {/* Power LED indicator in header */}
        <circle
          cx={TILE_SIZE - 32}
          cy={18}
          r={3.5}
          fill={powered ? '#22c55e' : '#334155'}
          stroke="#0f172a"
          strokeWidth={0.8}
          filter={powered ? 'url(#led-glow-green)' : undefined}
        />

        {/* Remove tile button (not on sole Module 0 if user wants, actually allow removing any tile) */}
        <g
          style={{ cursor: 'pointer' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemoveModule(mod.instanceId);
          }}
        >
          <circle cx={TILE_SIZE - 16} cy={18} r={7} fill="rgba(255,255,255,0.12)" />
          <text x={TILE_SIZE - 16} y={21.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#e2e8f0">
            ×
          </text>
        </g>
      </g>

      {/* ==================== MODULE-SPECIFIC FACE ARTWORK ==================== */}

      {/* MODULE 0: Red Power & Clock Supply */}
      {mod.moduleId === '0' && (
        <g>
          {/* Main Power Rocker Switch */}
          <text x={20} y={48} fontSize={8} fontWeight={800} fill="#fecaca">
            5V RAIL
          </text>
          <g
            className="svg-switch"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSwitch(mod.instanceId, 'POWER');
            }}
          >
            <rect
              x={16}
              y={53}
              width={56}
              height={26}
              rx={5}
              fill={(mod.switches['POWER'] ?? 1) === 1 ? '#14532d' : '#1e293b'}
              stroke="#fca5a5"
              strokeWidth={1.2}
            />
            <rect
              x={(mod.switches['POWER'] ?? 1) === 1 ? 44 : 20}
              y={56}
              width={24}
              height={20}
              rx={3.5}
              fill={(mod.switches['POWER'] ?? 1) === 1 ? '#22c55e' : '#64748b'}
            />
            <text
              x={(mod.switches['POWER'] ?? 1) === 1 ? 31 : 57}
              y={69}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight={800}
              fill="#ffffff"
            >
              {(mod.switches['POWER'] ?? 1) === 1 ? 'ON' : 'OFF'}
            </text>
          </g>

          {/* Frequency Dial */}
          <text x={20} y={96} fontSize={8} fontWeight={800} fill="#fecaca">
            CLOCK FREQ
          </text>
          <rect x={16} y={101} width={112} height={26} rx={5} fill="#450a0a" stroke="#f87171" strokeWidth={1} />
          {/* Minus button */}
          <g
            className="svg-button"
            onClick={(e) => {
              e.stopPropagation();
              handleCycleFreq(-1);
            }}
          >
            <rect x={19} y={104} width={22} height={20} rx={3.5} fill="#991b1b" stroke="#fca5a5" strokeWidth={0.8} />
            <text x={30} y={118} textAnchor="middle" fontSize={13} fontWeight={800} fill="#ffffff">
              −
            </text>
          </g>
          {/* Current Hz Display */}
          <text
            x={72}
            y={118}
            textAnchor="middle"
            fontSize={11}
            fontWeight={900}
            fontFamily="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
            fill={powered ? '#fef08a' : '#7f1d1d'}
          >
            {formatFreq(mod.clockHz ?? 2)}
          </text>
          {/* Plus button */}
          <g
            className="svg-button"
            onClick={(e) => {
              e.stopPropagation();
              handleCycleFreq(1);
            }}
          >
            <rect x={103} y={104} width={22} height={20} rx={3.5} fill="#991b1b" stroke="#fca5a5" strokeWidth={0.8} />
            <text x={114} y={118} textAnchor="middle" fontSize={13} fontWeight={800} fill="#ffffff">
              +
            </text>
          </g>

          {/* Manual Step Pushbutton */}
          <g
            className="svg-button"
            onClick={(e) => {
              e.stopPropagation();
              onManualStep();
            }}
          >
            <rect x={16} y={138} width={112} height={32} rx={6} fill="#7f1d1d" stroke="#fca5a5" strokeWidth={1.2} />
            <circle cx={34} cy={154} r={7} fill="#facc15" stroke="#713f12" strokeWidth={1.4} />
            <text x={80} y={158} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#ffffff">
              STEP PULSE 1×
            </text>
          </g>

          {/* UAEU Logo Silkscreen */}
          <text x={18} y={186} fontSize={7.5} fontWeight={600} fill="#fecaca" opacity={0.85}>
            UAEU DLD · 5V OUT ↑→↓
          </text>
        </g>
      )}

      {/* MODULE 6: Dual 7-Segment BCD Display */}
      {mod.moduleId === '6' && (
        <g>
          <rect x={28} y={37} width={144} height={74} rx={6} fill="#14161b" stroke="#334155" strokeWidth={1.3} />
          <SevenSegment
            x={48}
            y={42}
            scale={0.96}
            digit={snapshot.displays[mod.instanceId]?.tensDigit ?? ' '}
            powered={powered}
            conflict={snapshot.displays[mod.instanceId]?.tensConflict}
          />
          <SevenSegment
            x={110}
            y={42}
            scale={0.96}
            digit={snapshot.displays[mod.instanceId]?.onesDigit ?? ' '}
            powered={powered}
            conflict={snapshot.displays[mod.instanceId]?.onesConflict}
          />
          <text x={56} y={123} textAnchor="middle" fontSize={7.2} fontWeight={700} fill="#475569">
            TENS
          </text>
          <text x={144} y={123} textAnchor="middle" fontSize={7.2} fontWeight={700} fill="#475569">
            ONES
          </text>
          <line x1={101} y1={118} x2={101} y2={182} stroke="#cbd5e1" strokeWidth={1} strokeDasharray="2 2" />
        </g>
      )}

      {/* MODULE A9: 4 Logic Switches + 2 Debounced Pushbuttons */}
      {mod.moduleId === 'A9' && (
        <g>
          {(['S0', 'S1', 'S2', 'S3'] as const).map((sw, idx) => {
            const sx = 34 + idx * 44;
            const on = (mod.switches[sw] ?? 0) === 1;
            return (
              <g
                key={sw}
                className="svg-switch"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSwitch(mod.instanceId, sw);
                }}
              >
                <rect x={sx - 12} y={72} width={24} height={30} rx={4} fill="#1e293b" stroke="#475569" strokeWidth={1} />
                <rect
                  x={sx - 9}
                  y={on ? 75 : 88}
                  width={18}
                  height={11}
                  rx={2}
                  fill={on && powered ? '#22c55e' : '#94a3b8'}
                />
                <text x={sx} y={113} textAnchor="middle" fontSize={7.5} fontWeight={700} fill="#334155">
                  {on ? '1' : '0'}
                </text>
              </g>
            );
          })}

          {/* Two Momentary Red Pushbuttons */}
          {(['P0', 'P1'] as const).map((pb, idx) => {
            const bx = idx === 0 ? 61 : 141;
            const pressed = Boolean(mod.buttons?.[pb]);
            return (
              <g
                key={pb}
                className="svg-button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSetButton(mod.instanceId, pb, true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onSetButton(mod.instanceId, pb, false);
                }}
                onPointerLeave={() => {
                  if (pressed) onSetButton(mod.instanceId, pb, false);
                }}
              >
                <rect x={bx - 24} y={121} width={48} height={22} rx={5} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={1} />
                <circle
                  cx={bx - 10}
                  cy={132}
                  r={6.5}
                  fill={pressed ? '#f87171' : '#dc2626'}
                  stroke="#7f1d1d"
                  strokeWidth={1.3}
                />
                <text x={bx + 8} y={135} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#0f172a">
                  {pb}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* MODULE 10: 8-Bit LED Logic Indicator */}
      {mod.moduleId === '10' && (() => {
        const bar = snapshot.ledBars[mod.instanceId] ?? ['Z', 'Z', 'Z', 'Z', 'Z', 'Z', 'Z', 'Z'];
        // Compute numeric value if low nibble or all 8 bits are known (treating Z as 0 for quick hex display only if any bit is 0/1)
        const hasConflict = bar.some((b) => b === 'X');
        const allZ = bar.every((b) => b === 'Z');
        let byteVal = 0;
        bar.forEach((b, i) => {
          if (b === 1) byteVal |= 1 << (7 - i);
        });
        const readout = !powered
          ? 'OFF'
          : hasConflict
            ? 'CONFLICT (X)'
            : allZ
              ? 'HIGH-Z'
              : `0x${byteVal.toString(16).toUpperCase().padStart(2, '0')} · ${byteVal}`;

        return (
          <g>
            {/* Dark LED bar bezel */}
            <rect x={14} y={44} width={172} height={46} rx={6} fill="#111827" stroke="#334155" strokeWidth={1.2} />
            {bar.map((lvl, idx) => {
              const cx = 24 + idx * 22;
              const style = ledColor(lvl, powered);
              return (
                <g key={idx}>
                  <circle cx={cx} cy={64} r={7.2} fill="#0b0f17" stroke="#475569" strokeWidth={1} />
                  <circle
                    cx={cx}
                    cy={64}
                    r={5.5}
                    fill={lvl === 1 && powered ? '#ef4444' : style.fill}
                    filter={lvl === 1 && powered ? 'url(#led-glow-red)' : style.glow}
                  />
                  <text x={cx} y={82} textAnchor="middle" fontSize={6.8} fontWeight={700} fill="#94a3b8">
                    {7 - idx}
                  </text>
                </g>
              );
            })}
            {/* Mini Hex Readout Pill */}
            <rect x={44} y={99} width={112} height={24} rx={5} fill="#0f172a" stroke="#475569" strokeWidth={1} />
            <text
              x={100}
              y={115}
              textAnchor="middle"
              fontSize={11}
              fontWeight={800}
              fontFamily="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
              fill={!powered ? '#475569' : hasConflict ? '#fbbf24' : allZ ? '#38bdf8' : '#4ade80'}
            >
              {readout}
            </text>
            <text x={100} y={136} textAnchor="middle" fontSize={7.2} fontWeight={600} fill="#64748b">
              Probe inputs
            </text>
          </g>
        );
      })()}

      {/* SERIES A QUAD GATES (A1..A6) */}
      {(spec.symbolKind === 'quad-and' ||
        spec.symbolKind === 'quad-or' ||
        spec.symbolKind === 'quad-nand' ||
        spec.symbolKind === 'quad-nor' ||
        spec.symbolKind === 'quad-xor' ||
        spec.symbolKind === 'quad-xnor') && (
        <g>
          {[58, 94, 130, 166].map((rowY, idx) => (
            <g key={idx}>{renderGateSymbol(spec.symbolKind, 122, rowY)}</g>
          ))}
        </g>
      )}

      {/* SERIES A7*: HEX NOT (74HC04D) */}
      {spec.symbolKind === 'hex-not' && (
        <g>
          {[62, 108, 154].map((rowY, idx) => (
            <g key={idx}>
              {/* Left inverter symbol */}
              <g transform={`translate(46, ${rowY - 8})`}>
                <line x1={-12} y1={8} x2={0} y2={8} stroke="#111827" strokeWidth={1.2} />
                <polygon points="0,0 16,8 0,16" fill="#ffffff" stroke="#111827" strokeWidth={1.5} />
                <circle cx={19} cy={8} r={2.6} fill="#ffffff" stroke="#111827" strokeWidth={1.4} />
                <line x1={22} y1={8} x2={32} y2={8} stroke="#111827" strokeWidth={1.2} />
              </g>
              {/* Right inverter symbol */}
              <g transform={`translate(138, ${rowY - 8})`}>
                <line x1={-12} y1={8} x2={0} y2={8} stroke="#111827" strokeWidth={1.2} />
                <polygon points="0,0 16,8 0,16" fill="#ffffff" stroke="#111827" strokeWidth={1.5} />
                <circle cx={19} cy={8} r={2.6} fill="#ffffff" stroke="#111827" strokeWidth={1.4} />
                <line x1={22} y1={8} x2={32} y2={8} stroke="#111827" strokeWidth={1.2} />
              </g>
            </g>
          ))}
        </g>
      )}

      {/* B10: QUAD TRI-STATE BUFFER (74HC125D) */}
      {spec.symbolKind === 'quad-tristate' && (
        <g>
          {[58, 94, 130, 166].map((rowY, idx) => (
            <g key={idx} transform={`translate(110, ${rowY - 9})`}>
              <line x1={-22} y1={9} x2={0} y2={9} stroke="#111827" strokeWidth={1.2} />
              <polygon points="0,0 22,9 0,18" fill="#ffffff" stroke="#111827" strokeWidth={1.6} />
              <line x1={22} y1={9} x2={48} y2={9} stroke="#111827" strokeWidth={1.2} />
              {/* Active-low OE bubble on bottom */}
              <circle cx={10} cy={17} r={2.5} fill="#ffffff" stroke="#111827" strokeWidth={1.3} />
              <text x={32} y={5} fontSize={6.5} fontWeight={800} fill="#475569">
                3S
              </text>
            </g>
          ))}
        </g>
      )}

      {/* SERIES B MSI & SEQUENTIAL IC PACKAGE ARTWORK (B1..B7) */}
      {(spec.symbolKind === 'decoder-3to8' ||
        spec.symbolKind === 'mux-8to1' ||
        spec.symbolKind === 'adder-4bit' ||
        spec.symbolKind === 'dual-dff' ||
        spec.symbolKind === 'dual-jkff' ||
        spec.symbolKind === 'counter-bcd' ||
        spec.symbolKind === 'counter-bin') && (
        <g>
          {/* Central Black SOIC/DIP IC Body */}
          <rect
            x={96}
            y={50}
            width={50}
            height={110}
            rx={4}
            fill="#181c23"
            stroke="#334155"
            strokeWidth={1.4}
          />
          {/* Pin 1 notch */}
          <path d="M115,50 A6,6 0 0,0 127,50" fill="#0f172a" stroke="#475569" strokeWidth={1} />
          {/* IC Gull-wing silver leads */}
          {[62, 76, 90, 104, 118, 132, 146].map((ly) => (
            <g key={ly}>
              <rect x={91} y={ly} width={5} height={4} fill="#cbd5e1" />
              <rect x={146} y={ly} width={5} height={4} fill="#cbd5e1" />
            </g>
          ))}
          {/* Laser-etched IC part number */}
          <text
            x={121}
            y={94}
            textAnchor="middle"
            fontSize={7.8}
            fontWeight={800}
            fontFamily="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
            fill="#e2e8f0"
          >
            {spec.ic}
          </text>
          <text
            x={121}
            y={107}
            textAnchor="middle"
            fontSize={7}
            fontWeight={700}
            fill="#94a3b8"
          >
            {spec.shortName}
          </text>

          {/* Live BCD / Binary Count Mini-Badge on B6 and B7 */}
          {(mod.moduleId === 'B6' || mod.moduleId === 'B7') && (
            <g>
              <rect x={105} y={118} width={32} height={24} rx={4} fill="#0b0f17" stroke="#334155" strokeWidth={1} />
              <text
                x={121}
                y={135}
                textAnchor="middle"
                fontSize={13}
                fontWeight={900}
                fontFamily="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={!powered ? '#475569' : counterState?.countX ? '#f59e0b' : '#4ade80'}
              >
                {!powered
                  ? '--'
                  : counterState?.countX
                    ? 'XX'
                    : mod.moduleId === 'B6'
                      ? String(counterState?.count ?? 0).padStart(2, '0')
                      : `0x${(counterState?.count ?? 0).toString(16).toUpperCase()}`}
              </text>
            </g>
          )}
        </g>
      )}

      {/* ==================== PINS, LOCAL SLIDE SWITCHES & LEDS ==================== */}
      {spec.pins.map((pin) => {
        const pk = pinKey(mod.instanceId, pin.id);
        const level = snapshot.pinLevels[pk];
        const isWired = wiredPins.has(pk);
        const isStart = activeWireStart?.instanceId === mod.instanceId && activeWireStart?.pinId === pin.id;
        const isTraced = tracedPins.has(pk);
        const swVal = (mod.switches[pin.id] ?? pin.defaultSwitch ?? 0) as 0 | 1;
        const swOverridden = Boolean(pin.hasSwitch && isWired && conflictMode === 'override');
        const swOffset = getSwitchOffset(pin);
        const lStyle = ledColor(level, powered);

        return (
          <g key={pin.id}>
            {/* Local tactile slide switch for input pins */}
            {pin.hasSwitch && (
              <g
                className="svg-switch"
                transform={`translate(${pin.x + swOffset.dx}, ${pin.y + swOffset.dy})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSwitch(mod.instanceId, pin.id);
                }}
                onMouseEnter={() =>
                  onHoverPin(
                    `${mod.instanceId}:${pin.id} local switch = ${swVal}${
                      swOverridden ? ' (overridden by jumper wire)' : ''
                    }`,
                  )
                }
                onMouseLeave={() => onHoverPin(null)}
              >
                <rect
                  x={-6}
                  y={-9}
                  width={12}
                  height={18}
                  rx={2.5}
                  fill={swOverridden ? '#cbd5e1' : '#1e293b'}
                  stroke={level === 'X' && conflictMode === 'conflict' && isWired ? '#ef4444' : '#475569'}
                  strokeWidth={1}
                  opacity={swOverridden ? 0.55 : 1}
                />
                <rect
                  x={-4}
                  y={swVal === 1 ? -7 : 1}
                  width={8}
                  height={6}
                  rx={1.5}
                  fill={swOverridden ? '#64748b' : swVal === 1 ? '#22c55e' : '#94a3b8'}
                />
              </g>
            )}

            {/* Status LED beside jack (for non-Module-10 pins) */}
            {pin.hasLed && mod.moduleId !== '10' && (
              <circle
                cx={pin.dir === 'out' ? pin.x - 13 : pin.x + 12}
                cy={pin.y - 7}
                r={2.8}
                fill={lStyle.fill}
                stroke={lStyle.stroke}
                strokeWidth={0.6}
                filter={lStyle.glow}
                pointerEvents="none"
              />
            )}

            {/* Pin Silkscreen Label */}
            <g pointerEvents="none">
              <text
                x={pin.x}
                y={pin.y - 10}
                textAnchor="middle"
                fontSize={7.2}
                fontWeight={800}
                fontFamily="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={isRed ? '#ffffff' : '#1e293b'}
              >
                {pin.label}
              </text>
              {pin.inverted && (
                <line
                  x1={pin.x - pin.label.length * 2.2}
                  y1={pin.y - 16.5}
                  x2={pin.x + pin.label.length * 2.2}
                  y2={pin.y - 16.5}
                  stroke={isRed ? '#ffffff' : '#1e293b'}
                  strokeWidth={0.9}
                />
              )}
            </g>

            {/* Brass-Rimmed Stackable Banana Jack */}
            <g
              className="svg-jack"
              onClick={(e) => {
                e.stopPropagation();
                onPinClick(e, mod.instanceId, pin.id);
              }}
              onMouseEnter={() =>
                onHoverPin(
                  `${spec.code} (${mod.instanceId}) · ${pin.inverted ? '/' : ''}${pin.label} [${pin.dir.toUpperCase()}] = ${
                    powered ? String(level ?? 'Z') : 'UNPOWERED'
                  }  (Click to wire · Alt+Click to trace)`,
                )
              }
              onMouseLeave={() => onHoverPin(null)}
            >
              {/* Active trace or wire-start outer halo */}
              {(isStart || isTraced) && (
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r={10.5}
                  fill="none"
                  stroke={isStart ? '#facc15' : '#38bdf8'}
                  strokeWidth={1.8}
                  strokeDasharray={isStart ? 'none' : '3 2'}
                />
              )}
              {/* Outer brass ring */}
              <circle
                className="jack-ring"
                cx={pin.x}
                cy={pin.y}
                r={7}
                fill={level === 'X' && powered ? '#f59e0b' : '#d4a843'}
                stroke={isWired ? '#0f172a' : '#78350f'}
                strokeWidth={1.3}
              />
              {/* Inner conductive socket bore */}
              <circle
                cx={pin.x}
                cy={pin.y}
                r={3.6}
                fill={powered && level === 1 ? '#16a34a' : '#111827'}
              />
            </g>
          </g>
        );
      })}

      {/* Unpowered Status Badge */}
      {!powered && (
        <g pointerEvents="none">
          <rect x={68} y={88} width={64} height={22} rx={5} fill="rgba(15, 23, 42, 0.9)" stroke="#64748b" strokeWidth={1} />
          <text x={100} y={102.5} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#cbd5e1">
            NO 5V RAIL
          </text>
        </g>
      )}
    </g>
  );
};
