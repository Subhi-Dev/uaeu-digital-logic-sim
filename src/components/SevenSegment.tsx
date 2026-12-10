import React from 'react';

/**
 * Segment map: [a, b, c, d, e, f, g]
 *    --a--
 *   |     |
 *   f     b
 *   |     |
 *    --g--
 *   |     |
 *   e     c
 *   |     |
 *    --d--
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
  const onColor = conflict ? '#f59e0b' : '#ff2d2d';
  const offColor = powered ? '#2b1214' : '#1b1d22';

  const fillOf = (idx: number) => (segs[idx] ? onColor : offColor);

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Dark LED housing */}
      <rect x={0} y={0} width={44} height={66} rx={4} fill="#0e1014" stroke="#334155" strokeWidth={1.2} />
      {/* Segment polygons */}
      <g filter={powered && segs.some(Boolean) ? 'url(#led-glow-red)' : undefined}>
        {/* a (top) */}
        <polygon points="10,7 34,7 31,11 13,11" fill={fillOf(0)} />
        {/* b (top-right) */}
        <polygon points="35,8 37,11 35,30 32,32 30,29 32,12" fill={fillOf(1)} />
        {/* c (bottom-right) */}
        <polygon points="32,34 35,36 33,55 30,58 28,54 30,37" fill={fillOf(2)} />
        {/* d (bottom) */}
        <polygon points="9,59 29,59 26,55 12,55" fill={fillOf(3)} />
        {/* e (bottom-left) */}
        <polygon points="9,34 12,37 10,54 7,58 5,55 7,36" fill={fillOf(4)} />
        {/* f (top-left) */}
        <polygon points="11,8 14,12 12,29 9,32 7,30 9,11" fill={fillOf(5)} />
        {/* g (middle) */}
        <polygon points="11,33 14,30 29,30 31,33 28,36 13,36" fill={fillOf(6)} />
      </g>
      {/* Subtle decimal point */}
      <circle cx={38} cy={57} r={2} fill={conflict && powered ? '#f59e0b' : offColor} />
    </g>
  );
};
