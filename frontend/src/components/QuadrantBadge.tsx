import React from 'react'
import type { Quadrant } from '../types/api'

const QUADRANT_CONFIG: Record<Quadrant, {
  label: string; icon: string; color: string; bg: string; desc: string;
}> = {
  BOTH_VIABLE: {
    label: 'Prime Location',
    icon: '\u2726',
    color: '#22d3a5',
    bg: 'rgba(34,211,165,0.12)',
    desc: 'Viable for both — recommend EV / Hybrid forecourt',
  },
  BEST_EV: {
    label: 'EV Optimal',
    icon: '\u26A1',
    color: '#00d4ff',
    bg: 'rgba(0,212,255,0.12)',
    desc: 'High-dwell destination hub — EV siting advantage',
  },
  BEST_PETROL: {
    label: 'Petrol Optimal',
    icon: '\u26FD',
    color: '#ff7b2b',
    bg: 'rgba(255,123,43,0.12)',
    desc: 'High-throughput transit node — fast fuel turnover',
  },
  POOR_BOTH: {
    label: 'Poor Viability',
    icon: '\u2715',
    color: '#ef4444',
    bg: 'rgba(239,68,68,0.10)',
    desc: 'Infrastructural dead zone — unsuitable for either',
  },
}

interface Props {
  quadrant: Quadrant
  large?: boolean
}

export default function QuadrantBadge({ quadrant, large }: Props) {
  const cfg = QUADRANT_CONFIG[quadrant]
  const pulseColor = (quadrant === 'BEST_EV' || quadrant === 'BOTH_VIABLE') ? 'ev' : 'petrol'
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: large ? '10px' : '8px',
      background: cfg.bg,
      border: `1px solid ${cfg.color}40`,
      borderRadius: large ? '12px' : '8px',
      padding: large ? '10px 16px' : '6px 12px',
      animation: quadrant !== 'POOR_BOTH' ? `pulse-${pulseColor} 2s ease-in-out infinite` : 'none',
    }}>
      <span style={{ fontSize: large ? '20px' : '14px' }}>{cfg.icon}</span>
      <div>
        <div style={{
          fontSize: large ? '14px' : '11px', fontWeight: 700,
          color: cfg.color, letterSpacing: '0.03em',
          textTransform: 'uppercase',
        }}>
          {cfg.label}
        </div>
        {large && (
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            {cfg.desc}
          </div>
        )}
      </div>
    </div>
  )
}
