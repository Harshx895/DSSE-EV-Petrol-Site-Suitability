import React, { useState } from 'react'
import type { CompareResult } from '../types/api'
import ScoreRing from './ScoreRing'
import QuadrantBadge from './QuadrantBadge'
import ShapChart from './ShapChart'

interface Props {
  result: CompareResult | null
  loading: boolean
  markerASet: boolean
  markerBSet: boolean
  onClose: () => void
}

export default function ComparePanel({ result, loading, markerASet, markerBSet, onClose }: Props) {
  const [shapType, setShapType] = useState<'ev' | 'petrol'>('ev')

  const panelStyle: React.CSSProperties = {
    position: 'absolute', top: 0, right: 0, bottom: 0,
    width: '480px', zIndex: 1000,
    display: 'flex', flexDirection: 'column',
    background: 'rgba(10,13,20,0.96)',
    backdropFilter: 'blur(20px)',
    borderLeft: '1px solid rgba(255,255,255,0.08)',
    animation: 'slideIn 0.25s cubic-bezier(0.4,0,0.2,1)',
  }

  return (
    <>
      <style>{`
        @keyframes slideIn { from { transform: translateX(100%); opacity:0 } to { transform: translateX(0); opacity:1 } }
        @keyframes spin { to { transform: rotate(360deg) } }
      `}</style>
      <div style={panelStyle}>

        {/* Header */}
        <div style={{
          padding: '16px 20px 14px', borderBottom: '1px solid rgba(255,255,255,0.07)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
        }}>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Site Comparison
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {!markerASet ? 'Click map to place Location A' :
               !markerBSet ? 'Click map to place Location B' :
               'Two sites pinned'}
            </div>
          </div>
          <button onClick={onClose} style={{
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
            color: 'var(--text-secondary)', borderRadius: '6px', width: '28px', height: '28px',
            cursor: 'pointer', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0,
          }}>&#x2715;</button>
        </div>

        {/* Pin indicators */}
        <div style={{ display: 'flex', gap: '8px', padding: '12px 20px', borderBottom: '1px solid rgba(255,255,255,0.05)', flexShrink: 0 }}>
          {(['A', 'B'] as const).map((loc, i) => {
            const isSet = i === 0 ? markerASet : markerBSet
            const color = i === 0 ? '#00d4ff' : '#ff7b2b'
            return (
              <div key={loc} style={{
                flex: 1, display: 'flex', alignItems: 'center', gap: '8px',
                padding: '8px 12px', borderRadius: '8px',
                background: isSet ? `${color}12` : 'rgba(255,255,255,0.03)',
                border: `1px solid ${isSet ? color + '40' : 'rgba(255,255,255,0.06)'}`,
              }}>
                <div style={{
                  width: '22px', height: '22px', borderRadius: '50%',
                  background: isSet ? color : 'rgba(255,255,255,0.1)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '11px', fontWeight: 700, color: isSet ? '#000' : 'var(--text-muted)',
                  flexShrink: 0,
                }}>{loc}</div>
                <span style={{ fontSize: '11px', color: isSet ? color : 'var(--text-muted)' }}>
                  {isSet ? 'Pinned' : 'Not set'}
                </span>
              </div>
            )
          })}
        </div>

        {loading && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
            <div style={{
              width: '32px', height: '32px', borderRadius: '50%',
              border: '3px solid rgba(0,212,255,0.2)', borderTopColor: '#00d4ff',
              animation: 'spin 0.8s linear infinite',
            }} />
            <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Comparing sites&#x2026;</span>
          </div>
        )}

        {!loading && !result && markerASet && !markerBSet && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '24px' }}>
            <div style={{ fontSize: '32px' }}>&#x1F4CD;</div>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center' }}>
              Now click anywhere on the map to place <strong style={{ color: '#ff7b2b' }}>Location B</strong>
            </div>
          </div>
        )}

        {!loading && result && (
          <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>

            {/* Type toggle */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
              {(['ev', 'petrol'] as const).map(t => (
                <button key={t} onClick={() => setShapType(t)} style={{
                  flex: 1, padding: '7px', borderRadius: '8px', cursor: 'pointer',
                  border: `1px solid ${shapType === t ? (t === 'ev' ? '#00d4ff' : '#ff7b2b') : 'rgba(255,255,255,0.08)'}`,
                  background: shapType === t ? (t === 'ev' ? 'rgba(0,212,255,0.1)' : 'rgba(255,123,43,0.1)') : 'transparent',
                  color: shapType === t ? (t === 'ev' ? '#00d4ff' : '#ff7b2b') : 'var(--text-muted)',
                  fontSize: '12px', fontWeight: 600,
                }}>
                  {t === 'ev' ? 'EV Charging' : 'Petrol Pump'}
                </button>
              ))}
            </div>

            {/* Score comparison grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 24px 1fr', gap: '8px', alignItems: 'center', marginBottom: '20px' }}>
              {/* Location A */}
              <div style={{
                background: 'rgba(0,212,255,0.05)', border: '1px solid rgba(0,212,255,0.2)',
                borderRadius: '12px', padding: '16px', textAlign: 'center',
              }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#00d4ff', marginBottom: '12px' }}>LOCATION A</div>
                <ScoreRing
                  value={shapType === 'ev' ? result.location_a.ev.composite : result.location_a.petrol.composite}
                  color="#00d4ff" size={90} strokeWidth={7} label="/100" glow
                />
                <div style={{ marginTop: '10px' }}>
                  <QuadrantBadge quadrant={result.location_a.quadrant} />
                </div>
                {((shapType === 'ev' && result.winner_ev === 'A') || (shapType === 'petrol' && result.winner_petrol === 'A')) && (
                  <div style={{ marginTop: '8px', fontSize: '11px', fontWeight: 700, color: '#22d3a5' }}>&#x1F3C6; Winner</div>
                )}
              </div>

              <div style={{ textAlign: 'center', fontSize: '14px', color: 'var(--text-muted)', fontWeight: 700 }}>vs</div>

              {/* Location B */}
              <div style={{
                background: 'rgba(255,123,43,0.05)', border: '1px solid rgba(255,123,43,0.2)',
                borderRadius: '12px', padding: '16px', textAlign: 'center',
              }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#ff7b2b', marginBottom: '12px' }}>LOCATION B</div>
                <ScoreRing
                  value={shapType === 'ev' ? result.location_b.ev.composite : result.location_b.petrol.composite}
                  color="#ff7b2b" size={90} strokeWidth={7} label="/100" glow
                />
                <div style={{ marginTop: '10px' }}>
                  <QuadrantBadge quadrant={result.location_b.quadrant} />
                </div>
                {((shapType === 'ev' && result.winner_ev === 'B') || (shapType === 'petrol' && result.winner_petrol === 'B')) && (
                  <div style={{ marginTop: '8px', fontSize: '11px', fontWeight: 700, color: '#22d3a5' }}>&#x1F3C6; Winner</div>
                )}
              </div>
            </div>

            {/* SHAP explanations */}
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Why? &#x2014; Location A
              </div>
              <ShapChart
                values={shapType === 'ev' ? result.location_a.shap.ev : result.location_a.shap.petrol}
                accentColor={shapType === 'ev' ? '#00d4ff' : '#ff7b2b'}
                maxDisplay={6}
              />
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Why? &#x2014; Location B
              </div>
              <ShapChart
                values={shapType === 'ev' ? result.location_b.shap.ev : result.location_b.shap.petrol}
                accentColor={shapType === 'ev' ? '#00d4ff' : '#ff7b2b'}
                maxDisplay={6}
              />
            </div>
          </div>
        )}
      </div>
    </>
  )
}
