import React, { useEffect, useState } from 'react'
import { animate, motion } from 'framer-motion'

const VIABILITY_THRESHOLD = 45

interface Props {
  value: number
  color: string
  size?: number
  strokeWidth?: number
  label?: string
  threshold?: number
}

export default function ScoreRing({
  value,
  color,
  size = 104,
  strokeWidth = 8,
  label = '/ 100',
  threshold = VIABILITY_THRESHOLD,
}: Props) {
  const clamped = Math.max(0, Math.min(value, 100))
  const pad = 5
  const radius = (size - strokeWidth) / 2 - pad
  const cx = size / 2
  const cy = size / 2
  const circumference = 2 * Math.PI * radius
  const targetOffset = circumference - (clamped / 100) * circumference

  const [displayVal, setDisplayVal] = useState(clamped)

  useEffect(() => {
    const controls = animate(0, clamped, {
      duration: 0.75,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: latest => setDisplayVal(latest),
    })
    return () => controls.stop()
  }, [clamped])

  // Viability threshold tick mark at 45 (clockwise from 12 o'clock)
  const theta = (threshold / 100) * 2 * Math.PI
  const innerR = radius - strokeWidth * 0.65
  const outerR = radius + strokeWidth * 0.65
  const tx1 = cx + innerR * Math.sin(theta)
  const ty1 = cy - innerR * Math.cos(theta)
  const tx2 = cx + outerR * Math.sin(theta)
  const ty2 = cy - outerR * Math.cos(theta)

  return (
    <div style={{ position: 'relative', width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width={size} height={size} aria-label={`Score ${clamped.toFixed(1)} out of 100`}>
        <title>{`Score ${clamped.toFixed(1)}/100 · Viability threshold: ${threshold}`}</title>

        {/* Track */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
        />

        {/* Animated Radial Arc Gauge (starts at 12 o'clock via transform) */}
        <motion.circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          transform={`rotate(-90 ${cx} ${cy})`}
        />

        {/* Viability Threshold Tick Mark at 45 */}
        <line
          x1={tx1}
          y1={ty1}
          x2={tx2}
          y2={ty2}
          stroke="#0F172A"
          strokeWidth={2}
          strokeLinecap="round"
          opacity={0.55}
        />
      </svg>

      {/* Center Readout */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <span
          className="mono"
          style={{
            fontSize: `${Math.round(size * 0.23)}px`,
            fontWeight: 700,
            color: '#0F172A',
            lineHeight: 1,
            letterSpacing: '-0.02em',
          }}
        >
          {displayVal.toFixed(1)}
        </span>
        {label && (
          <span
            style={{
              fontSize: '10px',
              fontWeight: 500,
              color: 'var(--text-muted)',
              marginTop: '3px',
            }}
          >
            {label}
          </span>
        )}
      </div>
    </div>
  )
}
