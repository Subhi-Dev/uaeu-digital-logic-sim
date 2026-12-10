import React from 'react';

/**
 * Segment map: [a, b, c, d, e, f, g]
 */
const SEGMENT_MAP: Record<string, [boolean, boolean, boolean, boolean, boolean, boolean, boolean]> = {
  '0': [true, true, true, true, true, true, false],
  '1': [false, true, true, false, false, false, false],
  '2': [true, true, false, true, true, false, true],
  '3': [true, true, true, true, false, false, true],
  '4': [false, true, true, false, false, true, true],
  '5': [true, false, true, true, false, true, true],
  '6': [true, false, true, true, true, true, true],
  '7': [true, true, true, false, false, false, false],
  '8': [true, true, true, true, true, true, true],
  '9': [true, true, true, true, false, true, true],
  A: [true, true, true, false, true, true, true],
  B: [false, false, true, true, true, true, true],
  C: [true, false, false, true, true, true, false],
  D: [false, true, true, true, true, false, true],
  E: [true, false, false, true, true, true, true],
  F: [true, false, false, false, true, true, true],
  '-': [false, false, false, false, false, false, true],
  ' ': [false, false, false, false, false, false, false],
};

interface SevenSegmentProps {
  x: number;
  y: number;
  digit: string;
  powered: boolean;
  conflict?: boolean;
  scale?: number;
}

export const SevenSegment: React.FC<SevenSegmentProps> = ({
  x,
  y,
  digit,
  powered,
  conflict = false,
  scale = 1,
}) => {
  const segs = powered ? (SEGMENT_MAP[digit] ?? SEGMENT_MAP[' ']) : SEGMENT_MAP[' '];
  const onOuter = conflict ? '#f59e0b' : '#ff1938';
  const onCore = conflict ? '#fef3c7' : '#ff9eb0';
  const offColor = powered ? '#302226' : '#26282e';

  const segPolys = [
    '11,6.5 34,6.5 31.2,11 13.5,11', // a
    '35.2,7.5 37.5,10.5 35,30 32,32.5 29.8,29.5 32,12', // b
    '32,34.5 34.8,37 32.5,56.5 29.8,59.5 27.6,55.5 29.8,37.5', // c
    '9.5,60 29,60 26.2,55.5 12.2,55.5', // d
    '9,34.5 11.8,37.5 9.8,55.5 7,59 5,56 7,37', // e
    '11.5,7.5 14.2,11.8 12,29.5 9,32.5 6.8,30 9.2,10.5', // f
    '11.5,33.5 14.5,30.5 29,30.5 31.5,33.5 28.5,36.5 14,36.5', // g
  ];

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Physical dark-gray individual FJ5161AH digit housing */}
      <rect x={0} y={0} width={45} height={68} rx={2} fill="#1b1c20" stroke="#363942" strokeWidth={1} />
      {/* Subtle glossy faceplate reflection */}
      <rect x={1} y={1} width={43} height={26} rx={1.5} fill="rgba(255,255,255,0.03)" pointerEvents="none" />

      {/* Outer glowing ruby-red segments */}
      <g filter={powered && segs.some(Boolean) ? 'url(#led-glow-red)' : undefined}>
        {segPolys.map((pts, i) => (
          <polygon key={`o-${i}`} points={pts} fill={segs[i] ? onOuter : offColor} />
        ))}
      </g>

      {/* Hot luminous inner filament highlight on lit segments (matches 4717.jpg bright crimson LEDs) */}
      {powered &&
        segPolys.map((pts, i) =>
          segs[i] ? (
            <polygon
              key={`c-${i}`}
              points={pts}
              fill={onCore}
              opacity={0.48}
              transform="translate(22,33) scale(0.96) translate(-22,-33)"
            />
          ) : null,
        )}

      {/* Decimal point */}
      <circle
        cx={39}
        cy={58.5}
        r={2.3}
        fill={conflict && powered ? '#f59e0b' : offColor}
      />
    </g>
  );
};
