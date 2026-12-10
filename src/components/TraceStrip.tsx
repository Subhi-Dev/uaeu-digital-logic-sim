import React from 'react';
import { Activity, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import type { LogicLevel, SimulationSnapshot, TraceSample } from '../engine';

interface TraceStripProps {
  open: boolean;
  tracePins: string[];
  snapshot: SimulationSnapshot;
  onToggleOpen: () => void;
  onRemoveTracePin: (pk: string) => void;
  onClearTrace: () => void;
}

const SVG_W = 800;
const SVG_H = 22;
const Y_HIGH = 4;
const Y_MID = 11;
const Y_LOW = 18;

function yForLevel(level: LogicLevel | undefined): number {
  if (level === 1) return Y_HIGH;
  if (level === 0) return Y_LOW;
  return Y_MID;
}

function renderWaveformSegments(samples: TraceSample[], pk: string) {
  if (samples.length === 0) return null;
  const maxCols = Math.max(samples.length, 40);
  const stepX = SVG_W / maxCols;
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < samples.length; i++) {
    const val = samples[i].values[pk] ?? 'Z';
    const x0 = i * stepX;
    const x1 = (i + 1) * stepX;
    const y = yForLevel(val);

    // Vertical edge transition from previous sample
    if (i > 0) {
      const prevVal = samples[i - 1].values[pk] ?? 'Z';
      const prevY = yForLevel(prevVal);
      if (prevY !== y && prevVal !== 'X' && val !== 'X') {
        elements.push(
          <line
            key={`v-${i}`}
            x1={x0}
            y1={prevY}
            x2={x0}
            y2={y}
            stroke={val === 1 || prevVal === 1 ? '#22c55e' : '#38bdf8'}
            strokeWidth={1.5}
          />,
        );
      }
    }

    if (val === 'X') {
      elements.push(
        <rect
          key={`x-${i}`}
          x={x0}
          y={Y_HIGH}
          width={Math.max(2, stepX)}
          height={Y_LOW - Y_HIGH}
          fill="rgba(239, 68, 68, 0.38)"
          stroke="#ef4444"
          strokeWidth={0.8}
        />,
      );
    } else if (val === 'Z') {
      elements.push(
        <line
          key={`z-${i}`}
          x1={x0}
          y1={Y_MID}
          x2={x1}
          y2={Y_MID}
          stroke="#38bdf8"
          strokeWidth={1.4}
          strokeDasharray="3 2"
        />,
      );
    } else {
      elements.push(
        <line
          key={`h-${i}`}
          x1={x0}
          y1={y}
          x2={x1}
          y2={y}
          stroke={val === 1 ? '#22c55e' : '#64748b'}
          strokeWidth={1.8}
        />,
      );
    }
  }

  return elements;
}

export const TraceStrip: React.FC<TraceStripProps> = ({
  open,
  tracePins,
  snapshot,
  onToggleOpen,
  onRemoveTracePin,
  onClearTrace,
}) => {
  const samples = snapshot.runtime.traceHistory;

  return (
    <section className={`trace-strip ${open ? 'expanded' : 'collapsed'}`} aria-label="Signal Trace Strip">
      <div className="trace-header">
        <div className="trace-header-left" onClick={onToggleOpen}>
          <Activity size={14} color="#22c55e" />
          <span>Signal Trace Strip</span>
          <span style={{ color: '#64748b', fontSize: 11 }}>
            ({tracePins.length} channels · {samples.length} samples · Alt+Click any jack to add/remove)
          </span>
        </div>
        <div className="trace-header-actions">
          {open && (
            <button type="button" className="tb-btn" onClick={onClearTrace} style={{ padding: '2px 7px', fontSize: 11 }}>
              <Trash2 size={12} /> Clear
            </button>
          )}
          <button
            type="button"
            className="tb-btn"
            onClick={onToggleOpen}
            style={{ padding: '2px 7px', fontSize: 11 }}
          >
            {open ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            {open ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      {open && (
        <div className="trace-body">
          {tracePins.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: 12, padding: '14px 4px', textAlign: 'center' }}>
              No channels pinned. Alt+Click any jack on the board to probe its live digital waveform.
            </div>
          ) : (
            tracePins.map((pk) => {
              const curr = snapshot.pinLevels[pk] ?? 'Z';
              return (
                <div key={pk} className="trace-row">
                  <div className="trace-label">
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pk}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <span className={`trace-val-badge v-${String(curr)}`}>{String(curr)}</span>
                      <button
                        type="button"
                        className="trace-remove-btn"
                        title={`Remove ${pk}`}
                        onClick={() => onRemoveTracePin(pk)}
                      >
                        ×
                      </button>
                    </span>
                  </div>
                  <div className="trace-svg-wrap">
                    <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} preserveAspectRatio="none" width="100%" height="100%">
                      {/* Subtle baseline guides */}
                      <line x1={0} y1={Y_HIGH} x2={SVG_W} y2={Y_HIGH} stroke="#161d29" strokeWidth={0.7} />
                      <line x1={0} y1={Y_LOW} x2={SVG_W} y2={Y_LOW} stroke="#161d29" strokeWidth={0.7} />
                      {renderWaveformSegments(samples, pk)}
                    </svg>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
};
