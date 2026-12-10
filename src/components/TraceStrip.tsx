import React from 'react';
import { Trash2, X } from 'lucide-react';
import type { LogicLevel, SimulationSnapshot, TraceSample } from '../engine';

interface TraceStripProps {
  open: boolean;
  tracePins: string[];
  snapshot: SimulationSnapshot;
  onClose: () => void;
  onRemoveTracePin: (pk: string) => void;
  onClearTrace: () => void;
}

const SVG_W = 840;
const SVG_H = 24;
const Y_HIGH = 4.5;
const Y_MID = 12;
const Y_LOW = 19.5;

function yForLevel(level: LogicLevel | undefined): number {
  if (level === 1) return Y_HIGH;
  if (level === 0) return Y_LOW;
  return Y_MID;
}

function renderWaveformSegments(samples: TraceSample[], pk: string) {
  if (samples.length === 0) return null;
  const maxCols = Math.max(samples.length, 48);
  const stepX = SVG_W / maxCols;
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < samples.length; i++) {
    const val = samples[i].values[pk] ?? 'Z';
    const x0 = i * stepX;
    const x1 = (i + 1) * stepX;
    const y = yForLevel(val);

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
            strokeWidth={1.4}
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
          fill="rgba(245, 158, 11, 0.35)"
          stroke="#f59e0b"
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
          strokeWidth={1.3}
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
          stroke={val === 1 ? '#22c55e' : '#52525b'}
          strokeWidth={1.7}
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
  onClose,
  onRemoveTracePin,
  onClearTrace,
}) => {
  if (!open) return null;
  const samples = snapshot.runtime.traceHistory;

  return (
    <section className="trace-panel" aria-label="Signal trace analyzer">
      <div className="trace-bar">
        <div className="trace-bar-left">
          <span>Logic trace</span>
          <span className="trace-bar-meta tabular">
            {tracePins.length} channels · {samples.length} samples · Alt+Click any jack to probe
          </span>
        </div>
        <div className="trace-bar-actions">
          <button
            type="button"
            className="btn"
            style={{ height: 24, padding: '0 8px', fontSize: 12 }}
            onClick={onClearTrace}
          >
            <Trash2 size={12} /> Clear
          </button>
          <button
            type="button"
            className="btn btn--icon"
            style={{ width: 24, height: 24, border: 'none' }}
            onClick={onClose}
            aria-label="Hide trace panel"
            title="Hide trace panel"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="trace-channels">
        {tracePins.length === 0 ? (
          <div style={{ color: 'var(--ink-muted)', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>
            No probes pinned. Alt+Click any banana jack on the board to capture its waveform.
          </div>
        ) : (
          tracePins.map((pk) => {
            const curr = snapshot.pinLevels[pk] ?? 'Z';
            return (
              <div key={pk} className="trace-row">
                <div className="trace-ch-label">
                  <span className="trace-ch-name">{pk}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span className={`trace-val v-${String(curr)}`}>{String(curr)}</span>
                    <button
                      type="button"
                      className="trace-rm"
                      aria-label={`Remove ${pk} from trace`}
                      onClick={() => onRemoveTracePin(pk)}
                    >
                      ×
                    </button>
                  </span>
                </div>
                <div className="trace-wave">
                  <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} preserveAspectRatio="none" width="100%" height="100%">
                    <line x1={0} y1={Y_HIGH} x2={SVG_W} y2={Y_HIGH} stroke="#202228" strokeWidth={0.7} />
                    <line x1={0} y1={Y_LOW} x2={SVG_W} y2={Y_LOW} stroke="#202228" strokeWidth={0.7} />
                    {renderWaveformSegments(samples, pk)}
                  </svg>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
