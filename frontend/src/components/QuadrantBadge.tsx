import React from 'react'
import { motion } from 'framer-motion'
import { AlertCircle, Fuel, Sparkles, Zap } from 'lucide-react'
import type { Quadrant } from '../types/api'

const QUADRANT_CONFIG: Record<
  Quadrant,
  { label: string; color: string; bg: string; border: string; desc: string; icon: React.ReactNode }
> = {
  BOTH_VIABLE: {
    label: 'Both Viable',
    color: '#6366F1',
    bg: '#EEF2FF',
    border: '#C7D2FE',
    desc: 'Viable for both — recommend EV / Hybrid forecourt',
    icon: <Sparkles size={15} />,
  },
  BEST_EV: {
    label: 'EV Optimal',
    color: '#0D9488',
    bg: '#F0FDFA',
    border: '#99F6E4',
    desc: 'High-dwell destination hub — strong EV siting advantage',
    icon: <Zap size={15} />,
  },
  BEST_PETROL: {
    label: 'Petrol Optimal',
    color: '#D97706',
    bg: '#FFFBEB',
    border: '#FDE68A',
    desc: 'High-throughput arterial node — fast fuel turnover',
    icon: <Fuel size={15} />,
  },
  POOR_BOTH: {
    label: 'Poor Viability',
    color: '#64748B',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    desc: 'Low infrastructure suitability for either station type',
    icon: <AlertCircle size={15} />,
  },
}

interface Props {
  quadrant: Quadrant
  quadrantLabel?: string
  large?: boolean
}

export default function QuadrantBadge({ quadrant, quadrantLabel, large }: Props) {
  const cfg = QUADRANT_CONFIG[quadrant] ?? QUADRANT_CONFIG.POOR_BOTH
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{
        display: 'flex',
        alignItems: large ? 'flex-start' : 'center',
        gap: large ? '10px' : '6px',
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderRadius: large ? '11px' : '8px',
        padding: large ? '10px 13px' : '5px 9px',
      }}
    >
      <span
        style={{
          color: cfg.color,
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
          marginTop: large ? '2px' : 0,
        }}
      >
        {cfg.icon}
      </span>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: large ? '12px' : '10.5px',
            fontWeight: 700,
            color: cfg.color,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
          }}
        >
          {cfg.label}
        </div>
        {large && (
          <div style={{ fontSize: '12px', color: '#334155', marginTop: '2px', lineHeight: 1.4, fontWeight: 500 }}>
            {quadrantLabel || cfg.desc}
          </div>
        )}
      </div>
    </motion.div>
  )
}
