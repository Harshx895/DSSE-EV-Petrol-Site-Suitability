import React, { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Fuel,
  Hexagon,
  ImageOff,
  Loader2,
  Maximize2,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fetchDivergence, fetchTopSites } from '../hooks/useApi'
import type {
  DivergenceResult,
  HeatmapGeoJSON,
  Quadrant,
  TopSite,
  TopSiteCategory,
} from '../types/api'
import { getFeatureLabel } from '../utils/features'
import QuadrantBadge from './QuadrantBadge'

interface Props {
  city: string
  heatmapData: HeatmapGeoJSON | null
  onInspectSite: (lat: number, lon: number) => void
}

interface WeightRow {
  feature: string
  label: string
  petrolPct: number
  evPct: number
  diffPct: number
}

interface QuadrantStat {
  quadrant: Quadrant
  label: string
  count: number
  pct: number
  color: string
  bg: string
  border: string
}

const COVERAGE_META: {
  quadrant: Quadrant
  label: string
  color: string
  bg: string
  border: string
}[] = [
  { quadrant: 'BEST_EV',     label: 'EV Optimal',     color: '#0D9488', bg: '#F0FDFA', border: '#99F6E4' },
  { quadrant: 'BEST_PETROL', label: 'Petrol Optimal', color: '#D97706', bg: '#FFFBEB', border: '#FDE68A' },
  { quadrant: 'BOTH_VIABLE', label: 'Both Viable',    color: '#6366F1', bg: '#EEF2FF', border: '#C7D2FE' },
  { quadrant: 'POOR_BOTH',   label: 'Poor Both',      color: '#64748B', bg: '#F1F5F9', border: '#CBD5E1' },
]

const HOTSPOT_TABS: { key: TopSiteCategory; label: string; icon: React.ReactNode; accent: string }[] = [
  { key: 'ev',     label: 'Top EV',     icon: <Zap size={13} />,      accent: '#0D9488' },
  { key: 'petrol', label: 'Top Petrol', icon: <Fuel size={13} />,     accent: '#D97706' },
  { key: 'both',   label: 'Top Hybrid', icon: <Sparkles size={13} />, accent: '#6366F1' },
]

interface TooltipPayloadProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: unknown }>
}

function WeightTooltip({ active, payload }: TooltipPayloadProps) {
  if (!active || !payload || !payload.length) return null
  const row = payload[0]?.payload as WeightRow | undefined
  if (!row) return null

  return (
    <div className="glass-card-elevated" style={{ padding: '10px 12px', borderRadius: '10px', minWidth: '195px' }}>
      <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A', marginBottom: '6px' }}>
        {row.label}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '11.5px', marginBottom: '3px' }}>
        <span style={{ color: '#0D9488', fontWeight: 600 }}>EV Weight</span>
        <span className="mono" style={{ fontWeight: 700, color: '#0F172A' }}>{row.evPct.toFixed(1)}%</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '11.5px', marginBottom: '3px' }}>
        <span style={{ color: '#D97706', fontWeight: 600 }}>Petrol Weight</span>
        <span className="mono" style={{ fontWeight: 700, color: '#0F172A' }}>{row.petrolPct.toFixed(1)}%</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '11px', borderTop: '1px solid #E2E8F0', paddingTop: '4px', marginTop: '4px' }}>
        <span style={{ color: '#64748B' }}>Abs. Gap</span>
        <span className="mono" style={{ fontWeight: 600, color: '#475569' }}>{row.diffPct.toFixed(1)} pp</span>
      </div>
    </div>
  )
}

function DonutTooltip({ active, payload }: TooltipPayloadProps) {
  if (!active || !payload || !payload.length) return null
  const row = payload[0]?.payload as QuadrantStat | undefined
  if (!row) return null

  return (
    <div className="glass-card-elevated" style={{ padding: '8px 11px', borderRadius: '9px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
        <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: row.color }} />
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A' }}>{row.label}</span>
      </div>
      <div className="mono" style={{ fontSize: '11.5px', color: '#475569' }}>
        {row.count} hexagons ({row.pct.toFixed(1)}%)
      </div>
    </div>
  )
}

export default function ResearchPanel({ city, heatmapData, onInspectSite }: Props) {
  const [divergence, setDivergence] = useState<DivergenceResult | null>(null)
  const [divLoading, setDivLoading] = useState(true)
  const [divError, setDivError] = useState(false)

  const [category, setCategory] = useState<TopSiteCategory>('ev')
  const [topSites, setTopSites] = useState<TopSite[]>([])
  const [sitesLoading, setSitesLoading] = useState(true)
  const [sitesError, setSitesError] = useState(false)
  const [umapOpen, setUmapOpen] = useState(false)
  const [umapError, setUmapError] = useState(false)

  useEffect(() => {
    if (!umapOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setUmapOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [umapOpen])

  useEffect(() => {
    setDivLoading(true)
    setDivError(false)
    fetchDivergence(city)
      .then(res => {
        setDivergence(res)
        setDivLoading(false)
      })
      .catch(() => {
        setDivLoading(false)
        setDivError(true)
      })
  }, [city])

  useEffect(() => {
    setSitesLoading(true)
    setSitesError(false)
    fetchTopSites(city, category, 10)
      .then(res => {
        setTopSites(res.sites)
        setSitesLoading(false)
      })
      .catch(() => {
        setSitesLoading(false)
        setSitesError(true)
      })
  }, [city, category])

  const weightRows = useMemo<WeightRow[]>(() => {
    if (!divergence) return []
    return divergence.feature_names
      .map((name, idx) => {
        const petrolPct = (divergence.weights_petrol[idx] ?? 0) * 100
        const evPct = (divergence.weights_ev[idx] ?? 0) * 100
        return {
          feature: name,
          label: getFeatureLabel(name, true),
          petrolPct: Number(petrolPct.toFixed(2)),
          evPct: Number(evPct.toFixed(2)),
          diffPct: Math.abs(evPct - petrolPct),
        }
      })
      .sort((a, b) => Math.max(b.petrolPct, b.evPct) - Math.max(a.petrolPct, a.evPct))
  }, [divergence])

  const coverageStats = useMemo<QuadrantStat[]>(() => {
    const features = heatmapData?.features ?? []
    const total = features.length || 1
    const counts: Record<Quadrant, number> = {
      BEST_EV: 0,
      BEST_PETROL: 0,
      BOTH_VIABLE: 0,
      POOR_BOTH: 0,
    }
    for (const feat of features) {
      const q = feat.properties?.quadrant
      if (q && q in counts) counts[q] += 1
    }
    return COVERAGE_META.map(meta => ({
      ...meta,
      count: counts[meta.quadrant],
      pct: features.length ? (counts[meta.quadrant] / total) * 100 : 0,
    }))
  }, [heatmapData])

  const totalHexes = heatmapData?.features.length ?? 0

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        background: '#F8FAFC',
        padding: '24px 24px 48px',
      }}
    >
      <div
        style={{
          maxWidth: '1280px',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
        }}
      >
        {/* Page Header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#0D9488',
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                marginBottom: '4px',
              }}
            >
              <BarChart3 size={13} />
              EDI-5 Research &amp; Spatial Factor Divergence
            </div>
            <h1 style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em', color: '#0F172A' }}>
              Pune Petrol vs EV Siting Divergence Analysis
            </h1>
          </div>
          <div className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
            Model: XGBoost PU + ACTI (0.85/0.15) &middot; {totalHexes || 896} H3 Res-8 Cells
          </div>
        </div>

        {/* 1. SFDS Hero Card */}
        {divLoading ? (
          <div className="dsse-shimmer" style={{ height: '190px', borderRadius: '16px' }} />
        ) : divError || !divergence ? (
          <div
            style={{
              background: '#FFF1F2',
              border: '1px solid #FECDD3',
              borderRadius: '16px',
              padding: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: '#9F1239',
              fontSize: '13px',
            }}
          >
            <AlertTriangle size={18} style={{ color: '#E11D48' }} />
            <span>Could not fetch `/api/divergence/{city}`. Verify the FastAPI server is running on port 8000.</span>
          </div>
        ) : (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
            className="dsse-sfds-hero"
            style={{
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '16px',
              padding: '22px 24px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {/* Metric Readout */}
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Spatial Factor Divergence Score
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', marginTop: '6px', flexWrap: 'wrap' }}>
                <span className="mono" style={{ fontSize: '46px', fontWeight: 700, color: '#0F172A', lineHeight: 1, letterSpacing: '-0.03em' }}>
                  {divergence.sfds.toFixed(4)}
                </span>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: divergence.sfds < 0.2 ? '#EEF2FF' : divergence.sfds < 0.45 ? '#FFFBEB' : '#F0FDFA',
                    border: `1px solid ${divergence.sfds < 0.2 ? '#C7D2FE' : divergence.sfds < 0.45 ? '#FDE68A' : '#99F6E4'}`,
                    color: divergence.sfds < 0.2 ? '#6366F1' : divergence.sfds < 0.45 ? '#D97706' : '#0D9488',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                >
                  {divergence.archetype}
                </span>
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '10px', lineHeight: 1.5 }}>
                {divergence.interpretation}
              </p>
              <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
                {divergence.report_str ||
                  `SFDS = ${divergence.sfds.toFixed(4)} [95% sensitivity range: ${divergence.sensitivity_low.toFixed(4)}–${divergence.sensitivity_high.toFixed(4)}]`}
              </div>
            </div>

            {/* 0.0 -> 1.0 Divergence Spectrum Bar */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '26px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#0F172A' }}>
                  JSD Divergence Spectrum (Base 2)
                </span>
                <span className="mono" style={{ fontSize: '11px', color: '#475569' }}>
                  95% Sensitivity Band: {divergence.sensitivity_low.toFixed(4)} – {divergence.sensitivity_high.toFixed(4)}
                </span>
              </div>

              <div style={{ position: 'relative', height: '18px', borderRadius: '999px', overflow: 'visible', display: 'flex' }}>
                {/* Segmented background */}
                <div style={{ width: '20%', height: '100%', background: '#E0E7FF', borderRadius: '999px 0 0 999px', border: '1px solid #C7D2FE' }} />
                <div style={{ width: '25%', height: '100%', background: '#FEF3C7', borderTop: '1px solid #FDE68A', borderBottom: '1px solid #FDE68A' }} />
                <div style={{ width: '55%', height: '100%', background: '#CCFBF1', borderRadius: '0 999px 999px 0', border: '1px solid #99F6E4' }} />

                {/* 95% sensitivity shaded band */}
                <div
                  title={`95% sensitivity range: [${divergence.sensitivity_low.toFixed(4)}, ${divergence.sensitivity_high.toFixed(4)}]`}
                  style={{
                    position: 'absolute',
                    left: `${Math.max(0, divergence.sensitivity_low * 100)}%`,
                    width: `${Math.max(1, (divergence.sensitivity_high - divergence.sensitivity_low) * 100)}%`,
                    top: '-4px',
                    bottom: '-4px',
                    background: 'rgba(15, 23, 42, 0.14)',
                    border: '1.5px dashed rgba(15, 23, 42, 0.45)',
                    borderRadius: '8px',
                    pointerEvents: 'none',
                  }}
                />

                {/* Threshold dividers */}
                <div style={{ position: 'absolute', left: '20%', top: 0, bottom: 0, width: '2px', background: '#FFFFFF' }} />
                <div style={{ position: 'absolute', left: '45%', top: 0, bottom: 0, width: '2px', background: '#FFFFFF' }} />

                {/* SFDS Marker Pin */}
                <div
                  style={{
                    position: 'absolute',
                    left: `${Math.min(Math.max(divergence.sfds * 100, 1), 99)}%`,
                    top: '-7px',
                    bottom: '-7px',
                    width: '4px',
                    background: '#0F172A',
                    border: '1.5px solid #FFFFFF',
                    borderRadius: '999px',
                    transform: 'translateX(-50%)',
                    boxShadow: '0 2px 6px rgba(15, 23, 42, 0.3)',
                  }}
                >
                  <div
                    className="mono"
                    style={{
                      position: 'absolute',
                      top: '-22px',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      padding: '1px 7px',
                      borderRadius: '999px',
                      background: '#0F172A',
                      color: '#FFFFFF',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {divergence.sfds.toFixed(4)}
                  </div>
                </div>
              </div>

              {/* Zone Labels */}
              <div style={{ display: 'flex', marginTop: '10px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                <div style={{ width: '20%' }}>
                  <div style={{ fontWeight: 600, color: '#6366F1' }}>Co-Location</div>
                  <div className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>0.00 – 0.20</div>
                </div>
                <div style={{ width: '25%' }}>
                  <div style={{ fontWeight: 600, color: '#D97706' }}>Partial Decoupling</div>
                  <div className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>0.20 – 0.45</div>
                </div>
                <div style={{ width: '55%', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 600, color: '#0D9488' }}>Decoupled</div>
                    <div className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>&gt; 0.45</div>
                  </div>
                  <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)', alignSelf: 'flex-end' }}>
                    1.00
                  </span>
                </div>
              </div>
            </div>
          </motion.section>
        )}

        {/* 2. Two-Column Analytics Row: Inverse MCDA Weight Chart + H3 Coverage Breakdown */}
        <div className="dsse-research-2col">
          {/* Inverse MCDA Weight Comparison */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05 }}
            style={{
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ marginBottom: '10px' }}>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A' }}>
                Inverse MCDA Weight Comparison (14 Features)
              </h2>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Normalised global SHAP importance share comparing Petrol vs EV siting criteria
              </p>
            </div>

            {divLoading ? (
              <div className="dsse-shimmer" style={{ flex: 1, minHeight: '420px', borderRadius: '12px' }} />
            ) : (
              <div style={{ width: '100%', height: '450px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={weightRows}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                    barGap={2}
                    barCategoryGap="20%"
                  >
                    <CartesianGrid horizontal={false} stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 10.5, fill: '#64748B', fontFamily: 'JetBrains Mono, monospace' }}
                      tickLine={false}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickFormatter={(v: number) => `${v}%`}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={118}
                      tick={{ fontSize: 11.5, fill: '#334155', fontWeight: 500 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                      content={props => <WeightTooltip active={props.active} payload={props.payload} />}
                    />
                    <Legend
                      verticalAlign="top"
                      height={28}
                      iconType="square"
                      iconSize={9}
                      wrapperStyle={{ fontSize: '11.5px', fontWeight: 600 }}
                    />
                    <Bar dataKey="evPct" name="EV Weight (%)" fill="#0D9488" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="petrolPct" name="Petrol Weight (%)" fill="#D97706" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </motion.section>

          {/* Pune H3 Coverage Breakdown */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            style={{
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Hexagon size={15} style={{ color: '#6366F1' }} />
                Pune H3 Coverage Breakdown
              </h2>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Spatial quadrant distribution across {totalHexes} H3 cells
              </p>
            </div>

            {!heatmapData ? (
              <div className="dsse-shimmer" style={{ height: '380px', borderRadius: '12px' }} />
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  {coverageStats.map(stat => (
                    <div
                      key={stat.quadrant}
                      style={{
                        background: stat.bg,
                        border: `1px solid ${stat.border}`,
                        borderRadius: '12px',
                        padding: '11px 12px',
                      }}
                    >
                      <div style={{ fontSize: '11px', fontWeight: 700, color: stat.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {stat.label}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '6px' }}>
                        <span className="mono" style={{ fontSize: '22px', fontWeight: 700, color: '#0F172A' }}>
                          {stat.count}
                        </span>
                        <span className="mono" style={{ fontSize: '12px', fontWeight: 600, color: stat.color }}>
                          {stat.pct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Donut Chart */}
                <div style={{ position: 'relative', width: '100%', height: '245px', marginTop: 'auto' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={coverageStats}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={62}
                        outerRadius={92}
                        paddingAngle={2.5}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      >
                        {coverageStats.map(entry => (
                          <Cell key={entry.quadrant} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={props => <DonutTooltip active={props.active} payload={props.payload} />} />
                    </PieChart>
                  </ResponsiveContainer>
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
                    <span className="mono" style={{ fontSize: '22px', fontWeight: 700, color: '#0F172A' }}>
                      {totalHexes}
                    </span>
                    <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                      H3 Cells
                    </span>
                  </div>
                </div>
              </>
            )}
          </motion.section>
        </div>

        {/* 3. Spatial Feature Space Separation (UMAP) */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.11 }}
          style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '16px',
            padding: '20px 22px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '12px',
              marginBottom: '14px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A' }}>
                Spatial Feature Space Separation (UMAP)
              </h2>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px', lineHeight: 1.45 }}>
                2D UMAP projection of the 14 spatial features across Pune Petrol vs EV stations, visually illustrating Partial Decoupling
              </p>
            </div>
            {!umapError && (
              <button
                type="button"
                onClick={() => setUmapOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 11px',
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  background: '#F8FAFC',
                  color: '#0F172A',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <Maximize2 size={13} style={{ color: '#0D9488' }} />
                <span>Enlarge Figure</span>
              </button>
            )}
          </div>

          {umapError ? (
            <div
              style={{
                border: '1px dashed #CBD5E1',
                borderRadius: '12px',
                background: '#F8FAFC',
                padding: '32px 20px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
                color: 'var(--text-muted)',
              }}
            >
              <ImageOff size={24} />
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#334155' }}>
                UMAP figure unavailable
              </div>
              <div className="mono" style={{ fontSize: '11px' }}>
                Expected /api/figures/umap_feature_space_pune.png
              </div>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => setUmapOpen(true)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setUmapOpen(true)
                }
              }}
              aria-label="Enlarge UMAP feature space plot"
              style={{
                position: 'relative',
                borderRadius: '12px',
                border: '1px solid #E2E8F0',
                background: '#F8FAFC',
                padding: '12px',
                display: 'flex',
                justifyContent: 'center',
                cursor: 'zoom-in',
                overflow: 'hidden',
              }}
            >
              <img
                src="/api/figures/umap_feature_space_pune.png"
                alt="2D UMAP projection of the 14 spatial features across Pune Petrol vs EV stations"
                onError={() => setUmapError(true)}
                style={{
                  maxWidth: '100%',
                  maxHeight: '420px',
                  objectFit: 'contain',
                  borderRadius: '8px',
                }}
              />
            </div>
          )}
        </motion.section>

        {/* 4. Top Opportunity Hotspots Table */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.12 }}
          style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '16px',
            padding: '20px 22px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              marginBottom: '14px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '7px' }}>
                <TrendingUp size={15} style={{ color: '#0D9488' }} />
                Top Opportunity Hotspots
              </h2>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Click any top-ranked hexagon centroid to jump straight into its Site Suitability analysis
              </p>
            </div>

            <div
              style={{
                display: 'inline-flex',
                padding: '3px',
                borderRadius: '10px',
                background: '#F1F5F9',
                border: '1px solid #E2E8F0',
              }}
            >
              {HOTSPOT_TABS.map(tab => {
                const active = category === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCategory(tab.key)}
                    style={{
                      position: 'relative',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '6px 12px',
                      borderRadius: '7px',
                      border: 'none',
                      background: 'transparent',
                      color: active ? tab.accent : '#64748B',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {active && (
                      <motion.div
                        layoutId="hotspot-category-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          borderRadius: '7px',
                          background: '#FFFFFF',
                          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.08)',
                        }}
                      />
                    )}
                    <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      {tab.icon}
                      {tab.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {sitesLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '42px', gap: '8px', color: 'var(--text-muted)' }}>
              <Loader2 size={20} style={{ color: '#0D9488', animation: 'spin 0.8s linear infinite' }} />
              <span style={{ fontSize: '12.5px' }}>Loading top hotspots...</span>
            </div>
          ) : sitesError ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#9F1239', fontSize: '12.5px' }}>
              Failed to load top sites from `/api/top-sites/{city}`.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #E2E8F0', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    <th style={{ padding: '10px 12px' }}>Rank</th>
                    <th style={{ padding: '10px 12px' }}>Centroid Coordinates</th>
                    <th style={{ padding: '10px 12px' }}>EV Score</th>
                    <th style={{ padding: '10px 12px' }}>Petrol Score</th>
                    <th style={{ padding: '10px 12px' }}>Decision Quadrant</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {topSites.map((site, idx) => (
                    <tr
                      key={`${site.lat}-${site.lon}-${idx}`}
                      onClick={() => onInspectSite(site.lat, site.lon)}
                      style={{
                        borderBottom: idx < topSites.length - 1 ? '1px solid #F1F5F9' : 'none',
                        cursor: 'pointer',
                        transition: 'background 0.12s ease',
                      }}
                      onMouseEnter={e => {
                        e.currentTarget.style.background = '#F8FAFC'
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.background = 'transparent'
                      }}
                    >
                      <td className="mono" style={{ padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                        #{idx + 1}
                      </td>
                      <td className="mono" style={{ padding: '11px 12px', fontSize: '12.5px', fontWeight: 600, color: '#0F172A' }}>
                        {site.lat.toFixed(4)}°N, {site.lon.toFixed(4)}°E
                      </td>
                      <td style={{ padding: '11px 12px' }}>
                        <span
                          className="mono"
                          style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            background: '#F0FDFA',
                            border: '1px solid #99F6E4',
                            color: '#0D9488',
                            fontSize: '12px',
                            fontWeight: 700,
                          }}
                        >
                          {site.ev_score.toFixed(1)}
                        </span>
                      </td>
                      <td style={{ padding: '11px 12px' }}>
                        <span
                          className="mono"
                          style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            background: '#FFFBEB',
                            border: '1px solid #FDE68A',
                            color: '#D97706',
                            fontSize: '12px',
                            fontWeight: 700,
                          }}
                        >
                          {site.petrol_score.toFixed(1)}
                        </span>
                      </td>
                      <td style={{ padding: '11px 12px' }}>
                        <div style={{ display: 'inline-block' }}>
                          <QuadrantBadge quadrant={site.quadrant} />
                        </div>
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation()
                            onInspectSite(site.lat, site.lon)
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '5px 10px',
                            borderRadius: '7px',
                            border: '1px solid #E2E8F0',
                            background: '#FFFFFF',
                            color: '#0F172A',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <span>Inspect</span>
                          <ArrowRight size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.section>
      </div>

      {/* Click-to-Enlarge UMAP Lightbox Modal */}
      <AnimatePresence>
        {umapOpen && !umapError && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setUmapOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Spatial Feature Space Separation UMAP Plot"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 2000,
              background: 'rgba(15, 23, 42, 0.72)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
            }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={e => e.stopPropagation()}
              style={{
                background: '#FFFFFF',
                borderRadius: '16px',
                border: '1px solid #E2E8F0',
                boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
                maxWidth: '1080px',
                width: '100%',
                maxHeight: '90vh',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  padding: '14px 18px',
                  borderBottom: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                    Spatial Feature Space Separation (UMAP)
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    2D UMAP projection of the 14 spatial features across Pune Petrol vs EV stations, visually illustrating Partial Decoupling
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUmapOpen(false)}
                  aria-label="Close figure modal"
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    background: '#F8FAFC',
                    color: '#334155',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <X size={16} />
                </button>
              </div>
              <div style={{ padding: '16px', background: '#F8FAFC', display: 'flex', justifyContent: 'center', overflow: 'auto' }}>
                <img
                  src="/api/figures/umap_feature_space_pune.png"
                  alt="2D UMAP projection of the 14 spatial features across Pune Petrol vs EV stations"
                  style={{ maxWidth: '100%', maxHeight: 'calc(90vh - 96px)', objectFit: 'contain', borderRadius: '8px' }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
