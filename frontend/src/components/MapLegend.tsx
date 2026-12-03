import React from 'react'
import type { HeatmapColorMode } from '../types/api'

interface Props {
  showHeatmap: boolean
  colorMode: HeatmapColorMode
  showEvStations: boolean
  showPetrolStations: boolean
  hasActivePin: boolean
}

export default function MapLegend({
  showHeatmap,
  colorMode,
  showEvStations,
  showPetrolStations,
  hasActivePin,
}: Props) {
  if (!showHeatmap && !showEvStations && !showPetrolStations && !hasActivePin) {
    return null
  }

  return (
    <div
      className="glass-card"
      style={{
        position: 'absolute',
        bottom: '16px',
        left: '14px',
        zIndex: 980,
        padding: '10px 13px',
        borderRadius: '12px',
        minWidth: '210px',
        maxWidth: '270px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        pointerEvents: 'auto',
      }}
    >
      {showHeatmap && (
        <div>
          <div
            style={{
              fontSize: '10.5px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: '6px',
            }}
          >
            {colorMode === 'quadrant'
              ? 'Suitability Quadrant'
              : colorMode === 'ev'
              ? 'EV Suitability Score'
              : 'Petrol Suitability Score'}
          </div>

          {colorMode === 'quadrant' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px 10px' }}>
              {[
                { color: '#6366F1', label: 'Both Viable' },
                { color: '#0D9488', label: 'EV Optimal' },
                { color: '#D97706', label: 'Petrol Optimal' },
                { color: '#94A3B8', label: 'Poor Both' },
              ].map(item => (
                <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '3px',
                      background: item.color,
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div>
              <div
                style={{
                  height: '9px',
                  borderRadius: '999px',
                  background:
                    colorMode === 'ev'
                      ? 'linear-gradient(90deg, #E2E8F0 0%, #99F6E4 35%, #14B8A6 65%, #0D9488 85%, #115E59 100%)'
                      : 'linear-gradient(90deg, #E2E8F0 0%, #FDE68A 35%, #F59E0B 65%, #D97706 85%, #92400E 100%)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
              <div
                className="mono"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '10px',
                  color: 'var(--text-muted)',
                  marginTop: '4px',
                }}
              >
                <span>0</span>
                <span>45 (Viable)</span>
                <span>100</span>
              </div>
            </div>
          )}
        </div>
      )}

      {(showEvStations || showPetrolStations) && (
        <div
          style={{
            display: 'flex',
            gap: '12px',
            paddingTop: showHeatmap ? '6px' : 0,
            borderTop: showHeatmap ? '1px solid var(--border-subtle)' : 'none',
          }}
        >
          {showEvStations && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: 'var(--text-secondary)' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#0D9488',
                  border: '1.5px solid #FFFFFF',
                  boxShadow: '0 0 0 1px #0D9488',
                }}
              />
              <span>EV Station</span>
            </div>
          )}
          {showPetrolStations && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: 'var(--text-secondary)' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#D97706',
                  border: '1.5px solid #FFFFFF',
                  boxShadow: '0 0 0 1px #D97706',
                }}
              />
              <span>Petrol Pump</span>
            </div>
          )}
        </div>
      )}

      {hasActivePin && (
        <div
          className="mono"
          style={{
            fontSize: '10px',
            color: 'var(--text-muted)',
            paddingTop: showHeatmap || showEvStations || showPetrolStations ? '6px' : 0,
            borderTop:
              showHeatmap || showEvStations || showPetrolStations
                ? '1px solid var(--border-subtle)'
                : 'none',
          }}
        >
          Catchment rings: 500m POI · 1000m Comp.
        </div>
      )}
    </div>
  )
}
