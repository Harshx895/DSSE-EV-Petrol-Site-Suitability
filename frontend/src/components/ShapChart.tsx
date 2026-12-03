import React, { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ShapValue } from '../types/api'
import { formatSpatialValue, getFeatureLabel } from '../utils/features'

interface ShapRow {
  feature: string
  label: string
  shap_value: number
  rawFormatted: string
}

interface Props {
  values: ShapValue[]
  features?: Record<string, number>
  accentColor: string
  maxDisplay?: number
}

interface CustomTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: unknown }>
  accentColor: string
}

function CustomShapTooltip({ active, payload, accentColor }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null
  const row = payload[0]?.payload as ShapRow | undefined
  if (!row) return null

  const isPositive = row.shap_value >= 0
  const impactColor = isPositive ? accentColor : '#E11D48'
  const signedImpact = `${isPositive ? '+' : ''}${row.shap_value.toFixed(3)}`

  return (
    <div
      className="glass-card-elevated"
      style={{
        padding: '9px 12px',
        borderRadius: '10px',
        minWidth: '185px',
      }}
    >
      <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A', marginBottom: '6px' }}>
        {row.label}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px', fontSize: '11.5px', marginBottom: '3px' }}>
        <span style={{ color: '#64748B' }}>Measured value</span>
        <span className="mono" style={{ fontWeight: 600, color: '#0F172A' }}>
          {row.rawFormatted}
        </span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px', fontSize: '11.5px' }}>
        <span style={{ color: '#64748B' }}>SHAP impact</span>
        <span className="mono" style={{ fontWeight: 700, color: impactColor }}>
          {signedImpact}
        </span>
      </div>
    </div>
  )
}

export default function ShapChart({
  values,
  features,
  accentColor,
  maxDisplay = 10,
}: Props) {
  const data = useMemo<ShapRow[]>(() => {
    if (!values || !values.length) return []
    return [...values]
      .sort((a, b) => Math.abs(b.shap_value) - Math.abs(a.shap_value))
      .slice(0, maxDisplay)
      .map(item => ({
        feature: item.feature,
        label: getFeatureLabel(item.feature, false),
        shap_value: item.shap_value,
        rawFormatted: formatSpatialValue(item.feature, features?.[item.feature], true),
      }))
  }, [values, features, maxDisplay])

  const domainMax = useMemo(() => {
    if (!data.length) return 1
    const peak = Math.max(...data.map(d => Math.abs(d.shap_value)), 0.1)
    return Number((peak * 1.16).toFixed(2))
  }, [data])

  if (!data.length) {
    return (
      <div style={{ color: 'var(--text-muted)', fontSize: '12px', padding: '12px 0' }}>
        No SHAP attributions available for this point.
      </div>
    )
  }

  const chartHeight = Math.max(230, data.length * 29 + 24)

  return (
    <div style={{ width: '100%', height: `${chartHeight}px` }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 14, left: 4, bottom: 4 }}
          barCategoryGap="22%"
        >
          <CartesianGrid horizontal={false} stroke="#E2E8F0" strokeDasharray="3 3" />
          <XAxis
            type="number"
            domain={[-domainMax, domainMax]}
            tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'JetBrains Mono, monospace' }}
            tickLine={false}
            axisLine={{ stroke: '#E2E8F0' }}
            tickFormatter={(v: number) => (v === 0 ? '0' : v.toFixed(1))}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={132}
            tick={{ fontSize: 11, fill: '#475569', fontWeight: 500 }}
            tickLine={false}
            axisLine={false}
          />
          <ReferenceLine x={0} stroke="#94A3B8" strokeWidth={1.25} />
          <Tooltip
            cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
            content={props => (
              <CustomShapTooltip
                active={props.active}
                payload={props.payload}
                accentColor={accentColor}
              />
            )}
          />
          <Bar dataKey="shap_value" radius={4} isAnimationActive>
            {data.map(entry => (
              <Cell
                key={entry.feature}
                fill={entry.shap_value >= 0 ? accentColor : '#E11D48'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
