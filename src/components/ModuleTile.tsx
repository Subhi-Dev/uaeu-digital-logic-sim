import React from 'react';
import {
  CLOCK_FREQUENCIES,
  getModuleSpec,
  pinKey,
  TILE_H,
  TILE_W,
  type ClockFrequencyHz,
  type LogicLevel,
  type PinSpec,
  type PlacedModule,
  type SimulationSnapshot,
  type SwitchConflictMode,
} from '../engine';
import { SevenSegment } from './SevenSegment';

export { TILE_W, TILE_H };

interface ModuleTileProps {
  mod: PlacedModule;
  x: number;
  y: number;
  snapshot: SimulationSnapshot;
  wiredPins: Set<string>;
  conflictMode: SwitchConflictMode;
  activeWireStart: { instanceId: string; pinId: string } | null;
  tracedPins: Set<string>;
  highlightedNetPins?: Set<string>;
  isDragging?: boolean;
  onStartDrag: (e: React.PointerEvent, instanceId: string) => void;
  onPinClick: (e: React.MouseEvent, instanceId: string, pinId: string) => void;
  onToggleSwitch: (instanceId: string, switchKey: string) => void;
  onSetButton: (instanceId: string, buttonKey: string, pressed: boolean) => void;
  onChangeClockHz: (instanceId: string, hz: ClockFrequencyHz) => void;
  onManualStep: () => void;
  onRemoveModule: (instanceId: string) => void;
  onHoverPin: (info: string | null, hoveredPinKey?: string | null) => void;
}

const DIAL_TABLE: Array<{ pos: number; hz: ClockFrequencyHz; label: string }> = [
  { pos: 6, hz: 1000, label: '1K HZ' },
  { pos: 5, hz: 100, label: '100 HZ' },
  { pos: 4, hz: 10, label: '10 HZ' },
  { pos: 3, hz: 2, label: '2 HZ' },
  { pos: 2, hz: 1, label: '1 HZ' },
  { pos: 1, hz: 0.5, label: '0.5 HZ' },
];

function dialPosForHz(hz: ClockFrequencyHz): number {
  switch (hz) {
    case 0:
      return 0;
    case 0.5:
      return 1;
    case 1:
      return 2;
    case 2:
      return 3;
    case 10:
      return 4;
    case 100:
      return 5;
    case 1000:
      return 6;
    case 10000:
      return 7;
  }
}

/** Sculpted stepped bumper casing matching the real 3D-printed UAEU module shell (4722.jpg, 4725.jpg) */
const SHELL_PATH =
  'M 11,2 L 62,2 L 66,0 L 114,0 L 118,2 L 169,2 Q 178,2 178,11 L 178,128 L 180,132 L 180,168 L 178,172 L 178,289 Q 178,298 169,298 L 118,298 L 114,300 L 66,300 L 62,298 L 11,298 Q 2,298 2,289 L 2,172 L 0,168 L 0,132 L 2,128 L 2,11 Q 2,2 11,2 Z';

/** Realistic 0805 red SMD LED soldered directly onto the white PCB with soft solder-mask bloom */
function renderSmdLed(
  cx: number,
  cy: number,
  level: LogicLevel | undefined,
  powered: boolean,
  refLabel?: string,
) {
  const isHigh = powered && level === 1;
  const isConflict = powered && level === 'X';
  const isZ = powered && level === 'Z';
  const coreFill = isHigh ? '#ff1f38' : isConflict ? '#f59e0b' : isZ ? '#94a3b8' : '#b8b0b0';
  return (
    <g transform={`translate(${cx}, ${cy})`} pointerEvents="none">
      {/* Warm crimson PCB reflection halo when glowing */}
      {isHigh && <circle cx={0} cy={0} r={7.5} fill="#ff1f38" opacity={0.22} />}
      {/* Tinned solder pads */}
      <rect x={-4.6} y={-2.2} width={9.2} height={4.4} rx={0.7} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.35} />
      {/* White ceramic SMD housing */}
      <rect x={-3.2} y={-2} width={6.4} height={4} rx={0.5} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.35} />
      {/* LED die */}
      <rect
        x={-2.1}
        y={-1.4}
        width={4.2}
        height={2.8}
        rx={0.5}
        fill={coreFill}
        filter={isHigh ? 'url(#led-glow-red)' : isConflict ? 'url(#led-glow-amber)' : undefined}
      />
      {isHigh && <rect x={-1.1} y={-0.7} width={2.2} height={1.4} rx={0.3} fill="#ffd4dc" opacity={0.85} />}
      {refLabel && (
        <text x={0} y={6.8} textAnchor="middle" fontSize={3.6} fontWeight={600} fill="#64748b">
          {refLabel}
        </text>
      )}
    </g>
  );
}

/** Realistic stamped-steel horizontal SPDT micro slide switch with 0 / 1 silkscreen & solder tabs */
function renderSlideSwitch(
  cx: number,
  cy: number,
  val: 0 | 1,
  overridden: boolean,
  conflict: boolean,
  reversed: boolean,
  onClick: (e: React.MouseEvent) => void,
  onEnter: () => void,
  onLeave: () => void,
) {
  const knobRight = reversed ? val === 0 : val === 1;
  return (
    <g
      className="svg-switch"
      transform={`translate(${cx}, ${cy})`}
      onClick={onClick}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      {/* 0 / 1 silkscreen above switch */}
      <text x={-5.5} y={-7.4} textAnchor="middle" fontSize={5.8} fontWeight={600} fill="#334155">
        {reversed ? '1' : '0'}
      </text>
      <text x={5.5} y={-7.4} textAnchor="middle" fontSize={5.8} fontWeight={600} fill="#334155">
        {reversed ? '0' : '1'}
      </text>
      {/* Tiny metallic PCB solder tabs (top & bottom) */}
      <rect x={-8.5} y={-6.4} width={2.4} height={12.8} rx={0.4} fill="#9ca3af" />
      <rect x={-1.2} y={-6.4} width={2.4} height={12.8} rx={0.4} fill="#9ca3af" />
      <rect x={6.1} y={-6.4} width={2.4} height={12.8} rx={0.4} fill="#9ca3af" />
      {/* Stamped brushed steel frame */}
      <rect
        x={-11.2}
        y={-5.2}
        width={22.4}
        height={10.4}
        rx={1.2}
        fill={overridden ? '#d8dde4' : 'url(#steel-switch-grad)'}
        stroke={conflict ? '#dc2626' : '#4b5563'}
        strokeWidth={conflict ? 1.2 : 0.65}
      />
      {/* Recessed dark inner slot */}
      <rect x={-8.4} y={-2.8} width={16.8} height={5.6} rx={0.8} fill="#181a1f" />
      {/* Ribbed black sliding actuator */}
      <rect
        x={knobRight ? 0.4 : -7.4}
        y={-3.6}
        width={7}
        height={7.2}
        rx={0.9}
        fill={overridden ? '#64748b' : '#111317'}
        stroke="#4b5563"
        strokeWidth={0.45}
      />
      <line x1={knobRight ? 2.6 : -5.2} y1={-2.3} x2={knobRight ? 2.6 : -5.2} y2={2.3} stroke="#6b7280" strokeWidth={0.55} />
      <line x1={knobRight ? 4.8 : -3} y1={-2.3} x2={knobRight ? 4.8 : -3} y2={2.3} stroke="#6b7280" strokeWidth={0.55} />
    </g>
  );
}

/** Realistic 6×6mm tactile pushbutton (metallic housing + 4 corner rivets + round plunger) */
function renderTactileButton(
  cx: number,
  cy: number,
  pressed: boolean,
  onDown: (e: React.PointerEvent) => void,
  onUp: (e: React.PointerEvent) => void,
  onEnter: () => void,
  onLeave: () => void,
) {
  return (
    <g
      className="svg-button"
      transform={`translate(${cx}, ${cy})`}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerLeave={() => {
        if (pressed) onUp({ stopPropagation() {} } as React.PointerEvent);
        onLeave();
      }}
      onMouseEnter={onEnter}
    >
      {/* Subtle 3D shadow */}
      <rect x={-6.4} y={-5.8} width={13.6} height={13.6} rx={1.6} fill="rgba(15,18,24,0.22)" />
      {/* 4 Gull-wing solder legs */}
      <rect x={-8.4} y={-5.4} width={16.8} height={2.2} fill="#9ca3af" />
      <rect x={-8.4} y={3.2} width={16.8} height={2.2} fill="#9ca3af" />
      {/* Square metallic steel top plate */}
      <rect x={-6.8} y={-6.8} width={13.6} height={13.6} rx={1.4} fill="url(#steel-switch-grad)" stroke="#4b5563" strokeWidth={0.7} />
      {/* 4 Heat-staked black corner rivets */}
      <circle cx={-4.6} cy={-4.6} r={0.95} fill="#1f2329" />
      <circle cx={4.6} cy={-4.6} r={0.95} fill="#1f2329" />
      <circle cx={-4.6} cy={4.6} r={0.95} fill="#1f2329" />
      <circle cx={4.6} cy={4.6} r={0.95} fill="#1f2329" />
      {/* Round cream/charcoal tactile plunger matching 4717.jpg & 4726.jpg */}
      <circle
        cx={0}
        cy={0}
        r={pressed ? 3.7 : 4.2}
        fill={pressed ? '#22c55e' : '#3d414a'}
        stroke="#111317"
        strokeWidth={0.7}
      />
      <circle cx={-1} cy={-1} r={1.4} fill="rgba(255,255,255,0.22)" pointerEvents="none" />
    </g>
  );
}

/** Crisp IEEE Logic Gate symbols drawn on white PCB silkscreen */
function renderGateArtwork(kind: string, yA: number, yB: number, yY: number) {
  const stroke = '#16171a';
  const gx = 92;
  const gTop = yY - 14;
  return (
    <g pointerEvents="none">
      <line x1={30} y1={yA} x2={96} y2={yA} stroke={stroke} strokeWidth={1.1} />
      <line x1={30} y1={yB} x2={96} y2={yB} stroke={stroke} strokeWidth={1.1} />
      <line x1={124} y1={yY} x2={152} y2={yY} stroke={stroke} strokeWidth={1.1} />

      {kind === 'quad-and' && (
        <path
          d={`M ${gx},${gTop} L ${gx + 16},${gTop} A 14,14 0 0,1 ${gx + 16},${gTop + 28} L ${gx},${gTop + 28} Z`}
          fill="#eef0f3"
          stroke={stroke}
          strokeWidth={1.5}
        />
      )}
      {kind === 'quad-nand' && (
        <g>
          <path
            d={`M ${gx},${gTop} L ${gx + 14},${gTop} A 14,14 0 0,1 ${gx + 14},${gTop + 28} L ${gx},${gTop + 28} Z`}
            fill="#eef0f3"
            stroke={stroke}
            strokeWidth={1.5}
          />
          <circle cx={gx + 31.2} cy={yY} r={3} fill="#eef0f3" stroke={stroke} strokeWidth={1.4} />
        </g>
      )}
      {kind === 'quad-or' && (
        <path
          d={`M ${gx - 2},${gTop} Q ${gx + 7},${yY} ${gx - 2},${gTop + 28} L ${gx + 12},${gTop + 28} Q ${gx + 26},${gTop + 28} ${gx + 32},${yY} Q ${gx + 26},${gTop} ${gx + 12},${gTop} Z`}
          fill="#eef0f3"
          stroke={stroke}
          strokeWidth={1.5}
        />
      )}
      {kind === 'quad-nor' && (
        <g>
          <path
            d={`M ${gx - 2},${gTop} Q ${gx + 7},${yY} ${gx - 2},${gTop + 28} L ${gx + 10},${gTop + 28} Q ${gx + 23},${gTop + 28} ${gx + 29},${yY} Q ${gx + 23},${gTop} ${gx + 10},${gTop} Z`}
            fill="#eef0f3"
            stroke={stroke}
            strokeWidth={1.5}
          />
          <circle cx={gx + 32.2} cy={yY} r={3} fill="#eef0f3" stroke={stroke} strokeWidth={1.4} />
        </g>
      )}
      {kind === 'quad-xor' && (
        <g>
          <path
            d={`M ${gx - 6},${gTop} Q ${gx + 3},${yY} ${gx - 6},${gTop + 28}`}
            fill="none"
            stroke={stroke}
            strokeWidth={1.4}
          />
          <path
            d={`M ${gx - 1},${gTop} Q ${gx + 8},${yY} ${gx - 1},${gTop + 28} L ${gx + 12},${gTop + 28} Q ${gx + 26},${gTop + 28} ${gx + 32},${yY} Q ${gx + 26},${gTop} ${gx + 12},${gTop} Z`}
            fill="#eef0f3"
            stroke={stroke}
            strokeWidth={1.5}
          />
        </g>
      )}
      {kind === 'quad-xnor' && (
        <g>
          <path
            d={`M ${gx - 6},${gTop} Q ${gx + 3},${yY} ${gx - 6},${gTop + 28}`}
            fill="none"
            stroke={stroke}
            strokeWidth={1.4}
          />
          <path
            d={`M ${gx - 1},${gTop} Q ${gx + 8},${yY} ${gx - 1},${gTop + 28} L ${gx + 10},${gTop + 28} Q ${gx + 23},${gTop + 28} ${gx + 29},${yY} Q ${gx + 23},${gTop} ${gx + 10},${gTop} Z`}
            fill="#eef0f3"
            stroke={stroke}
            strokeWidth={1.5}
          />
          <circle cx={gx + 32.2} cy={yY} r={3} fill="#eef0f3" stroke={stroke} strokeWidth={1.4} />
        </g>
      )}
    </g>
  );
}

/** Tiny ground symbol used on A9, 10, and Module 0 */
function renderGroundSymbol(cx: number, cy: number) {
  return (
    <g transform={`translate(${cx}, ${cy})`} stroke="#16171a" strokeWidth={0.9} pointerEvents="none">
      <line x1={0} y1={0} x2={0} y2={4.5} />
      <line x1={-4} y1={4.5} x2={4} y2={4.5} />
      <line x1={-2.5} y1={6.5} x2={2.5} y2={6.5} />
      <line x1={-1.2} y1={8.5} x2={1.2} y2={8.5} />
    </g>
  );
}

/** Authentic 7-segment capsule outline schematic on bottom-right of Module 6 (matching 4717.jpg) */
function renderMiniSevenSegDiagram(x: number, y: number) {
  return (
    <g transform={`translate(${x}, ${y})`} fill="none" stroke="#16171a" strokeWidth={0.95} pointerEvents="none">
      <rect x={0} y={0} width={34} height={74} rx={2} strokeWidth={1.1} />
      {/* 7 capsule bars a..g */}
      <rect x={9} y={10} width={16} height={3.5} rx={1.6} />
      <rect x={25.5} y={14} width={3.5} height={19} rx={1.6} />
      <rect x={25.5} y={39} width={3.5} height={19} rx={1.6} />
      <rect x={9} y={59} width={16} height={3.5} rx={1.6} />
      <rect x={5} y={39} width={3.5} height={19} rx={1.6} />
      <rect x={5} y={14} width={3.5} height={19} rx={1.6} />
      <rect x={9} y={34.5} width={16} height={3.5} rx={1.6} />
      <circle cx={30.5} cy={62} r={1.6} />
    </g>
  );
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
  highlightedNetPins,
  isDragging = false,
  onStartDrag,
  onPinClick,
  onToggleSwitch,
  onSetButton,
  onChangeClockHz,
  onRemoveModule,
  onHoverPin,
}) => {
  const spec = getModuleSpec(mod.moduleId);
  const powered = snapshot.poweredModules.has(mod.instanceId);
  const isRedFrame = spec.frameColor === 'red';
  const hasSplitBand = mod.moduleId === 'B4' || mod.moduleId === 'B6' || mod.moduleId === 'B7';
  const isAdderTopBand = mod.moduleId === 'B5';

  const handleCycleDial = () => {
    const curr = mod.clockHz ?? 2;
    const idx = CLOCK_FREQUENCIES.indexOf(curr);
    const nextIdx = (idx + 1) % CLOCK_FREQUENCIES.length;
    onChangeClockHz(mod.instanceId, CLOCK_FREQUENCIES[nextIdx]);
  };

  const renderPinLabel = (pin: PinSpec) => {
    let lx = pin.x;
    let ly = pin.y - 9.5;
    let anchor: 'start' | 'middle' | 'end' = 'middle';

    if (mod.moduleId === '0') {
      if (pin.id === 'CLK') {
        lx = pin.x - 4;
        ly = pin.y - 12;
        anchor = 'middle';
      } else {
        return null;
      }
    } else if (mod.moduleId === '6') {
      lx = pin.x + 15;
      ly = pin.y + 3;
      anchor = 'start';
    } else if (mod.moduleId === 'A9' || mod.moduleId === '10') {
      return null;
    } else if (
      mod.moduleId === 'A1' ||
      mod.moduleId === 'A2' ||
      mod.moduleId === 'A3' ||
      mod.moduleId === 'A4' ||
      mod.moduleId === 'A5' ||
      mod.moduleId === 'A6' ||
      mod.moduleId === 'A7*'
    ) {
      if (pin.dir === 'in') {
        lx = 83;
        ly = pin.y - 4.5;
        anchor = 'start';
      } else {
        lx = 138;
        ly = pin.y - 5.5;
        anchor = 'middle';
      }
    } else if (mod.moduleId === 'B10') {
      if (pin.id.startsWith('A')) {
        lx = 84;
        ly = pin.y - 4.5;
        anchor = 'start';
      } else if (pin.id.startsWith('nEN')) {
        lx = 98;
        ly = pin.y + 8.5;
        anchor = 'middle';
      } else {
        lx = 138;
        ly = pin.y - 5.5;
        anchor = 'middle';
      }
    } else if (mod.moduleId === 'B4') {
      if (pin.group === 'A' || pin.group === 'B') {
        lx = 74;
        ly = pin.y - 6;
        anchor = 'middle';
      } else if (pin.group === 'OUT') {
        lx = 133;
        ly = pin.y - 6;
        anchor = 'middle';
      } else {
        lx = 108;
        ly = pin.y - 6;
        anchor = 'middle';
      }
    } else if (mod.moduleId === 'B5') {
      if (pin.dir === 'in') {
        lx = 75;
        ly = pin.y - 5;
        anchor = 'middle';
      } else {
        lx = 136;
        ly = pin.y - 5.5;
        anchor = 'middle';
      }
    } else if (mod.moduleId === 'B6' || mod.moduleId === 'B7') {
      if (pin.group === 'PRESET' || pin.group === 'OUT' || pin.group === 'TC') {
        return null;
      }
      lx = pin.id.startsWith('CLK') ? 44 : 52;
      ly = pin.id.startsWith('CLK') ? pin.y - 6 : pin.y - 9;
      anchor = 'middle';
    } else if (mod.moduleId === 'B1' || mod.moduleId === 'B2' || mod.moduleId === 'B3') {
      if (pin.id.endsWith('SET') || pin.id.endsWith('RST')) {
        lx = 54;
        ly = pin.y + 13;
        anchor = 'middle';
      } else {
        return null;
      }
    }

    return (
      <g pointerEvents="none">
        <text
          x={lx}
          y={ly}
          textAnchor={anchor}
          fontSize={6.5}
          fontWeight={700}
          fontFamily="'IBM Plex Sans', sans-serif"
          fill="#16171a"
        >
          {pin.label}
        </text>
        {pin.inverted && (
          <line
            x1={anchor === 'middle' ? lx - pin.label.length * 2.1 : lx}
            y1={ly - 6.2}
            x2={anchor === 'middle' ? lx + pin.label.length * 2.1 : lx + pin.label.length * 4.2}
            y2={ly - 6.2}
            stroke="#16171a"
            strokeWidth={0.85}
          />
        )}
      </g>
    );
  };

  return (
    <g
      className="tile-group"
      transform={`translate(${x}, ${y})`}
      opacity={isDragging ? 0.88 : 1}
      style={{ transition: isDragging ? 'none' : 'opacity 0.14s' }}
    >
      {/* Realistic physical DC barrel plug & cord entering Module 0's left DC IN port (matching 4717.jpg) */}
      {mod.moduleId === '0' && mod.col === 0 && !isDragging && (
        <g pointerEvents="none">
          {/* Cord shadow */}
          <path d="M -52,154 L -8,154" stroke="rgba(0,0,0,0.28)" strokeWidth={7} strokeLinecap="round" />
          {/* Black insulated cord exiting left bezel */}
          <path d="M -52,150 L -18,150" stroke="#18191c" strokeWidth={5.5} strokeLinecap="round" />
          <path d="M -52,148.8 L -18,148.8" stroke="#3f434c" strokeWidth={1.1} strokeLinecap="round" />
          {/* Molded barrel plug strain-relief collar */}
          <rect x={-22} y={144} width={14} height={12} rx={2.5} fill="#1f2228" stroke="#0c0d0f" strokeWidth={0.9} />
          <line x1={-18} y1={145} x2={-18} y2={155} stroke="#3f434c" strokeWidth={0.9} />
          <line x1={-14} y1={145} x2={-14} y2={155} stroke="#3f434c" strokeWidth={0.9} />
          {/* Barrel sleeve seated in DC jack */}
          <rect x={-8} y={145.5} width={9} height={9} rx={1.2} fill="#141518" stroke="#0c0d0f" strokeWidth={0.7} />
        </g>
      )}

      {/* Grounded 3D module drop shadow on the white magnetic board */}
      <path d={SHELL_PATH} fill="rgba(15, 18, 24, 0.3)" transform="translate(2, 4.5)" />

      {/* Sculpted 3D-printed/molded bumper shell (Crimson Red for Module 0, Matte Charcoal for all others) */}
      <path
        d={SHELL_PATH}
        fill={isRedFrame ? 'url(#shell-red-grad)' : 'url(#shell-black-grad)'}
        stroke={isRedFrame ? '#9e2115' : '#0b0c0e'}
        strokeWidth={1.1}
      />

      {/* Subtle top-left rim highlight on the molded shell */}
      <path
        d={SHELL_PATH}
        fill="none"
        stroke={isRedFrame ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)'}
        strokeWidth={0.8}
        transform="translate(0.5, 0.5) scale(0.994)"
        pointerEvents="none"
      />

      {/* Matte white fiberglass PCB inset inside bumper shell */}
      <rect
        x={7}
        y={7}
        width={TILE_W - 14}
        height={TILE_H - 14}
        rx={5.5}
        fill="url(#pcb-white-grad)"
        stroke={isRedFrame ? '#8f1d14' : '#2d3036'}
        strokeWidth={0.85}
      />

      {/* Top & Bottom Magnetic Contact Tabs (+ IN - / + OUT -) with macro pogo-pin & magnet detail (4723.jpg) */}
      <g pointerEvents="none">
        <rect x={68} y={5.5} width={44} height={11} rx={2} fill="#16171a" />
        {/* Tiny recessed magnetic pogo pins at very top edge */}
        <circle cx={81} cy={2.6} r={1.6} fill="#64748b" stroke="#0f1012" strokeWidth={0.4} />
        <circle cx={99} cy={2.6} r={1.6} fill="#64748b" stroke="#0f1012" strokeWidth={0.4} />
        <circle cx={88} cy={2.6} r={0.9} fill="#eab308" />
        <circle cx={92} cy={2.6} r={0.9} fill="#eab308" />
        <text x={75} y={13.5} textAnchor="middle" fontSize={7} fontWeight={800} fill="#ffffff">
          +
        </text>
        <text x={90} y={13} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#e2e8f0">
          {mod.moduleId === '0' ? 'OUT' : 'IN'}
        </text>
        <text x={105} y={13.5} textAnchor="middle" fontSize={7} fontWeight={800} fill="#ffffff">
          −
        </text>

        <rect x={68} y={TILE_H - 16.5} width={44} height={11} rx={2} fill="#16171a" />
        {/* Tiny recessed magnetic pogo pins at very bottom edge */}
        <circle cx={81} cy={TILE_H - 2.6} r={1.6} fill="#64748b" stroke="#0f1012" strokeWidth={0.4} />
        <circle cx={99} cy={TILE_H - 2.6} r={1.6} fill="#64748b" stroke="#0f1012" strokeWidth={0.4} />
        <circle cx={88} cy={TILE_H - 2.6} r={0.9} fill="#eab308" />
        <circle cx={92} cy={TILE_H - 2.6} r={0.9} fill="#eab308" />
        <text x={75} y={TILE_H - 9} textAnchor="middle" fontSize={7} fontWeight={800} fill="#ffffff">
          +
        </text>
        <text x={90} y={TILE_H - 9.5} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#e2e8f0">
          OUT
        </text>
        <text x={105} y={TILE_H - 9} textAnchor="middle" fontSize={7} fontWeight={800} fill="#ffffff">
          −
        </text>

        {/* 4 Black Phillips mounting screws */}
        {[
          [56, 15],
          [124, 15],
          [56, TILE_H - 15],
          [124, TILE_H - 15],
        ].map(([sx, sy], i) => (
          <g key={i} transform={`translate(${sx}, ${sy})`}>
            <circle cx={0} cy={0} r={4.3} fill="#1b1d22" stroke="#475569" strokeWidth={0.5} />
            <circle cx={-0.8} cy={-0.8} r={2.2} fill="rgba(255,255,255,0.06)" />
            <line x1={-2.3} y1={0} x2={2.3} y2={0} stroke="#52525b" strokeWidth={0.95} />
            <line x1={0} y1={-2.3} x2={0} y2={2.3} stroke="#52525b" strokeWidth={0.95} />
          </g>
        ))}

        {/* Bottom-left UAEU wordmark + Bottom-right 4.0 Industry District emblem */}
        <text
          x={14}
          y={TILE_H - 11}
          fontSize={10}
          fontWeight={800}
          letterSpacing={-0.3}
          fontFamily="'IBM Plex Sans', sans-serif"
          fill="#111317"
        >
          UAEU
        </text>
        <g transform={`translate(144, ${TILE_H - 25})`}>
          <rect x={0} y={0} width={22} height={13} rx={1.5} fill="#111317" />
          <text x={11} y={10} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#ffffff">
            4.0
          </text>
          <text x={11} y={17.5} textAnchor="middle" fontSize={3.6} fontWeight={700} fill="#334155">
            INDUSTRY DISTRICT
          </text>
        </g>
      </g>

      {/* ==================== CENTER BLACK HORIZONTAL BAND (DRAG HANDLE) ==================== */}
      {!hasSplitBand && !isAdderTopBand && (
        <g style={{ cursor: 'grab' }} onPointerDown={(e) => onStartDrag(e, mod.instanceId)}>
          <rect x={7} y={134} width={TILE_W - 14} height={32} fill="#151619" />
          {mod.moduleId !== '0' ? (
            <g pointerEvents="none">
              <text x={11.5} y={142} fontSize={5.5} fontWeight={700} fill="#cbd5e1">
                −
              </text>
              <text x={10.5} y={152} fontSize={4.8} fontWeight={700} fill="#cbd5e1">
                IN
              </text>
              <text x={11.5} y={163} fontSize={6.5} fontWeight={700} fill="#cbd5e1">
                +
              </text>
            </g>
          ) : (
            <text x={11} y={153} fontSize={4.8} fontWeight={700} fill="#cbd5e1" pointerEvents="none">
              DC
            </text>
          )}

          {/* Bright Green PWR SMD LED */}
          <g transform="translate(23, 149)" pointerEvents="none">
            {powered && <circle cx={0} cy={0} r={8} fill="#22c55e" opacity={0.28} />}
            <rect x={-3.4} y={-2.4} width={6.8} height={4.8} rx={0.8} fill="#334155" />
            <rect
              x={-2.2}
              y={-1.6}
              width={4.4}
              height={3.2}
              rx={0.6}
              fill={powered ? '#22c55e' : '#1e293b'}
              filter={powered ? 'url(#led-glow-green)' : undefined}
            />
            {powered && <rect x={-1} y={-0.8} width={2} height={1.6} rx={0.3} fill="#dcfce7" opacity={0.9} />}
            <text x={0} y={10.5} textAnchor="middle" fontSize={4.5} fontWeight={700} fill="#cbd5e1">
              PWR
            </text>
          </g>

          {/* White Rounded-Square Module Code Badge */}
          <rect x={33} y={140} width={spec.code.length > 2 ? 25 : 21} height={20} rx={2.5} fill="#ffffff" />
          <text
            x={33 + (spec.code.length > 2 ? 12.5 : 10.5)}
            y={154}
            textAnchor="middle"
            fontSize={11.5}
            fontWeight={800}
            fontFamily="'IBM Plex Sans', sans-serif"
            fill="#111317"
          >
            {spec.code}
          </text>

          {/* Module Title & IC Part Number */}
          <text
            x={spec.code.length > 2 ? 109 : 106}
            y={149}
            textAnchor="middle"
            fontSize={8.2}
            fontWeight={700}
            fill="#ffffff"
          >
            {spec.pcbTitle}
          </text>
          <text
            x={spec.code.length > 2 ? 109 : 106}
            y={159.5}
            textAnchor="middle"
            fontSize={6.4}
            fontWeight={500}
            fill="#cbd5e1"
          >
            {spec.pcbSubtitle}
          </text>

          <g pointerEvents="none">
            <text x={165.5} y={142} fontSize={5.5} fontWeight={700} fill="#cbd5e1">
              −
            </text>
            <text x={160.5} y={152} fontSize={4.5} fontWeight={700} fill="#cbd5e1">
              OUT
            </text>
            <text x={165.5} y={163} fontSize={6.5} fontWeight={700} fill="#cbd5e1">
              +
            </text>
          </g>
        </g>
      )}

      {/* SPLIT BLACK BAND FOR B4 (Comparator), B6 (BCD Counter), B7 (4-Bit Counter) */}
      {hasSplitBand && (
        <g style={{ cursor: 'grab' }} onPointerDown={(e) => onStartDrag(e, mod.instanceId)}>
          <rect x={7} y={134} width={70} height={36} fill="#151619" />
          <g transform="translate(18, 150)" pointerEvents="none">
            {powered && <circle cx={0} cy={0} r={7.5} fill="#22c55e" opacity={0.28} />}
            <rect
              x={-2.2}
              y={-1.6}
              width={4.4}
              height={3.2}
              rx={0.6}
              fill={powered ? '#22c55e' : '#1e293b'}
              filter={powered ? 'url(#led-glow-green)' : undefined}
            />
            {powered && <rect x={-1} y={-0.8} width={2} height={1.6} rx={0.3} fill="#dcfce7" opacity={0.9} />}
            <text x={0} y={10} textAnchor="middle" fontSize={4.4} fontWeight={700} fill="#cbd5e1">
              PWR
            </text>
          </g>
          <text x={50} y={147} textAnchor="middle" fontSize={6.2} fontWeight={700} fill="#ffffff">
            {mod.moduleId === 'B4' ? 'DIGITAL' : mod.moduleId === 'B6' ? 'BCD' : '4-BIT'}
          </text>
          <text x={50} y={155} textAnchor="middle" fontSize={6.2} fontWeight={700} fill="#ffffff">
            {mod.moduleId === 'B4' ? 'COMPARATOR' : 'COUNTER'}
          </text>
          <text x={50} y={164} textAnchor="middle" fontSize={5.2} fill="#cbd5e1">
            {spec.pcbSubtitle}
          </text>

          <rect x={111} y={134} width={62} height={36} fill="#151619" />
          <rect x={126} y={141} width={26} height={22} rx={2.5} fill="#ffffff" />
          <text x={139} y={156.5} textAnchor="middle" fontSize={12} fontWeight={800} fill="#111317">
            {spec.code}
          </text>
          <text x={160} y={154} fontSize={4.5} fontWeight={700} fill="#cbd5e1">
            OUT
          </text>
        </g>
      )}

      {/* TOP-RIGHT BLACK HEADER FOR B5 (4-Bit Adder matching 4717.jpg) */}
      {isAdderTopBand && (
        <g style={{ cursor: 'grab' }} onPointerDown={(e) => onStartDrag(e, mod.instanceId)}>
          <rect x={115} y={30} width={56} height={40} rx={3} fill="#151619" />
          <rect x={119} y={35} width={18} height={16} rx={2} fill="#ffffff" />
          <text x={128} y={46.5} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111317">
            B5
          </text>
          <text x={154} y={42} textAnchor="middle" fontSize={5.8} fontWeight={700} fill="#ffffff">
            Adder
          </text>
          <text x={154} y={49.5} textAnchor="middle" fontSize={5.8} fontWeight={700} fill="#ffffff">
            Module
          </text>
          <text x={143} y={63} textAnchor="middle" fontSize={5.4} fontWeight={600} fill="#e2e8f0">
            CD74HC283E
          </text>
          <g transform="translate(22, 166)" pointerEvents="none">
            {powered && <circle cx={0} cy={0} r={7.5} fill="#22c55e" opacity={0.28} />}
            <rect
              x={-2.2}
              y={-1.6}
              width={4.4}
              height={3.2}
              rx={0.6}
              fill={powered ? '#22c55e' : '#1e293b'}
              filter={powered ? 'url(#led-glow-green)' : undefined}
            />
          </g>
        </g>
      )}

      {/* Hover-only clean eject button (invisible at rest so PCB looks 100% physical hardware!) */}
      <g
        className="tile-eject"
        style={{ cursor: 'pointer' }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onRemoveModule(mod.instanceId);
        }}
      >
        <circle cx={163} cy={17} r={7} fill="#16171a" stroke="#ffffff" strokeWidth={1} />
        <text x={163} y={20.2} textAnchor="middle" fontSize={10} fontWeight={700} fill="#ffffff">
          ×
        </text>
      </g>

      {/* ==================== MODULE-SPECIFIC EXACT PCB ARTWORK ==================== */}

      {/* MODULE 0: POWER Module with Clock Generator V1.2 (exact match to 4725.jpg!) */}
      {mod.moduleId === '0' && (() => {
        const pwrOn = (mod.switches['POWER'] ?? 1) === 1;
        const currHz = mod.clockHz ?? 2;
        const dialPos = dialPosForHz(currHz);
        const angleDeg = -90 + dialPos * 36;

        return (
          <g>
            {/* Top-left DC SUPPLY bordered card */}
            <rect x={14} y={24} width={78} height={95} rx={3} fill="none" stroke="#16171a" strokeWidth={1.05} />
            <rect x={17} y={27} width={72} height={18} rx={2.5} fill="#16171a" />
            <text x={53} y={36} textAnchor="middle" fontSize={7.5} fontWeight={800} fill="#ffffff">
              12-25V
            </text>
            <text x={53} y={42.5} textAnchor="middle" fontSize={4.8} fontWeight={600} fill="#cbd5e1">
              DC SUPPLY
            </text>

            {/* POWER LED ON */}
            <text x={30} y={59} textAnchor="middle" fontSize={4.4} fontWeight={700} fill="#334155">
              POWER LED
            </text>
            <line x1={30} y1={61} x2={30} y2={65} stroke="#334155" strokeWidth={0.6} />
            {pwrOn && <circle cx={30} cy={70} r={7} fill="#22c55e" opacity={0.28} />}
            <rect
              x={27.5}
              y={68}
              width={5}
              height={4}
              rx={0.6}
              fill={pwrOn ? '#22c55e' : '#94a3b8'}
              filter={pwrOn ? 'url(#led-glow-green)' : undefined}
            />
            <text x={30} y={81} textAnchor="middle" fontSize={6} fontWeight={700} fill="#16171a">
              ON
            </text>

            {/* Tactile Black Rocker POWER SWITCH with 3+3 solder pins (4725.jpg) */}
            <text x={66} y={59} textAnchor="middle" fontSize={4.4} fontWeight={700} fill="#334155">
              SWITCH
            </text>
            <g
              className="svg-switch"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSwitch(mod.instanceId, 'POWER');
              }}
            >
              {/* Top & bottom 3 silver solder pins */}
              {[60, 66, 72].map((px) => (
                <g key={px}>
                  <rect x={px - 1} y={62} width={2} height={3} fill="#9ca3af" />
                  <rect x={px - 1} y={82} width={2} height={3} fill="#9ca3af" />
                </g>
              ))}
              <rect x={54} y={64.5} width={24} height={18} rx={2.2} fill="#16171a" stroke="#475569" strokeWidth={0.8} />
              <rect
                x={pwrOn ? 65 : 57}
                y={67.5}
                width={10}
                height={12}
                rx={1.5}
                fill={pwrOn ? '#3f444e' : '#2d3139'}
                stroke="#94a3b8"
                strokeWidth={0.5}
              />
            </g>

            {/* Authentic warning triangle + ratings note (4725.jpg) */}
            <g transform="translate(22, 91)" pointerEvents="none">
              <polygon points="6,0 12,10 0,10" fill="none" stroke="#16171a" strokeWidth={0.9} />
              <text x={6} y={8.5} textAnchor="middle" fontSize={6.5} fontWeight={800} fill="#16171a">
                !
              </text>
              <text x={16} y={4.5} fontSize={4.1} fontWeight={600} fill="#334155">
                Do not exceed
              </text>
              <text x={16} y={9.5} fontSize={4.1} fontWeight={600} fill="#334155">
                maximum ratings
              </text>
            </g>

            <rect x={22} y={108} width={62} height={9} rx={2} fill="#16171a" />
            <text x={53} y={114.5} textAnchor="middle" fontSize={4.9} fontWeight={700} fill="#ffffff">
              POWER ON/OFF
            </text>

            {/* Top-right DIGITAL OUTPUTS (0 = 3 GND jacks in solid black box; 1 = 3 +5V jacks) */}
            <text x={118} y={32} textAnchor="middle" fontSize={7} fontWeight={800} fill="#16171a">
              0
            </text>
            <text x={148} y={32} textAnchor="middle" fontSize={7} fontWeight={800} fill="#16171a">
              1
            </text>
            <rect x={107} y={37} width={22} height={74} rx={3} fill="#16171a" />
            <rect x={137} y={37} width={22} height={74} rx={3} fill="none" stroke="#16171a" strokeWidth={1.1} />
            {renderGroundSymbol(118, 112)}
            <rect x={102} y={120} width={60} height={9} rx={2} fill="#16171a" />
            <text x={132} y={126.5} textAnchor="middle" fontSize={4.8} fontWeight={700} fill="#ffffff">
              DIGITAL OUTPUTS
            </text>

            {/* Bottom half: CLOCK GENERATOR */}
            <rect x={54} y={172} width={72} height={9} rx={2} fill="#16171a" />
            <text x={90} y={178.5} textAnchor="middle" fontSize={5} fontWeight={700} fill="#ffffff">
              CLOCK GENERATOR
            </text>

            {/* Bottom-left Frequency Table (rows 6..1 with live red SMD LEDs) */}
            <rect x={14} y={186} width={70} height={68} rx={2} fill="#ffffff" stroke="#16171a" strokeWidth={0.9} />
            <line x1={26} y1={186} x2={26} y2={254} stroke="#16171a" strokeWidth={0.7} />
            <line x1={66} y1={186} x2={66} y2={254} stroke="#16171a" strokeWidth={0.7} />
            {DIAL_TABLE.map((row, idx) => {
              const ry = 186 + idx * 11.3;
              const isSelected = powered && currHz === row.hz;
              return (
                <g
                  key={row.pos}
                  className="svg-button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeClockHz(mod.instanceId, row.hz);
                  }}
                >
                  {idx > 0 && <line x1={14} y1={ry} x2={84} y2={ry} stroke="#16171a" strokeWidth={0.6} />}
                  <rect x={14} y={ry} width={70} height={11.3} fill="transparent" />
                  <text x={20} y={ry + 8} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#16171a">
                    {row.pos}
                  </text>
                  <text x={46} y={ry + 8} textAnchor="middle" fontSize={6.2} fontWeight={700} fill="#16171a">
                    {row.label}
                  </text>
                  {renderSmdLed(75, ry + 5.6, isSelected ? 1 : 0, powered)}
                </g>
              );
            })}
            <rect x={14} y={254} width={70} height={7} fill="#16171a" />
            <text x={49} y={259.5} textAnchor="middle" fontSize={4.2} fontWeight={700} fill="#ffffff">
              SELECT · FREQUENCY
            </text>

            {/* SW1 label + Interactive 0-9 Rotary Hex Switch (4725.jpg) */}
            <text x={90} y={220} textAnchor="end" fontSize={4.5} fontWeight={700} fill="#475569" pointerEvents="none">
              SW1
            </text>
            <g
              className="svg-button"
              transform="translate(109, 218)"
              onClick={(e) => {
                e.stopPropagation();
                handleCycleDial();
              }}
              onMouseEnter={() =>
                onHoverPin(
                  `Module 0 SW1 Rotary Dial: pos ${dialPos} (${currHz === 0 ? 'OFF' : `${currHz} Hz`}) — Click to cycle frequency`,
                )
              }
              onMouseLeave={() => onHoverPin(null)}
            >
              <rect x={-16} y={-16} width={32} height={32} rx={3} fill="#e2e5ea" stroke="#475569" strokeWidth={0.9} />
              <circle cx={0} cy={0} r={13.5} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.75} />
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
                const a = ((-90 + d * 36) * Math.PI) / 180;
                return (
                  <text
                    key={d}
                    x={Math.cos(a) * 10.2}
                    y={Math.sin(a) * 10.2 + 1.8}
                    textAnchor="middle"
                    fontSize={4.4}
                    fontWeight={d === dialPos ? 800 : 600}
                    fill={d === dialPos ? '#dc2626' : '#334155'}
                  >
                    {d}
                  </text>
                );
              })}
              <g transform={`rotate(${angleDeg + 90})`}>
                <circle cx={0} cy={0} r={6.2} fill="#cfd5dd" stroke="#475569" strokeWidth={0.7} />
                <polygon points="0,-5.2 2.2,2.5 -2.2,2.5" fill="#16171a" />
              </g>
            </g>
            <text x={128} y={247} textAnchor="middle" fontSize={5} fontWeight={700} fill="#16171a">
              FREQUENCY SELECT
            </text>
            <text x={128} y={254.5} textAnchor="middle" fontSize={4.2} fontWeight={600} fill="#334155">
              0,8,9=OFF · 7=10KHZ
            </text>

            {/* Square-wave silkscreen beside CLK Out */}
            <path
              d="M 129,229 L 133,229 L 133,225 L 137,225 L 137,229 L 141,229 L 141,225 L 145,225 L 145,229"
              fill="none"
              stroke="#16171a"
              strokeWidth={0.9}
            />
          </g>
        );
      })()}

      {/* MODULE 6: 7-Segment Module CD4511B V1.2 (exact match to 4717.jpg & vid_02.jpg!) */}
      {mod.moduleId === '6' && (() => {
        const disp = snapshot.displays[mod.instanceId];
        const ledBits = disp?.ledBits ?? [0, 0, 0, 0, 0, 0, 0, 0];
        const ledLabels = ['D2', 'C2', 'B2', 'A2', 'D1', 'C1', 'B1', 'A1'];
        return (
          <g>
            {/* Physical dual 7-segment display housing */}
            <rect x={60} y={31} width={104} height={68} rx={2.5} fill="#151619" stroke="#334155" strokeWidth={1} />
            <SevenSegment
              x={66}
              y={35}
              scale={0.86}
              digit={disp?.tensDigit ?? ' '}
              powered={powered}
              conflict={disp?.tensConflict}
            />
            <SevenSegment
              x={116}
              y={35}
              scale={0.86}
              digit={disp?.onesDigit ?? ' '}
              powered={powered}
              conflict={disp?.onesConflict}
            />
            {/* Tiny FJ5161AH green-tinted part silkscreen under each digit (4717.jpg!) */}
            <text x={85} y={97.5} textAnchor="middle" fontSize={3.4} fontWeight={600} fill="#86efac" opacity={0.75}>
              FJ5161AH
            </text>
            <text x={135} y={97.5} textAnchor="middle" fontSize={3.4} fontWeight={600} fill="#86efac" opacity={0.75}>
              FJ5161AH
            </text>

            {/* Exact row of 8 tiny red SMD LEDs right below the 7-seg (D2..A2 D1..A1) */}
            {ledLabels.map((lbl, idx) => {
              const lx = 66 + idx * 12 + (idx >= 4 ? 4 : 0);
              return (
                <g key={lbl}>
                  <text x={lx} y={110} textAnchor="middle" fontSize={4.8} fontWeight={700} fill="#334155">
                    {lbl}
                  </text>
                  {renderSmdLed(lx, 117, ledBits[idx], powered)}
                </g>
              );
            })}

            {/* Bottom half: Silkscreen A B C D -> 7-Segment block schematic with real 7-capsule digit */}
            <g pointerEvents="none" stroke="#16171a" strokeWidth={1}>
              {[186, 208, 230, 252].map((py, idx) => (
                <g key={idx}>
                  <line x1={32} y1={py} x2={72} y2={py} />
                  <text x={77} y={py + 3} fontSize={7.5} fontWeight={700} stroke="none" fill="#16171a">
                    {['A', 'B', 'C', 'D'][idx]}
                  </text>
                </g>
              ))}
              <rect x={72} y={178} width={38} height={84} fill="none" stroke="#16171a" strokeWidth={1.1} />
              {[186, 197, 208, 219, 230, 241, 252].map((ly, i) => (
                <line key={i} x1={110} y1={ly} x2={128} y2={ly} strokeWidth={0.8} />
              ))}
            </g>
            {renderMiniSevenSegDiagram(128, 182)}
          </g>
        );
      })()}

      {/* MODULES A9 & 10: Vertically split OUTPUT/INPUT (8 LEDs left, 8 Switches or 8 Buttons right) */}
      {(mod.moduleId === 'A9' || mod.moduleId === '10') && (
        <g>
          <line x1={90} y1={22} x2={90} y2={134} stroke="#16171a" strokeWidth={1.3} />
          <line x1={90} y1={166} x2={90} y2={278} stroke="#16171a" strokeWidth={1.3} />

          {[42, 66, 90, 114, 186, 210, 234, 258].map((py, idx) => (
            <g key={`l-${idx}`} pointerEvents="none">
              <line x1={30} y1={py} x2={76} y2={py} stroke="#16171a" strokeWidth={0.9} />
              {renderGroundSymbol(76, py)}
            </g>
          ))}

          {[42, 66, 90, 114, 186, 210, 234, 258].map((py, idx) => {
            const n = idx + 1;
            const swKey = mod.moduleId === 'A9' ? `SW${n}` : `PB${n}`;
            return (
              <g key={`r-${idx}`}>
                <line x1={116} y1={py} x2={152} y2={py} stroke="#16171a" strokeWidth={0.9} pointerEvents="none" />
                {mod.moduleId === 'A9'
                  ? renderSlideSwitch(
                      110,
                      py,
                      (mod.switches[swKey] ?? 0) as 0 | 1,
                      false,
                      false,
                      false,
                      (e) => {
                        e.stopPropagation();
                        onToggleSwitch(mod.instanceId, swKey);
                      },
                      () => onHoverPin(`A9 ${swKey} = ${mod.switches[swKey] ?? 0}`),
                      () => onHoverPin(null),
                    )
                  : renderTactileButton(
                      110,
                      py,
                      Boolean(mod.buttons?.[swKey]),
                      (e) => {
                        e.stopPropagation();
                        onSetButton(mod.instanceId, swKey, true);
                      },
                      (e) => {
                        e.stopPropagation();
                        onSetButton(mod.instanceId, swKey, false);
                      },
                      () => onHoverPin(`Module 10 ${swKey} pushbutton (hold to output 1)`),
                      () => onHoverPin(null),
                    )}
              </g>
            );
          })}
        </g>
      )}

      {/* SERIES A QUAD GATES (A1..A6) */}
      {(spec.symbolKind === 'quad-and' ||
        spec.symbolKind === 'quad-nand' ||
        spec.symbolKind === 'quad-or' ||
        spec.symbolKind === 'quad-nor' ||
        spec.symbolKind === 'quad-xor' ||
        spec.symbolKind === 'quad-xnor') && (
        <g>
          {renderGateArtwork(spec.symbolKind, 42, 66, 54)}
          {renderGateArtwork(spec.symbolKind, 94, 118, 106)}
          {renderGateArtwork(spec.symbolKind, 186, 210, 198)}
          {renderGateArtwork(spec.symbolKind, 238, 262, 250)}
        </g>
      )}

      {/* A7*: HEX NOT GATE (74HC04D — 3 above center band, 3 below) */}
      {spec.symbolKind === 'hex-not' && (
        <g pointerEvents="none">
          {[42, 76, 110, 186, 220, 254].map((gy, idx) => (
            <g key={idx}>
              <line x1={30} y1={gy} x2={96} y2={gy} stroke="#16171a" strokeWidth={1.1} />
              <line x1={124} y1={gy} x2={152} y2={gy} stroke="#16171a" strokeWidth={1.1} />
              <polygon
                points={`96,${gy - 11} 118,${gy} 96,${gy + 11}`}
                fill="#eef0f3"
                stroke="#16171a"
                strokeWidth={1.5}
              />
              <circle cx={121.2} cy={gy} r={3} fill="#eef0f3" stroke="#16171a" strokeWidth={1.4} />
            </g>
          ))}
        </g>
      )}

      {/* B10: BUFFERS MODULE (74HC125D) */}
      {spec.symbolKind === 'quad-tristate' && (
        <g pointerEvents="none">
          {[
            { yA: 42, yEn: 66, yY: 48 },
            { yA: 94, yEn: 118, yY: 100 },
            { yA: 186, yEn: 210, yY: 192 },
            { yA: 238, yEn: 262, yY: 244 },
          ].map((g, idx) => (
            <g key={idx}>
              <line x1={30} y1={g.yA} x2={96} y2={g.yA} stroke="#16171a" strokeWidth={1.1} />
              <polyline
                points={`30,${g.yEn} 106,${g.yEn} 106,${g.yY + 9}`}
                fill="none"
                stroke="#16171a"
                strokeWidth={1.1}
              />
              <line x1={120} y1={g.yY} x2={152} y2={g.yY} stroke="#16171a" strokeWidth={1.1} />
              <polygon
                points={`96,${g.yY - 12} 120,${g.yY} 96,${g.yY + 12}`}
                fill="#eef0f3"
                stroke="#16171a"
                strokeWidth={1.5}
              />
              <circle cx={106} cy={g.yY + 8.5} r={2.6} fill="#eef0f3" stroke="#16171a" strokeWidth={1.3} />
            </g>
          ))}
        </g>
      )}

      {/* B1: D FLIP-FLOP (74HC74D) */}
      {spec.symbolKind === 'dual-dff' && (
        <g pointerEvents="none">
          {[
            { ySet: 40, yD: 66, yClk: 92, yRst: 118, yQ: 66, yNQ: 94, boxY: 54 },
            { ySet: 184, yD: 210, yClk: 236, yRst: 262, yQ: 210, yNQ: 238, boxY: 198 },
          ].map((ff, idx) => (
            <g key={idx}>
              <polyline points={`30,${ff.ySet} 112,${ff.ySet} 112,${ff.boxY}`} fill="none" stroke="#16171a" strokeWidth={1} />
              <polyline points={`30,${ff.yRst} 112,${ff.yRst} 112,${ff.boxY + 52}`} fill="none" stroke="#16171a" strokeWidth={1} />
              <line x1={30} y1={ff.yD} x2={94} y2={ff.yD} stroke="#16171a" strokeWidth={1} />
              <line x1={30} y1={ff.yClk} x2={94} y2={ff.yClk} stroke="#16171a" strokeWidth={1} />
              <line x1={130} y1={ff.yQ} x2={152} y2={ff.yQ} stroke="#16171a" strokeWidth={1} />
              <line x1={130} y1={ff.yNQ} x2={152} y2={ff.yNQ} stroke="#16171a" strokeWidth={1} />
              <path
                d={`M 44,${ff.yClk - 4} L 49,${ff.yClk - 4} L 49,${ff.yClk - 10} L 56,${ff.yClk - 10} L 56,${ff.yClk - 4} L 61,${ff.yClk - 4}`}
                fill="none"
                stroke="#16171a"
                strokeWidth={0.9}
              />
              <rect x={94} y={ff.boxY} width={36} height={52} rx={1.5} fill="#eef0f3" stroke="#16171a" strokeWidth={1.3} />
              <text x={112} y={ff.boxY - 3} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#16171a">
                SET
              </text>
              <text x={112} y={ff.boxY + 60} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#16171a">
                RST
              </text>
              <text x={101} y={ff.yD + 2.5} fontSize={7} fontWeight={700} fill="#16171a">
                D
              </text>
              <text x={98} y={ff.yClk + 2.5} fontSize={6} fontWeight={700} fill="#16171a">
                CLK
              </text>
              <text x={123} y={ff.yQ + 2.5} textAnchor="end" fontSize={7} fontWeight={700} fill="#16171a">
                Q
              </text>
              <text x={123} y={ff.yNQ + 2.5} textAnchor="end" fontSize={7} fontWeight={700} fill="#16171a">
                Q
              </text>
              <line x1={118} y1={ff.yNQ - 4.5} x2={124} y2={ff.yNQ - 4.5} stroke="#16171a" strokeWidth={0.85} />
            </g>
          ))}
        </g>
      )}

      {/* B2: JK/T FLIP-FLOP (CD4027B) */}
      {spec.symbolKind === 'dual-jkff' && (
        <g pointerEvents="none">
          {[
            { ySet: 38, yJ: 60, yClk: 82, yK: 104, yRst: 126, yQ: 62, yNQ: 104, boxY: 50 },
            { ySet: 180, yJ: 202, yClk: 224, yK: 246, yRst: 268, yQ: 204, yNQ: 246, boxY: 192 },
          ].map((ff, idx) => (
            <g key={idx}>
              <polyline points={`30,${ff.ySet} 112,${ff.ySet} 112,${ff.boxY}`} fill="none" stroke="#16171a" strokeWidth={1} />
              <polyline points={`30,${ff.yRst} 112,${ff.yRst} 112,${ff.boxY + 64}`} fill="none" stroke="#16171a" strokeWidth={1} />
              <line x1={30} y1={ff.yJ} x2={94} y2={ff.yJ} stroke="#16171a" strokeWidth={1} />
              <line x1={30} y1={ff.yClk} x2={94} y2={ff.yClk} stroke="#16171a" strokeWidth={1} />
              <line x1={30} y1={ff.yK} x2={94} y2={ff.yK} stroke="#16171a" strokeWidth={1} />
              <line x1={130} y1={ff.yQ} x2={152} y2={ff.yQ} stroke="#16171a" strokeWidth={1} />
              <line x1={130} y1={ff.yNQ} x2={152} y2={ff.yNQ} stroke="#16171a" strokeWidth={1} />
              <path
                d={`M 43,${ff.yClk - 3} L 48,${ff.yClk - 3} L 48,${ff.yClk - 8} L 55,${ff.yClk - 8} L 55,${ff.yClk - 3} L 60,${ff.yClk - 3}`}
                fill="none"
                stroke="#16171a"
                strokeWidth={0.9}
              />
              <rect x={94} y={ff.boxY} width={36} height={64} rx={1.5} fill="#eef0f3" stroke="#16171a" strokeWidth={1.3} />
              <text x={112} y={ff.boxY - 2.5} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#16171a">
                SET
              </text>
              <text x={112} y={ff.boxY + 71} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#16171a">
                RST
              </text>
              <text x={101} y={ff.yJ + 2.5} fontSize={7} fontWeight={700} fill="#16171a">
                J
              </text>
              <text x={98} y={ff.yClk + 2.5} fontSize={6} fontWeight={700} fill="#16171a">
                CLK
              </text>
              <text x={101} y={ff.yK + 2.5} fontSize={7} fontWeight={700} fill="#16171a">
                K
              </text>
              <text x={123} y={ff.yQ + 2.5} textAnchor="end" fontSize={7} fontWeight={700} fill="#16171a">
                Q
              </text>
              <text x={123} y={ff.yNQ + 2.5} textAnchor="end" fontSize={7} fontWeight={700} fill="#16171a">
                Q
              </text>
              <line x1={118} y1={ff.yNQ - 4.5} x2={124} y2={ff.yNQ - 4.5} stroke="#16171a" strokeWidth={0.85} />
            </g>
          ))}
        </g>
      )}

      {/* B3: SR LATCH MODULE (74HC00D cross-coupled NAND) */}
      {spec.symbolKind === 'dual-srlatch' && (
        <g pointerEvents="none">
          {[
            { name: 'SR1', yS: 54, yR: 104, boxY: 36 },
            { name: 'SR2', yS: 196, yR: 246, boxY: 178 },
          ].map((sr, idx) => (
            <g key={idx}>
              <line x1={30} y1={sr.yS} x2={96} y2={sr.yS} stroke="#16171a" strokeWidth={1} />
              <line x1={30} y1={sr.yR} x2={96} y2={sr.yR} stroke="#16171a" strokeWidth={1} />
              <line x1={124} y1={sr.yS} x2={152} y2={sr.yS} stroke="#16171a" strokeWidth={1} />
              <line x1={124} y1={sr.yR} x2={152} y2={sr.yR} stroke="#16171a" strokeWidth={1} />
              <rect x={88} y={sr.boxY} width={44} height={86} rx={2} fill="#eef0f3" stroke="#16171a" strokeWidth={1.1} />
              <text x={110} y={sr.boxY + 8} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#475569">
                {sr.name}
              </text>
              <path
                d={`M 96,${sr.yS - 6} L 106,${sr.yS - 6} A 7,7 0 0,1 106,${sr.yS + 8} L 96,${sr.yS + 8} Z`}
                fill="#ffffff"
                stroke="#16171a"
                strokeWidth={1.1}
              />
              <circle cx={115.5} cy={sr.yS + 1} r={2} fill="#ffffff" stroke="#16171a" strokeWidth={1} />
              <path
                d={`M 96,${sr.yR - 8} L 106,${sr.yR - 8} A 7,7 0 0,1 106,${sr.yR + 6} L 96,${sr.yR + 6} Z`}
                fill="#ffffff"
                stroke="#16171a"
                strokeWidth={1.1}
              />
              <circle cx={115.5} cy={sr.yR - 1} r={2} fill="#ffffff" stroke="#16171a" strokeWidth={1} />
              <polyline points={`122,${sr.yS} 122,${sr.yS + 14} 93,${sr.yR - 14} 93,${sr.yR - 4} 96,${sr.yR - 4}`} fill="none" stroke="#16171a" strokeWidth={0.9} />
              <polyline points={`122,${sr.yR} 122,${sr.yR - 14} 93,${sr.yS + 14} 93,${sr.yS + 4} 96,${sr.yS + 4}`} fill="none" stroke="#16171a" strokeWidth={0.9} />
              <text x={110} y={sr.boxY + 82} textAnchor="middle" fontSize={4.4} fontWeight={700} fill="#475569">
                LOW ACTIVE
              </text>
              <text x={138} y={sr.yS - 6} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#16171a">
                Q
              </text>
              <text x={138} y={sr.yR - 6} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#16171a">
                Q
              </text>
              <line x1={135} y1={sr.yR - 12} x2={141} y2={sr.yR - 12} stroke="#16171a" strokeWidth={0.85} />
            </g>
          ))}
        </g>
      )}

      {/* B4: DIGITAL COMPARATOR (74HC85D) */}
      {spec.symbolKind === 'comparator-4bit' && (
        <g pointerEvents="none">
          <text x={46} y={32} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#334155">
            A INPUTS
          </text>
          <text x={138} y={32} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#334155">
            RESULT OUTPUTS
          </text>
          <text x={46} y={274} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#334155">
            B INPUTS
          </text>
          <text x={138} y={266} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#334155">
            CASCADE INPUTS
          </text>
          {[46, 70, 94, 118, 186, 210, 234, 258].map((py, i) => (
            <line key={`l-${i}`} x1={30} y1={py} x2={79} y2={py} stroke="#16171a" strokeWidth={1} />
          ))}
          {[54, 82, 110, 192, 218, 244].map((py, i) => (
            <line key={`r-${i}`} x1={109} y1={py} x2={152} y2={py} stroke="#16171a" strokeWidth={1} />
          ))}
          <rect x={79} y={30} width={30} height={240} rx={3} fill="#e6e8ec" stroke="#16171a" strokeWidth={1.3} />
          <text x={94} y={144} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#16171a">
            4-BIT
          </text>
          <text x={94} y={154} textAnchor="middle" fontSize={7.5} fontWeight={800} fill="#16171a">
            A ? B
          </text>
          <text x={94} y={165} textAnchor="middle" fontSize={6.8} fontWeight={700} fill="#16171a">
            {'< = >'}
          </text>
        </g>
      )}

      {/* B5: 4-BIT ADDER MODULE (CD74HC283E) */}
      {spec.symbolKind === 'adder-4bit' && (
        <g pointerEvents="none">
          {[38, 63, 88, 113, 147, 183, 208, 233, 258].map((py, i) => (
            <line key={`l-${i}`} x1={30} y1={py} x2={88} y2={py} stroke="#16171a" strokeWidth={1} />
          ))}
          {[112, 138, 164, 190, 222].map((py, i) => (
            <line key={`r-${i}`} x1={114} y1={py} x2={152} y2={py} stroke="#16171a" strokeWidth={1} />
          ))}
          <rect x={88} y={34} width={26} height={232} rx={3} fill="#e6e8ec" stroke="#16171a" strokeWidth={1.3} />
          <text x={101} y={152} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#16171a">
            A+B
          </text>
        </g>
      )}

      {/* B6 (BCD COUNTER 0-9) & B7 (4-BIT COUNTER 0-F) */}
      {(spec.symbolKind === 'counter-bcd' || spec.symbolKind === 'counter-bin') && (
        <g pointerEvents="none">
          <text x={44} y={27} textAnchor="middle" fontSize={5.1} fontWeight={700} fill="#334155">
            PRESET INPUTS
          </text>
          <text x={138} y={27} textAnchor="middle" fontSize={5.1} fontWeight={700} fill="#334155">
            {mod.moduleId === 'B6' ? 'BCD OUTPUTS' : 'BINARY OUTPUTS'}
          </text>

          {[46, 69, 92, 115, 190, 214, 239, 263].map((py, i) => (
            <line key={`l-${i}`} x1={30} y1={py} x2={79} y2={py} stroke="#16171a" strokeWidth={1} />
          ))}
          {[46, 69, 92, 115, 204, 236].map((py, i) => (
            <line key={`r-${i}`} x1={109} y1={py} x2={152} y2={py} stroke="#16171a" strokeWidth={1} />
          ))}

          <path d="M 58,187 L 61,187 L 61,183 L 65,183 L 65,187 L 68,187" fill="none" stroke="#16171a" strokeWidth={0.85} />
          <path d="M 58,211 L 61,211 L 61,207 L 65,207 L 65,211 L 68,211" fill="none" stroke="#16171a" strokeWidth={0.85} />

          <rect x={79} y={32} width={30} height={238} rx={2.5} fill="#e6e8ec" stroke="#16171a" strokeWidth={1.3} />
          {[46, 69, 92, 115].map((py, i) => (
            <g key={`lbl-${i}`}>
              <text x={82} y={py + 2.5} fontSize={5.5} fontWeight={700} fill="#16171a">
                {`P${i}`}
              </text>
              <text x={106} y={py + 2.5} textAnchor="end" fontSize={5.5} fontWeight={700} fill="#16171a">
                {`Q${i}`}
              </text>
            </g>
          ))}
          <text x={94} y={145} textAnchor="middle" fontSize={5.4} fontWeight={800} fill="#16171a">
            UP / DOWN
          </text>
          <text x={94} y={154} textAnchor="middle" fontSize={5.4} fontWeight={800} fill="#16171a">
            COUNTER
          </text>
          <text x={94} y={163} textAnchor="middle" fontSize={6.5} fontWeight={800} fill="#16171a">
            {mod.moduleId === 'B6' ? '0 - 9' : '0 - F'}
          </text>
          <text x={82} y={192} fontSize={5.2} fontWeight={700} fill="#16171a">
            UP
          </text>
          <text x={82} y={216} fontSize={5.2} fontWeight={700} fill="#16171a">
            DN
          </text>
          <text x={82} y={241} fontSize={5} fontWeight={700} fill="#16171a">
            LOAD
          </text>
          <text x={82} y={265} fontSize={4.8} fontWeight={700} fill="#16171a">
            CLEAR
          </text>
          <text x={106} y={206} textAnchor="end" fontSize={5.2} fontWeight={700} fill="#16171a">
            TCU
          </text>
          <text x={106} y={238} textAnchor="end" fontSize={5.2} fontWeight={700} fill="#16171a">
            TCD
          </text>
        </g>
      )}

      {/* ==================== PINS: LOCAL SWITCHES, BUTTONS, SMD LEDS & GOLD SOCKETS ==================== */}
      {spec.pins.map((pin, pinIdx) => {
        const pk = pinKey(mod.instanceId, pin.id);
        const level = snapshot.pinLevels[pk];
        const isWired = wiredPins.has(pk);
        const isStart = activeWireStart?.instanceId === mod.instanceId && activeWireStart?.pinId === pin.id;
        const isTraced = tracedPins.has(pk);
        const isNetHighlighted = highlightedNetPins?.has(pk) ?? false;
        const swVal = (mod.switches[pin.id] ?? pin.defaultSwitch ?? 0) as 0 | 1;
        const swOverridden = Boolean(pin.hasSwitch && isWired && conflictMode === 'override');
        const swConflict = Boolean(pin.hasSwitch && isWired && conflictMode === 'conflict' && level === 'X');
        const btnPressed = Boolean(mod.buttons?.[pin.id]);
        const showMicroDesignator = mod.moduleId !== '0' && mod.moduleId !== '6';

        return (
          <g key={pin.id}>
            {pin.hasSwitch &&
              pin.switchX !== undefined &&
              pin.switchY !== undefined &&
              renderSlideSwitch(
                pin.switchX,
                pin.switchY,
                swVal,
                swOverridden,
                swConflict,
                Boolean(pin.switchReversed),
                (e) => {
                  e.stopPropagation();
                  onToggleSwitch(mod.instanceId, pin.id);
                },
                () =>
                  onHoverPin(
                    `${spec.code} ${pin.label} switch = ${swVal}${swOverridden ? ' (overridden by lead)' : ''}`,
                  ),
                () => onHoverPin(null),
              )}

            {pin.hasButton &&
              pin.buttonX !== undefined &&
              pin.buttonY !== undefined &&
              renderTactileButton(
                pin.buttonX,
                pin.buttonY,
                btnPressed,
                (e) => {
                  e.stopPropagation();
                  onSetButton(mod.instanceId, pin.id, true);
                },
                (e) => {
                  e.stopPropagation();
                  onSetButton(mod.instanceId, pin.id, false);
                },
                () => onHoverPin(`${spec.code} ${pin.label} pushbutton (hold to activate)`),
                () => onHoverPin(null),
              )}

            {pin.hasLed &&
              pin.ledX !== undefined &&
              pin.ledY !== undefined &&
              renderSmdLed(
                pin.ledX,
                pin.ledY,
                level,
                powered,
                showMicroDesignator ? `LED${pinIdx + 1}` : undefined,
              )}

            {renderPinLabel(pin)}

            {/* Tiny authentic PCB socket designator (S1..S16) */}
            {showMicroDesignator && (
              <text
                x={pin.x < 90 ? pin.x - 8.5 : pin.x + 8.5}
                y={pin.y - 6.5}
                textAnchor={pin.x < 90 ? 'start' : 'end'}
                fontSize={3.6}
                fontWeight={600}
                fill="#64748b"
                pointerEvents="none"
              >
                {`S${pinIdx + 1}`}
              </text>
            )}

            {/* Machined Brass Banana Socket */}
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
                  }  (Click to wire · Alt+Click to probe)`,
                  pk,
                )
              }
              onMouseLeave={() => onHoverPin(null, null)}
            >
              {(isStart || isTraced || isNetHighlighted) && (
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r={10}
                  fill="none"
                  stroke={isStart ? '#f59e0b' : isNetHighlighted ? '#38bdf8' : '#0284c7'}
                  strokeWidth={isNetHighlighted ? 2.1 : 1.8}
                  strokeDasharray={isStart || isNetHighlighted ? 'none' : '3 2'}
                />
              )}
              <circle
                className="jack-ring"
                cx={pin.x}
                cy={pin.y}
                r={6.8}
                fill={level === 'X' && powered ? '#f59e0b' : 'url(#gold-socket-grad)'}
                stroke="#7c5b0e"
                strokeWidth={1}
              />
              <circle cx={pin.x} cy={pin.y} r={4.8} fill="none" stroke="#fce89a" strokeWidth={0.75} opacity={0.8} pointerEvents="none" />
              <circle cx={pin.x} cy={pin.y} r={3.2} fill="#151619" />
            </g>
          </g>
        );
      })}

      {/* Subtle unpowered dim overlay when detached from 5V rail */}
      {!powered && (
        <rect
          x={7}
          y={7}
          width={TILE_W - 14}
          height={TILE_H - 14}
          rx={5.5}
          fill="rgba(22, 23, 26, 0.24)"
          pointerEvents="none"
        />
      )}
    </g>
  );
};
