import React from 'react'
import type { AppMode } from '../types/api'

interface Props {
  mode: AppMode
  setMode: (m: AppMode) => void
  showHeatmap: boolean
  setShowHeatmap: (v: boolean) => void
  city: string
  setCity: (c: string) => void
  onReset: () => void
  markerASet: boolean
  markerBSet: boolean
}

const MODES: { key: AppMode; label: string; icon: string; desc: string }[] = [
  { key: 'score', label: 'Score', icon: 'â—Ž', desc: 'Click map to score any location' },
  { key: 'compare', label: 'Compare', icon: 'â‡„', desc: 'Pin two locations to compare' },
  { key: 'research', label: 'Research', icon: 'âˆ«', desc: 'SFDS & feature divergence' },
]

export default function Sidebar({
  mode, setMode, showHeatmap, setShowHeatmap,
  city, setCity, onReset, markerASet, markerBSet,
}: Props) {
  return (
    <div style={{
      position: 'absolute', top: '20px', left: '20px', zIndex: 1000,
      display: 'flex', flexDirection: 'column', gap: '10px',
      width: '220px',
    }}>
      {/* Logo */}
      <div style={{
        background: 'rgba(10,13,20,0.92)',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.09)',
        borderRadius: '14px',
        padding: '14px 16px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
          <div style={{
            width: '32px', height: '32px', borderRadius: '8px',
            background: 'linear-gradient(135deg, #00d4ff 0%, #0070ff 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '14px', flexShrink: 0,
          }}>âš¡</div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 700, letterSpacing: '0.02em' }}>DSSE</div>
            <div style={{ fontSize: '9.5px', color: 'var(--text-muted)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>Site Suitability Engine</div>
          </div>
        </div>
        <div style={{ fontSize: '10px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          AI-driven petrol vs EV siting analysis Â· Pune
        </div>
      </div>

      {/* Mode selector */}
      <div style={{
        background: 'rgba(10,13,20,0.92)',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.09)',
        borderRadius: '12px', padding: '8px',
        display: 'flex', flexDirection: 'column', gap: '4px',
      }}>
        {MODES.map(m => (
          <button key={m.key} onClick={() => { setMode(m.key); onReset() }} style={{
            display: 'flex', alignItems: 'center', gap: '10px',
            padding: '9px 10px', borderRadius: '8px', cursor: 'pointer',
            border: 'none',
            background: mode === m.key ? 'rgba(0,212,255,0.12)' : 'transparent',
            borderLeft: mode === m.key ? '2px solid #00d4ff' : '2px solid transparent',
            transition: 'all 0.15s',
          }}>
            <span style={{
              fontSize: '14px', width: '20px', textAlign: 'center',
              color: mode === m.key ? '#00d4ff' : 'var(--text-muted)',
            }}>{m.icon}</span>
            <div style={{ textAlign: 'left' }}>
              <div style={{
                fontSize: '12px', fontWeight: mode === m.key ? 600 : 400,
                color: mode === m.key ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}>{m.label}</div>
            </div>
          </button>
        ))}
      </div>

      {/* Controls */}
      <div style={{
        background: 'rgba(10,13,20,0.92)',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.09)',
        borderRadius: '12px', padding: '12px 14px',
        display: 'flex', flexDirection: 'column', gap: '10px',
      }}>
        {/* Heatmap toggle */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Heatmap</span>
          <button onClick={() => setShowHeatmap(!showHeatmap)} style={{
            width: '38px', height: '20px', borderRadius: '10px', cursor: 'pointer',
            border: 'none', position: 'relative',
            background: showHeatmap ? '#00d4ff' : 'rgba(255,255,255,0.1)',
            transition: 'background 0.2s',
          }}>
            <div style={{
              position: 'absolute', top: '2px',
              left: showHeatmap ? '20px' : '2px',
              width: '16px', height: '16px', borderRadius: '50%', background: '#fff',
              transition: 'left 0.2s',
            }} />
          </button>
        </div>

        {/* Legend */}
        {showHeatmap && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', paddingTop: '2px' }}>
            {[
              { color: '#22d3a5', label: 'Both viable' },
              { color: '#00d4ff', label: 'Best for EV' },
              { color: '#ff7b2b', label: 'Best for Petrol' },
              { color: '#1a2232', label: 'Poor for both', border: 'rgba(255,255,255,0.1)' },
            ].map(({ color, label, border }) => (
              <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '10px', height: '10px', borderRadius: '2px',
                  background: color, border: `1px solid ${border || color + '80'}`, flexShrink: 0,
                }} />
                <span style={{ fontSize: '10.5px', color: 'var(--text-secondary)' }}>{label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Compare mode: pin status */}
      {mode === 'compare' && (
        <div style={{
          background: 'rgba(10,13,20,0.92)', backdropFilter: 'blur(20px)',
          border: '1px solid rgba(255,255,255,0.09)', borderRadius: '12px', padding: '12px 14px',
        }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Pin Status</div>
          {[
            { label: 'A', set: markerASet, color: '#00d4ff' },
            { label: 'B', set: markerBSet, color: '#ff7b2b' },
          ].map(({ label, set, color }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
              <div style={{
                width: '18px', height: '18px', borderRadius: '50%',
                background: set ? color : 'rgba(255,255,255,0.08)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '9px', fontWeight: 700, color: set ? '#000' : 'var(--text-muted)',
              }}>{label}</div>
              <span style={{ fontSize: '11px', color: set ? color : 'var(--text-muted)' }}>
                {set ? 'Pinned' : `Click map for ${label}`}
              </span>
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

      {/* Instructions */}
      {mode === 'score' && (
        <div style={{
          background: 'rgba(10,13,20,0.7)', backdropFilter: 'blur(12px)',
          border: '1px solid rgba(255,255,255,0.06)', borderRadius: '10px',
          padding: '10px 12px',
        }}>
          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
            ðŸ‘† Click anywhere on the map to score that location for petrol pump and EV charging suitability.
          </div>
        </div>
      )}
    </div>
  )
}

