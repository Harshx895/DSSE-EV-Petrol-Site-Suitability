import React, { useState } from 'react'
import type { ScoreResult } from '../types/api'
import ScoreRing from './ScoreRing'
import ShapChart from './ShapChart'
import QuadrantBadge from './QuadrantBadge'

const FEATURE_LABELS: Record<string, string> = {
  dist_primary_highway_m:  'Primary highway',
  dist_secondary_road_m:   'Secondary road',
  cafe_count_500m:         'Cafes',
  restaurant_count_500m:   'Restaurants',
  retail_count_500m:       'Retail shops',
  supermarket_count_500m:  'Supermarkets',
  office_count_500m:       'Offices',
  bus_stop_count_500m:     'Bus stops',
  metro_station_dist_m:    'Metro station',
  residential_count_500m:  'Residential',
  power_grid_dist_m:       'Power grid',
  competitor_petrol_1km:   'Petrol competitors',
  competitor_ev_1km:       'EV competitors',
  parking_count_500m:      'Parking',
}

interface Props {
  result: ScoreResult
  loading: boolean
  lat: number | null
  lon: number | null
  onClose: () => void
}

type Tab = 'scores' | 'shap' | 'features'

export default function ScorePanel({ result, loading, lat, lon, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('scores')
  const [shapType, setShapType] = useState<'ev' | 'petrol'>('ev')

  const panelStyle: React.CSSProperties = {
    position: 'absolute', top: 0, right: 0, bottom: 0,
    width: '360px', zIndex: 1000,
    display: 'flex', flexDirection: 'column',
    background: 'rgba(10,13,20,0.95)',
    backdropFilter: 'blur(20px)',
    borderLeft: '1px solid rgba(255,255,255,0.08)',
    animation: 'slideIn 0.25s cubic-bezier(0.4,0,0.2,1)',
  }

  return (
    <>
      <style>{`
        @keyframes slideIn { from { transform: translateX(100%); opacity:0 } to { transform: translateX(0); opacity:1 } }
      `}</style>
      <div style={panelStyle}>
        {/* Header */}
        <div style={{
          padding: '16px 20px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '4px' }}>
              Site Analysis
            </div>
            {lat !== null && lon !== null && (
              <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', color: 'var(--text-secondary)' }}>
                {lat.toFixed(4)}Â°N &nbsp;{lon.toFixed(4)}Â°E
              </div>
            )}
          </div>
          <button onClick={onClose} style={{
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
            color: 'var(--text-secondary)', borderRadius: '6px', width: '28px', height: '28px',
            cursor: 'pointer', fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>âœ•</button>
        </div>

        {/* Loading state */}
        {loading && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
            <div style={{
              width: '32px', height: '32px', borderRadius: '50%',
              border: '3px solid rgba(0,212,255,0.2)',
              borderTopColor: '#00d4ff',
              animation: 'spin 0.8s linear infinite',
            }} />
            <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Scoring locationâ€¦</span>
          </div>
        )}

        {!loading && result && (
          <>
            {/* Tab bar */}
            <div style={{
              display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.07)',
              padding: '0 20px',
            }}>
              {(['scores', 'shap', 'features'] as Tab[]).map(t => (
                <button key={t} onClick={() => setTab(t)} style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  padding: '10px 12px 9px',
                  fontSize: '12px', fontWeight: tab === t ? 600 : 400,
                  color: tab === t ? 'var(--text-primary)' : 'var(--text-muted)',
                  borderBottom: tab === t ? '2px solid #00d4ff' : '2px solid transparent',
                  textTransform: 'capitalize', letterSpacing: '0.03em',
                  transition: 'color 0.15s',
                }}>
                  {t === 'shap' ? 'Why?' : t}
                </button>
              ))}
            </div>

            <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>

              {/* â”€â”€ SCORES TAB â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
              {tab === 'scores' && (
                <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Quadrant */}
                  <QuadrantBadge quadrant={result.quadrant} large />

                  {/* Score rings */}
                  <div style={{ display: 'flex', justifyContent: 'space-around', padding: '8px 0' }}>
                    <div style={{ textAlign: 'center' }}>
                      <ScoreRing
                        value={result.ev.composite}
                        color="#00d4ff"
                        size={130}
                        strokeWidth={9}
                        label="/100"
                        glow
                      />
                      <div style={{ marginTop: '6px', fontSize: '13px', fontWeight: 600, color: '#00d4ff' }}>âš¡ EV</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <ScoreRing
                        value={result.petrol.composite}
                        color="#ff7b2b"
                        size={130}
                        strokeWidth={9}
                        label="/100"
                        glow
                      />
                      <div style={{ marginTop: '6px', fontSize: '13px', fontWeight: 600, color: '#ff7b2b' }}>â›½ Petrol</div>
                    </div>
                  </div>

                  {/* Score breakdowns */}
                  {[
                    { label: 'âš¡ EV Charging', score: result.ev, color: '#00d4ff' },
                    { label: 'â›½ Petrol Pump', score: result.petrol, color: '#ff7b2b' },
                  ].map(({ label, score, color }) => (
                    <div key={label} style={{
                      background: 'rgba(255,255,255,0.03)', borderRadius: '10px',
                      border: '1px solid rgba(255,255,255,0.06)', padding: '14px',
                    }}>
                      <div style={{ fontSize: '12px', fontWeight: 600, color, marginBottom: '10px' }}>{label}</div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        {[
                          { name: 'Viability', val: score.viability },
                          { name: 'Activity', val: score.throughput },
                        ].map(({ name, val }) => (
                          <div key={name} style={{ flex: 1 }}>
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>{name}</div>
                            <div style={{ height: '4px', background: 'rgba(255,255,255,0.06)', borderRadius: '2px', overflow: 'hidden' }}>
                              <div style={{
                                height: '100%', width: `${val}%`, background: color,
                                borderRadius: '2px', transition: 'width 0.8s ease',
                              }} />
                            </div>
                            <div style={{ fontSize: '11px', fontFamily: 'JetBrains Mono', color, marginTop: '3px' }}>{val.toFixed(1)}</div>
                          </div>
                        ))}
                      </div>
                      {/* Conformal interval */}
                      <div style={{ marginTop: '10px', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        90% interval: <span style={{ fontFamily: 'JetBrains Mono', color: 'var(--text-secondary)' }}>
                          [{score.interval[0].toFixed(0)}, {score.interval[1].toFixed(0)}]
                        </span>
                      </div>
                    </div>
                  ))}

                  {/* Warnings */}
                  {result.warnings && result.warnings.length > 0 && (
                    <div style={{
                      background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)',
                      borderRadius: '8px', padding: '10px 12px',
                    }}>
                      {result.warnings.map((w, i) => (
                        <div key={i} style={{ fontSize: '11px', color: '#f59e0b', display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
                          <span>âš </span><span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* â”€â”€ SHAP TAB â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
              {tab === 'shap' && (
                <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {(['ev', 'petrol'] as const).map(t => (
                      <button key={t} onClick={() => setShapType(t)} style={{
                        flex: 1, padding: '7px', borderRadius: '8px', cursor: 'pointer',
                        border: `1px solid ${shapType === t ? (t === 'ev' ? '#00d4ff' : '#ff7b2b') : 'rgba(255,255,255,0.08)'}`,
                        background: shapType === t ? (t === 'ev' ? 'rgba(0,212,255,0.1)' : 'rgba(255,123,43,0.1)') : 'transparent',
                        color: shapType === t ? (t === 'ev' ? '#00d4ff' : '#ff7b2b') : 'var(--text-muted)',
                        fontSize: '12px', fontWeight: 600,
                      }}>
                        {t === 'ev' ? 'âš¡ EV' : 'â›½ Petrol'}
                      </button>
                    ))}
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Feature importance for this specific location. Bars show how each factor <strong style={{ color: 'var(--text-secondary)' }}>pushed the score up or down</strong>.
                  </div>

                  <ShapChart
                    values={shapType === 'ev' ? result.shap.ev : result.shap.petrol}
                    accentColor={shapType === 'ev' ? '#00d4ff' : '#ff7b2b'}
                    maxDisplay={10}
                  />
                </div>
              )}

              {/* â”€â”€ FEATURES TAB â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
              {tab === 'features' && (
                <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px', lineHeight: 1.5 }}>
                    Raw spatial features extracted from KDTree indices for this coordinate.
                  </div>
                  {Object.entries(result.features).map(([key, val]) => {
                    const v = val as number
                    const isDistance = key.includes('dist_') || key.includes('_dist_')
                    return (
                      <div key={key} style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '7px 10px', borderRadius: '6px',
                        background: 'rgba(255,255,255,0.025)',
                        border: '1px solid rgba(255,255,255,0.04)',
                      }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          {FEATURE_LABELS[key] || key}
                        </span>
                        <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '11px', color: 'var(--text-primary)' }}>
                          {isDistance ? `${v.toFixed(0)}m` : v.toFixed(0)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Footer coords */}
            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid rgba(255,255,255,0.06)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>DSSE v2 Â· Pune Model</span>
              <span style={{ fontSize: '10px', fontFamily: 'JetBrains Mono', color: 'var(--text-muted)' }}>
                {result.lat.toFixed(5)}, {result.lon.toFixed(5)}
              </span>
            </div>
          </>
        )}
      </div>
    </>
  )
}

