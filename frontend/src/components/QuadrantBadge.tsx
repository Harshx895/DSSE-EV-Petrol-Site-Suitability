import React from 'react'
import type { Quadrant } from '../types/api'

const QUADRANT_CONFIG: Record<Quadrant, {
  label: string; icon: string; color: string; bg: string; desc: string;
}> = {
  BOTH_VIABLE: {
    label: 'Prime Location',
    icon: 'âœ¦',
    color: '#22d3a5',
    bg: 'rgba(34,211,165,0.12)',
    desc: 'Viable for both â€” recommend EV / Hybrid forecourt',
  },
  BEST_EV: {
    label: 'EV Optimal',
    icon: 'âš¡',
    color: '#00d4ff',
    bg: 'rgba(0,212,255,0.12)',
    desc: 'High-dwell destination hub â€” EV siting advantage',
  },
  BEST_PETROL: {
    label: 'Petrol Optimal',
    icon: 'â›½',
    color: '#ff7b2b',
    bg: 'rgba(255,123,43,0.12)',
    desc: 'High-throughput transit node â€” fast fuel turnover',
  },
  POOR_BOTH: {
    label: 'Poor Viability',
    icon: 'âœ—',
    color: '#ef4444',
    bg: 'rgba(239,68,68,0.10)',
    desc: 'Infrastructural dead zone â€” unsuitable for either',
  },
}

interface Props {
  quadrant: Quadrant
  large?: boolean
}

export default function QuadrantBadge({ quadrant, large }: Props) {
  const cfg = QUADRANT_CONFIG[quadrant]
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: large ? '10px' : '8px',
      background: cfg.bg,
      border: `1px solid ${cfg.color}40`,
      borderRadius: large ? '12px' : '8px',
      padding: large ? '10px 16px' : '6px 12px',
      animation: quadrant !== 'POOR_BOTH' ? `pulse-${quadrant === 'BEST_EV' || quadrant === 'BOTH_VIABLE' ? 'ev' : 'petrol'} 2s ease-in-out infinite` : 'none',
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

