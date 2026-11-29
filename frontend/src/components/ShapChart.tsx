import React from 'react'
import type { ShapValue } from '../types/api'

const FEATURE_LABELS: Record<string, string> = {
  dist_primary_highway_m:  'Primary Highway Dist',
  dist_secondary_road_m:   'Secondary Road Dist',
  cafe_count_500m:         'Cafes (500m)',
  restaurant_count_500m:   'Restaurants (500m)',
  retail_count_500m:       'Retail Shops (500m)',
  supermarket_count_500m:  'Supermarkets (500m)',
  office_count_500m:       'Offices (500m)',
  bus_stop_count_500m:     'Bus Stops (500m)',
  metro_station_dist_m:    'Metro Station Dist',
  residential_count_500m:  'Residential (500m)',
  power_grid_dist_m:       'Power Grid Dist',
  competitor_petrol_1km:   'Petrol Competitors (1km)',
  competitor_ev_1km:       'EV Competitors (1km)',
  parking_count_500m:      'Parking (500m)',
}

interface Props {
  values: ShapValue[]
  accentColor: string
  maxDisplay?: number
}

export default function ShapChart({ values, accentColor, maxDisplay = 8 }: Props) {
  if (!values || values.length === 0) {
    return <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '12px 0' }}>No SHAP data available</div>
  }

  // Sort by absolute value, take top N
  const sorted = [...values]
    .sort((a, b) => Math.abs(b.shap_value) - Math.abs(a.shap_value))
    .slice(0, maxDisplay)

  const maxAbs = Math.max(...sorted.map(v => Math.abs(v.shap_value)), 0.001)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
      {sorted.map(({ feature, shap_value }) => {
        const label = FEATURE_LABELS[feature] || feature
        const pct = Math.abs(shap_value) / maxAbs * 100
        const isPos = shap_value >= 0
        const barColor = isPos ? accentColor : 'var(--poor-red)'
        const valStr = (shap_value >= 0 ? '+' : '') + shap_value.toFixed(3)

        return (
          <div key={feature} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Label */}
            <div style={{
              width: '140px', fontSize: '11px', color: 'var(--text-secondary)',
              textAlign: 'right', flexShrink: 0, lineHeight: 1.2,
            }}>
              {label}
            </div>
            {/* Bar track */}
            <div style={{
              flex: 1, height: '6px', borderRadius: '3px',
              background: 'rgba(255,255,255,0.05)', overflow: 'hidden', position: 'relative',
            }}>
              <div style={{
                position: 'absolute',
                left: isPos ? 0 : `${100 - pct}%`,
                width: `${pct}%`,
                height: '100%',
                background: barColor,
                borderRadius: '3px',
                transition: 'width 0.6s cubic-bezier(0.4,0,0.2,1)',
                boxShadow: `0 0 6px ${barColor}60`,
              }} />
            </div>
            {/* Value */}
            <div style={{
              width: '52px', fontSize: '10.5px', fontFamily: 'JetBrains Mono, monospace',
              color: isPos ? accentColor : 'var(--poor-red)', textAlign: 'right', flexShrink: 0,
            }}>
              {valStr}
            </div>
          </div>
        )
      })}
    </div>
  )
}

