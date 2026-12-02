import React, { useEffect, useState } from 'react'
import type { DivergenceResult } from '../types/api'
import { fetchDivergence } from '../hooks/useApi'

const FEATURE_LABELS: Record<string, string> = {
  dist_primary_highway_m:  'Primary Hwy',
  dist_secondary_road_m:   'Secondary Rd',
  cafe_count_500m:         'Cafes',
  restaurant_count_500m:   'Restaurants',
  retail_count_500m:       'Retail',
  supermarket_count_500m:  'Supermarket',
  office_count_500m:       'Offices',
  bus_stop_count_500m:     'Bus Stops',
  metro_station_dist_m:    'Metro',
  residential_count_500m:  'Residential',
  power_grid_dist_m:       'Power Grid',
  competitor_petrol_1km:   'Petrol Comp.',
  competitor_ev_1km:       'EV Comp.',
  parking_count_500m:      'Parking',
}

const ARCHETYPE_CONFIG: Record<string, { color: string; dot: string }> = {
  'Co-Location Archetype': { color: '#22d3a5', dot: '#22d3a5' },
  'Partial Decoupling':    { color: '#f59e0b', dot: '#f59e0b' },
  'Decoupled Archetype':   { color: '#00d4ff', dot: '#00d4ff' },
}

interface Props { city: string }

export default function ResearchPanel({ city }: Props) {
  const [data, setData] = useState<DivergenceResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    setLoading(true); setError(false)
    fetchDivergence(city)
      .then(d => { setData(d); setLoading(false) })
      .catch(() => { setLoading(false); setError(true) })
  }, [city])

  const panelStyle: React.CSSProperties = {
    position: 'absolute', top: 0, right: 0, bottom: 0,
    width: '400px', zIndex: 1000,
    display: 'flex', flexDirection: 'column',
    background: 'rgba(10,13,20,0.96)',
    backdropFilter: 'blur(20px)',
    borderLeft: '1px solid rgba(255,255,255,0.08)',
    animation: 'slideIn 0.25s cubic-bezier(0.4,0,0.2,1)',
  }

  const archetypeCfg = data ? (ARCHETYPE_CONFIG[data.archetype] || { color: '#8b98a9', dot: '#8b98a9' }) : null

  return (
    <>
      <style>{`
        @keyframes slideIn { from { transform: translateX(100%); opacity:0 } to { transform: translateX(0); opacity:1 } }
        @keyframes spin { to { transform: rotate(360deg) } }
      `}</style>
      <div style={panelStyle}>
        <div style={{
          padding: '16px 20px 14px', borderBottom: '1px solid rgba(255,255,255,0.07)', flexShrink: 0,
        }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '2px' }}>Research View</div>
          <div style={{ fontSize: '14px', fontWeight: 600 }}>Spatial Factor Divergence Score</div>
        </div>

        {loading && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '50%', border: '3px solid rgba(0,212,255,0.2)', borderTopColor: '#00d4ff', animation: 'spin 0.8s linear infinite' }} />
          </div>
        )}

        {!loading && error && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '24px', textAlign: 'center' }}>
            <div style={{ fontSize: '28px' }}>&#x26A0;</div>
            <div style={{ fontSize: '12px', color: '#f59e0b' }}>Could not load SFDS data.</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Ensure the backend is running on port 8001.</div>
          </div>
        )}

        {!loading && data && (
          <div style={{ flex: 1, overflow: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>

            {/* SFDS big number */}
            <div style={{
              background: archetypeCfg ? `${archetypeCfg.color}12` : 'rgba(255,255,255,0.03)',
              border: `1px solid ${archetypeCfg ? archetypeCfg.color + '40' : 'rgba(255,255,255,0.07)'}`,
              borderRadius: '12px', padding: '20px', textAlign: 'center',
            }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>SFDS</div>
              <div style={{
                fontSize: '52px', fontWeight: 700, fontFamily: 'JetBrains Mono, monospace',
                color: archetypeCfg?.color || '#f0f4f8', lineHeight: 1,
                textShadow: archetypeCfg ? `0 0 32px ${archetypeCfg.color}60` : 'none',
              }}>
                {data.sfds.toFixed(4)}
              </div>
              <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: archetypeCfg?.dot || '#8b98a9', boxShadow: `0 0 8px ${archetypeCfg?.dot || '#8b98a9'}` }} />
                <span style={{ fontSize: '14px', fontWeight: 600, color: archetypeCfg?.color }}>{data.archetype}</span>
              </div>
              <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.5, maxWidth: '300px', margin: '8px auto 0' }}>
                {data.interpretation}
              </div>
              <div style={{ marginTop: '12px', fontSize: '10px', fontFamily: 'JetBrains Mono', color: 'var(--text-muted)' }}>
                95% sensitivity: [{data.sensitivity_low?.toFixed(4) ?? '--'}, {data.sensitivity_high?.toFixed(4) ?? '--'}]
              </div>
            </div>

            {/* Scale bar */}
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>Divergence scale</div>
              <div style={{ position: 'relative', height: '10px', borderRadius: '5px', background: 'linear-gradient(to right, #22d3a5, #f59e0b 45%, #00d4ff)', overflow: 'visible' }}>
                <div style={{ position: 'absolute', left: '20%', top: 0, bottom: 0, width: '1px', background: 'rgba(0,0,0,0.6)' }} />
                <div style={{ position: 'absolute', left: '45%', top: 0, bottom: 0, width: '1px', background: 'rgba(0,0,0,0.6)' }} />
                <div style={{
                  position: 'absolute', left: `${Math.min(data.sfds * 100, 98)}%`, top: '-3px', bottom: '-3px',
                  width: '4px', background: '#fff', borderRadius: '2px',
                  boxShadow: '0 0 8px rgba(255,255,255,0.9)',
                  transform: 'translateX(-50%)',
                }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: 'var(--text-muted)', marginTop: '5px' }}>
                <span>0 &mdash; Co-Location</span>
                <span>Partial</span>
                <span>Decoupled &mdash; 1</span>
              </div>
            </div>

            {/* Feature weight comparison */}
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Feature Weight Vectors
              </div>
              <div style={{ display: 'flex', gap: '16px', fontSize: '10px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '12px', height: '3px', background: '#ff7b2b', borderRadius: '2px', display: 'inline-block' }} />Petrol
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '12px', height: '3px', background: '#00d4ff', borderRadius: '2px', display: 'inline-block' }} />EV
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {data.feature_names.map((name: string, i: number) => {
                  const wp = data.weights_petrol[i] || 0
                  const we = data.weights_ev[i] || 0
                  const maxW = Math.max(...data.weights_petrol, ...data.weights_ev, 0.001)
                  const label = FEATURE_LABELS[name] || name
                  return (
                    <div key={name}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>
                        <span>{label}</span>
                        <span style={{ fontFamily: 'JetBrains Mono', fontSize: '9px' }}>
                          <span style={{ color: '#ff7b2b' }}>{(wp * 100).toFixed(1)}%</span>
                          {' / '}
                          <span style={{ color: '#00d4ff' }}>{(we * 100).toFixed(1)}%</span>
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${(wp / maxW) * 100}%`, background: '#ff7b2b', borderRadius: '2px' }} />
                        </div>
                        <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${(we / maxW) * 100}%`, background: '#00d4ff', borderRadius: '2px' }} />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Methodology */}
            <div style={{
              background: 'rgba(255,255,255,0.03)', borderRadius: '8px', padding: '12px',
              border: '1px solid rgba(255,255,255,0.05)',
            }}>
              <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                <strong style={{ color: 'var(--text-secondary)' }}>SFDS</strong> = Jensen-Shannon Divergence between normalised SHAP weight vectors for petrol and EV models. Range [0, 1]. Higher = more spatially decoupled infrastructure requirements.
              </div>
            </div>

          </div>
        )}
      </div>
    </>
  )
}
