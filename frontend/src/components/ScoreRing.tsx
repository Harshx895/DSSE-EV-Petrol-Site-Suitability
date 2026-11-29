import React, { useEffect, useRef } from 'react'

interface Props {
  value: number          // 0â€“100
  color: string
  size?: number
  strokeWidth?: number
  label?: string
  sublabel?: string
  glow?: boolean
}

export default function ScoreRing({ value, color, size = 120, strokeWidth = 8, label, sublabel, glow }: Props) {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.min(value, 100) / 100) * circumference

  const countRef = useRef<SVGTextElement>(null)
  const prevVal = useRef(0)

  useEffect(() => {
    const start = prevVal.current
    const end = value
    const duration = 800
    const startTime = performance.now()

    function update(now: number) {
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      const ease = 1 - Math.pow(1 - progress, 3) // ease-out cubic
      const current = Math.round(start + (end - start) * ease)
      if (countRef.current) countRef.current.textContent = String(current)
      if (progress < 1) requestAnimationFrame(update)
      else prevVal.current = end
    }
    requestAnimationFrame(update)
  }, [value])

  const glowId = `glow-${color.replace('#', '')}`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          {glow && (
            <filter id={glowId}>
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          )}
        </defs>
        {/* Track */}
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={strokeWidth}
        />
        {/* Fill */}
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.4,0,0.2,1)' }}
          filter={glow ? `url(#${glowId})` : undefined}
        />
        {/* Center text */}
        <g style={{ transform: `rotate(90deg)`, transformOrigin: '50% 50%' }}>
          <text
            ref={countRef}
            x="50%" y="46%"
            textAnchor="middle"
            dominantBaseline="middle"
            fill={color}
            fontSize={size * 0.26}
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            0
          </text>
          {label && (
            <text
              x="50%" y="68%"
              textAnchor="middle"
              dominantBaseline="middle"
              fill="rgba(255,255,255,0.5)"
              fontSize={size * 0.11}
              fontFamily="Inter, sans-serif"
              fontWeight="500"
            >
              {label}
            </text>
          )}
        </g>
      </svg>
      {sublabel && (
        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
          {sublabel}
        </span>
      )}
    </div>
  )
}

