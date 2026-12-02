import React from 'react'
import type { AppMode } from '../types/api'

interface Props {
  mode: AppMode
  setMode: (m: AppMode) => void
  showHeatmap: boolean
  setShowHeatmap: (v: boolean) => void
  onReset: () => void
  markerASet: boolean
  markerBSet: boolean
}

const MODES: { key: AppMode; icon: string; label: string }[] = [
  { key: 'score',    icon: '◉', label: 'Score'    },
  { key: 'compare',  icon: '⇌', label: 'Compare'  },
  { key: 'research', icon: '≋', label: 'Research'  },
]

export default function Sidebar({ mode, setMode, showHeatmap, setShowHeatmap, onReset, markerASet, markerBSet }: Props) {
  const panel: React.CSSProperties = {
    background: 'rgba(10,13,20,0.92)', backdropFilter: 'blur(20px)',
    border: '1px solid rgba(255,255,255,0.09)', borderRadius: '14px',
  }

  return (
    <div style={{ position: 'absolute', top: '20px', left: '20px', zIndex: 1000, width: '210px', display: 'flex', flexDirection: 'column', gap: '10px' }}>

      {/* Logo */}
      <div style={{ ...panel, padding: '14px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
          <div style={{
            width: '32px', height: '32px', borderRadius: '8px', flexShrink: 0,
            background: 'linear-gradient(135deg, #00d4ff, #0070ff)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px',
          }}>&#9889;</div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>DSSE</div>
            <div style={{ fontSize: '9px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Site Suitability Engine</div>
          </div>
        </div>
        <div style={{ fontSize: '10px', color: 'var(--text-muted)', lineHeight: 1.5 }}>AI-driven petrol vs EV siting &middot; Pune</div>
      </div>

      {/* Modes */}
      <div style={{ ...panel, padding: '8px' }}>
        {MODES.map(m => (
          <button key={m.key} onClick={() => setMode(m.key)} style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: '10px',
            padding: '9px 10px', borderRadius: '8px', cursor: 'pointer', border: 'none',
            background: mode === m.key ? 'rgba(0,212,255,0.12)' : 'transparent',
            borderLeft: `2px solid ${mode === m.key ? '#00d4ff' : 'transparent'}`,
            marginBottom: '2px',
          }}>
            <span style={{ fontSize: '15px', width: '20px', textAlign: 'center', color: mode === m.key ? '#00d4ff' : 'var(--text-muted)', lineHeight: 1 }}>{m.icon}</span>
            <span style={{ fontSize: '12px', fontWeight: mode === m.key ? 600 : 400, color: mode === m.key ? '#f0f4f8' : 'var(--text-secondary)' }}>{m.label}</span>
          </button>
        ))}
      </div>

      {/* Controls */}
      <div style={{ ...panel, padding: '12px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: showHeatmap ? '12px' : 0 }}>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Heatmap</span>
          <div onClick={() => setShowHeatmap(!showHeatmap)} style={{
            width: '38px', height: '20px', borderRadius: '10px', cursor: 'pointer',
            background: showHeatmap ? '#00d4ff' : 'rgba(255,255,255,0.1)',
            position: 'relative', transition: 'background 0.2s',
          }}>
            <div style={{
              position: 'absolute', top: '2px', left: showHeatmap ? '20px' : '2px',
              width: '16px', height: '16px', borderRadius: '50%', background: '#fff',
              transition: 'left 0.2s',
            }} />
          </div>
        </div>

        {showHeatmap && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {[
              { color: '#22d3a5', label: 'Both viable' },
              { color: '#00d4ff', label: 'Best for EV' },
              { color: '#ff7b2b', label: 'Best for Petrol' },
              { color: 'rgba(255,255,255,0.15)', label: 'Poor for both', border: 'rgba(255,255,255,0.15)' },
            ].map(({ color, label, border }) => (
              <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '10px', height: '10px', borderRadius: '2px', background: color, border: `1px solid ${border ?? color}`, flexShrink: 0 }} />
                <span style={{ fontSize: '10.5px', color: 'var(--text-secondary)' }}>{label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Compare pin status */}
      {mode === 'compare' && (
        <div style={{ ...panel, padding: '12px 14px' }}>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Pin Status</div>
          {[{ label: 'A', set: markerASet, color: '#00d4ff' }, { label: 'B', set: markerBSet, color: '#ff7b2b' }].map(({ label, set, color }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
              <div style={{
                width: '18px', height: '18px', borderRadius: '50%',
                background: set ? color : 'rgba(255,255,255,0.08)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '9px', fontWeight: 700, color: set ? '#000' : 'var(--text-muted)',
              }}>{label}</div>
              <span style={{ fontSize: '11px', color: set ? color : 'var(--text-muted)' }}>{set ? 'Pinned' : `Click map for ${label}`}</span>
            </div>
          ))}
          {(markerASet || markerBSet) && (
            <button onClick={onReset} style={{
              marginTop: '8px', width: '100%', padding: '6px',
              background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
              borderRadius: '6px', color: '#ef4444', fontSize: '11px', cursor: 'pointer',
            }}>Reset pins</button>
          )}
        </div>
      )}

      {/* Hint */}
      {mode === 'score' && (
        <div style={{ background: 'rgba(10,13,20,0.7)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '10px', padding: '10px 12px' }}>
          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
            Click anywhere on the map to score that location for petrol &amp; EV suitability.
          </div>
        </div>
      )}
    </div>
  )
}
