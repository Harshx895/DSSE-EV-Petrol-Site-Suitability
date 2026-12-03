import React, { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeftRight,
  Award,
  FileJson,
  FileText,
  Fuel,
  Loader2,
  MapPin,
  RotateCcw,
  Route,
  X,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { extractApiError, parseLocationQuery } from '../hooks/useApi'
import type { CompareResult, MarkerState, ScoreResult } from '../types/api'
import { exportCompareJson, exportComparePdf } from '../utils/exportReports'
import { formatSpatialValue, getFeatureLabel, haversineDistanceKm } from '../utils/features'
import QuadrantBadge from './QuadrantBadge'

interface Props {
  result: CompareResult | null
  loading: boolean
  error: string | null
  markerA: MarkerState | null
  markerB: MarkerState | null
  onSetSite: (slot: 'A' | 'B', lat: number, lon: number) => void
  onSwap: () => void
  onReset: () => void
  onClose: () => void
}

interface CompareDriverRow {
  feature: string
  label: string
  siteA: number
  siteB: number
  rawA: string
  rawB: string
}

interface CompareTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: unknown }>
}

function CompareDriverTooltip({ active, payload }: CompareTooltipProps) {
  if (!active || !payload || !payload.length) return null
  const row = payload[0]?.payload as CompareDriverRow | undefined
  if (!row) return null

  return (
    <div
      className="glass-card-elevated"
      style={{ padding: '10px 12px', borderRadius: '10px', minWidth: '210px' }}
    >
      <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A', marginBottom: '7px' }}>
        {row.label}
      </div>
      {[
        { tag: 'Site A', color: '#6366F1', shap: row.siteA, raw: row.rawA },
        { tag: 'Site B', color: '#0D9488', shap: row.siteB, raw: row.rawB },
      ].map(item => (
        <div
          key={item.tag}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            fontSize: '11.5px',
            marginTop: '3px',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600, color: item.color }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '2px', background: item.color }} />
            {item.tag}
          </span>
          <span className="mono" style={{ color: '#475569' }}>
            {item.raw}
          </span>
          <span className="mono" style={{ fontWeight: 700, color: item.shap >= 0 ? item.color : '#E11D48' }}>
            {item.shap >= 0 ? `+${item.shap.toFixed(3)}` : item.shap.toFixed(3)}
          </span>
        </div>
      ))}
    </div>
  )
}

function SiteSlotInput({
  slot,
  marker,
  accent,
  bg,
  border,
  resetSignal,
  onSetSite,
}: {
  slot: 'A' | 'B'
  marker: MarkerState | null
  accent: string
  bg: string
  border: string
  resetSignal: number
  onSetSite: (slot: 'A' | 'B', lat: number, lon: number) => void
}) {
  const [input, setInput] = useState('')
  const [parsing, setParsing] = useState(false)
  const [parseErr, setParseErr] = useState<string | null>(null)

  useEffect(() => {
    setParseErr(null)
  }, [resetSignal, marker?.lat, marker?.lon])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed) return
    setParsing(true)
    setParseErr(null)
    try {
      const parsed = await parseLocationQuery(trimmed)
      if (!parsed.in_pune_bounds) {
        setParseErr(parsed.warning || 'Coordinates outside Pune bounds (18.40–18.63, 73.75–73.98).')
        return
      }
      onSetSite(slot, parsed.lat, parsed.lon)
      setInput('')
    } catch (err) {
      setParseErr(extractApiError(err, 'Invalid Maps link or coordinates.'))
    } finally {
      setParsing(false)
    }
  }

  return (
    <div
      style={{
        background: '#FFFFFF',
        border: `1px solid ${marker ? border : '#E2E8F0'}`,
        borderRadius: '11px',
        padding: '9px 10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <span
            style={{
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: marker ? accent : '#CBD5E1',
              color: '#FFFFFF',
              fontSize: '10.5px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {slot}
          </span>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A' }}>Site {slot}</span>
        </div>

        {marker ? (
          <span
            className="mono"
            style={{
              fontSize: '10.5px',
              fontWeight: 600,
              color: accent,
              background: bg,
              border: `1px solid ${border}`,
              padding: '2px 7px',
              borderRadius: '999px',
            }}
          >
            {marker.lat.toFixed(4)}, {marker.lon.toFixed(4)}
          </span>
        ) : (
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Click map or paste below</span>
        )}
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '5px' }}>
        <input
          type="text"
          value={input}
          onChange={e => {
            setInput(e.target.value)
            if (parseErr) setParseErr(null)
          }}
          placeholder={`Paste Google Maps link or lat, lon for ${slot}...`}
          aria-label={`Site ${slot} coordinates or Google Maps URL`}
          style={{
            flex: 1,
            minWidth: 0,
            height: '30px',
            padding: '0 9px',
            borderRadius: '7px',
            border: '1px solid #E2E8F0',
            background: '#F8FAFC',
            fontSize: '11.5px',
            color: '#0F172A',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={parsing || !input.trim()}
          style={{
            height: '30px',
            padding: '0 10px',
            borderRadius: '7px',
            border: 'none',
            background: input.trim() ? accent : '#E2E8F0',
            color: input.trim() ? '#FFFFFF' : '#64748B',
            fontSize: '11px',
            fontWeight: 600,
            cursor: parsing || !input.trim() ? 'default' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            flexShrink: 0,
          }}
        >
          {parsing ? <Loader2 size={12} style={{ animation: 'spin 0.8s linear infinite' }} /> : 'Set'}
        </button>
      </form>

      {parseErr && (
        <div style={{ marginTop: '5px', fontSize: '10.5px', color: '#E11D48', fontWeight: 500 }}>
          {parseErr}
        </div>
      )}
    </div>
  )
}

function CompareSiteCard({
  tag,
  loc,
  accent,
  bg,
  border,
}: {
  tag: 'A' | 'B'
  loc: ScoreResult
  accent: string
  bg: string
  border: string
}) {
  return (
    <div
      style={{
        background: '#FFFFFF',
        border: `1px solid ${border}`,
        borderRadius: '13px',
        padding: '12px',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '11.5px',
            fontWeight: 700,
            color: accent,
          }}
        >
          <span
            style={{
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              background: accent,
              color: '#FFFFFF',
              fontSize: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {tag}
          </span>
          Site {tag}
        </span>
        <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
          {loc.lat.toFixed(4)}, {loc.lon.toFixed(4)}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
        <div style={{ background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: '9px', padding: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 600, color: '#0D9488' }}>
            <Zap size={11} />
            EV
          </div>
          <div className="mono" style={{ fontSize: '18px', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
            {loc.ev.composite.toFixed(1)}
          </div>
        </div>
        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '9px', padding: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 600, color: '#D97706' }}>
            <Fuel size={11} />
            Petrol
          </div>
          <div className="mono" style={{ fontSize: '18px', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
            {loc.petrol.composite.toFixed(1)}
          </div>
        </div>
      </div>

      <QuadrantBadge quadrant={loc.quadrant} />

      {loc.warnings && loc.warnings.length > 0 && (
        <div
          style={{
            background: '#FFF1F2',
            border: '1px solid #FECDD3',
            borderRadius: '8px',
            padding: '7px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          {loc.warnings.map((w, idx) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '5px', fontSize: '10.5px', color: '#9F1239', lineHeight: 1.35 }}>
              <AlertTriangle size={12} style={{ color: '#E11D48', flexShrink: 0, marginTop: '1px' }} />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function ComparePanel({
  result,
  loading,
  error,
  markerA,
  markerB,
  onSetSite,
  onSwap,
  onReset,
  onClose,
}: Props) {
  const [infraType, setInfraType] = useState<'ev' | 'petrol'>('ev')
  const [pdfExporting, setPdfExporting] = useState(false)
  const [slotResetKey, setSlotResetKey] = useState(0)

  function handleSwapClick() {
    setSlotResetKey(k => k + 1)
    onSwap()
  }

  function handleResetClick() {
    setSlotResetKey(k => k + 1)
    onReset()
  }

  async function handleExportPdf() {
    if (!result || pdfExporting) return
    setPdfExporting(true)
    try {
      await exportComparePdf(result)
    } finally {
      setPdfExporting(false)
    }
  }

  const distanceKm = useMemo(() => {
    if (!markerA || !markerB) return null
    return haversineDistanceKm(markerA.lat, markerA.lon, markerB.lat, markerB.lon)
  }, [markerA, markerB])

  const driverRows = useMemo<CompareDriverRow[]>(() => {
    if (!result) return []
    const shapA = infraType === 'ev' ? result.location_a.shap.ev : result.location_a.shap.petrol
    const shapB = infraType === 'ev' ? result.location_b.shap.ev : result.location_b.shap.petrol
    const mapA = new Map(shapA.map(s => [s.feature, s.shap_value]))
    const mapB = new Map(shapB.map(s => [s.feature, s.shap_value]))
    const keys = Array.from(new Set([...mapA.keys(), ...mapB.keys()]))

    return keys
      .map(key => {
        const valA = mapA.get(key) ?? 0
        const valB = mapB.get(key) ?? 0
        return {
          feature: key,
          label: getFeatureLabel(key, true),
          siteA: valA,
          siteB: valB,
          rawA: formatSpatialValue(key, result.location_a.features[key], true),
          rawB: formatSpatialValue(key, result.location_b.features[key], true),
        }
      })
      .sort((x, y) => Math.max(Math.abs(y.siteA), Math.abs(y.siteB)) - Math.max(Math.abs(x.siteA), Math.abs(x.siteB)))
      .slice(0, 7)
  }, [result, infraType])

  const chartDomainMax = useMemo(() => {
    if (!driverRows.length) return 1
    const peak = Math.max(...driverRows.flatMap(r => [Math.abs(r.siteA), Math.abs(r.siteB)]), 0.1)
    return Number((peak * 1.18).toFixed(2))
  }, [driverRows])

  const evDelta = result ? result.location_a.ev.composite - result.location_b.ev.composite : 0
  const petrolDelta = result ? result.location_a.petrol.composite - result.location_b.petrol.composite : 0

  return (
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#F8FAFC',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '13px 18px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexShrink: 0,
        }}
      >
        <div>
          <div
            style={{
              fontSize: '10.5px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
            }}
          >
            Site Comparison
          </div>
          <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
            {!markerA
              ? 'Select Site A & Site B'
              : !markerB
              ? 'Pin or paste Site B'
              : 'Head-to-Head Evaluation'}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close compare workspace"
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '8px',
            border: '1px solid #E2E8F0',
            background: '#FFFFFF',
            color: '#475569',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '14px 18px 22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {/* Flexible Site Selection Mini-Inputs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <SiteSlotInput
            slot="A"
            marker={markerA}
            accent="#6366F1"
            bg="#EEF2FF"
            border="#C7D2FE"
            resetSignal={slotResetKey}
            onSetSite={onSetSite}
          />
          <SiteSlotInput
            slot="B"
            marker={markerB}
            accent="#0D9488"
            bg="#F0FDFA"
            border="#99F6E4"
            resetSignal={slotResetKey}
            onSetSite={onSetSite}
          />
        </div>

        {/* Distance Strip */}
        {distanceKm !== null && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 12px',
              borderRadius: '10px',
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              fontSize: '11.5px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontWeight: 500 }}>
              <Route size={13} style={{ color: '#6366F1' }} />
              Haversine separation
            </span>
            <span className="mono" style={{ fontWeight: 700, color: '#0F172A' }}>
              {distanceKm.toFixed(2)} km
            </span>
          </div>
        )}

        {/* Loading Shimmer */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="dsse-shimmer" style={{ height: '74px', borderRadius: '12px' }} />
              <div className="dsse-shimmer" style={{ height: '74px', borderRadius: '12px' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="dsse-shimmer" style={{ height: '150px', borderRadius: '13px' }} />
              <div className="dsse-shimmer" style={{ height: '150px', borderRadius: '13px' }} />
            </div>
            <div className="dsse-shimmer" style={{ height: '240px', borderRadius: '14px' }} />
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div
            style={{
              background: '#FFF1F2',
              border: '1px solid #FECDD3',
              borderRadius: '12px',
              padding: '14px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '9px',
              color: '#9F1239',
              fontSize: '12px',
              lineHeight: 1.45,
            }}
          >
            <AlertTriangle size={16} style={{ color: '#E11D48', flexShrink: 0, marginTop: '1px' }} />
            <span>{error}</span>
          </div>
        )}

        {/* Waiting Hint when only 0 or 1 marker is set */}
        {!loading && !error && !result && (
          <div
            style={{
              background: '#FFFFFF',
              border: '1px dashed #CBD5E1',
              borderRadius: '13px',
              padding: '22px 16px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <MapPin size={24} style={{ color: markerA ? '#0D9488' : '#6366F1' }} />
            <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#0F172A' }}>
              {!markerA
                ? 'Drop Pin A on the map or paste coordinates above'
                : 'Drop Pin B on the map or paste coordinates above'}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', maxWidth: '300px', lineHeight: 1.45 }}>
              Both Pune locations will be scored side-by-side with SHAP attribution and Haversine separation.
            </div>
          </div>
        )}

        {/* Comparison Results */}
        {!loading && !error && result && (
          <>
            {/* Dual Winner Callouts */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {[
                {
                  title: 'Best for EV',
                  winner: result.winner_ev,
                  delta: Math.abs(evDelta),
                  suffix: 'EV',
                  icon: <Zap size={13} style={{ color: '#0D9488' }} />,
                  winnerAccent: result.winner_ev === 'A' ? '#6366F1' : '#0D9488',
                  winnerBg: result.winner_ev === 'A' ? '#EEF2FF' : '#F0FDFA',
                  winnerBorder: result.winner_ev === 'A' ? '#C7D2FE' : '#99F6E4',
                },
                {
                  title: 'Best for Petrol',
                  winner: result.winner_petrol,
                  delta: Math.abs(petrolDelta),
                  suffix: 'Petrol',
                  icon: <Fuel size={13} style={{ color: '#D97706' }} />,
                  winnerAccent: result.winner_petrol === 'A' ? '#6366F1' : '#0D9488',
                  winnerBg: result.winner_petrol === 'A' ? '#EEF2FF' : '#F0FDFA',
                  winnerBorder: result.winner_petrol === 'A' ? '#C7D2FE' : '#99F6E4',
                },
              ].map(card => (
                <div
                  key={card.title}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '12px',
                    padding: '11px 12px',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {card.icon}
                    <span>{card.title}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '7px', gap: '6px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '14px', fontWeight: 700, color: card.winnerAccent }}>
                      <Award size={14} />
                      Site {card.winner}
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: '999px',
                        background: card.winnerBg,
                        border: `1px solid ${card.winnerBorder}`,
                        color: card.winnerAccent,
                      }}
                    >
                      {card.delta < 0.05 ? 'Tied' : `+${card.delta.toFixed(1)} ${card.suffix}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Side-by-Side Scorecards */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <CompareSiteCard
                tag="A"
                loc={result.location_a}
                accent="#6366F1"
                bg="#EEF2FF"
                border="#C7D2FE"
              />
              <CompareSiteCard
                tag="B"
                loc={result.location_b}
                accent="#0D9488"
                bg="#F0FDFA"
                border="#99F6E4"
              />
            </div>

            {/* Interactive Recharts Grouped SHAP Comparison */}
            <section
              style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '14px',
                padding: '14px 15px',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  marginBottom: '10px',
                }}
              >
                <div>
                  <h3 style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A' }}>
                    Driver Divergence (A vs B)
                  </h3>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '1px' }}>
                    Top SHAP factor impact comparison
                  </p>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    padding: '3px',
                    borderRadius: '9px',
                    background: '#F1F5F9',
                    border: '1px solid #E2E8F0',
                  }}
                >
                  {(
                    [
                      { id: 'ev', label: 'EV', color: '#0D9488' },
                      { id: 'petrol', label: 'Petrol', color: '#D97706' },
                    ] as const
                  ).map(opt => {
                    const active = infraType === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setInfraType(opt.id)}
                        style={{
                          position: 'relative',
                          padding: '4px 10px',
                          borderRadius: '7px',
                          border: 'none',
                          background: 'transparent',
                          color: active ? opt.color : '#64748B',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {active && (
                          <motion.div
                            layoutId="compare-infra-pill"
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
                        <span style={{ position: 'relative', zIndex: 1 }}>{opt.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div style={{ width: '100%', height: `${Math.max(240, driverRows.length * 34 + 34)}px` }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={driverRows}
                    layout="vertical"
                    margin={{ top: 4, right: 12, left: 2, bottom: 4 }}
                    barGap={3}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid horizontal={false} stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      domain={[-chartDomainMax, chartDomainMax]}
                      tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'JetBrains Mono, monospace' }}
                      tickLine={false}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickFormatter={(v: number) => (v === 0 ? '0' : v.toFixed(1))}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={106}
                      tick={{ fontSize: 11, fill: '#475569', fontWeight: 500 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <ReferenceLine x={0} stroke="#94A3B8" strokeWidth={1.25} />
                    <Tooltip
                      cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                      content={props => (
                        <CompareDriverTooltip active={props.active} payload={props.payload} />
                      )}
                    />
                    <Legend
                      verticalAlign="top"
                      height={26}
                      iconType="square"
                      iconSize={8}
                      wrapperStyle={{ fontSize: '11px', fontWeight: 600 }}
                    />
                    <Bar dataKey="siteA" name="Site A" fill="#6366F1" radius={3} />
                    <Bar dataKey="siteB" name="Site B" fill="#0D9488" radius={3} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Action Controls & Dual Export Footer */}
      {(markerA || markerB || result) && (
        <div
          style={{
            padding: '10px 14px',
            background: '#FFFFFF',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
            flexWrap: 'wrap',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <button
              type="button"
              onClick={handleSwapClick}
              title="Swap A and B"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                height: '32px',
                padding: '0 8px',
                borderRadius: '8px',
                border: '1px solid #E2E8F0',
                background: '#FFFFFF',
                color: '#334155',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <ArrowLeftRight size={12} />
              <span>Swap A &#8596; B</span>
            </button>
            <button
              type="button"
              onClick={handleResetClick}
              title="Clear comparison"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                height: '32px',
                padding: '0 8px',
                borderRadius: '8px',
                border: '1px solid #FECDD3',
                background: '#FFF1F2',
                color: '#E11D48',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <RotateCcw size={12} />
              <span>Clear</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <button
              type="button"
              onClick={() => result && exportCompareJson(result)}
              disabled={!result || loading}
              title="Download raw JSON comparison report"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                height: '32px',
                padding: '0 8px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                background: !result || loading ? '#F8FAFC' : '#FFFFFF',
                color: !result || loading ? '#94A3B8' : '#0F172A',
                fontSize: '11px',
                fontWeight: 600,
                cursor: !result || loading ? 'not-allowed' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <FileJson size={12} />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!result || loading || pdfExporting}
              title="Download formatted A4 PDF comparison report"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                height: '32px',
                padding: '0 9px',
                borderRadius: '8px',
                border: `1px solid ${!result || loading ? '#E2E8F0' : '#C7D2FE'}`,
                background: !result || loading ? '#F8FAFC' : '#EEF2FF',
                color: !result || loading ? '#94A3B8' : '#6366F1',
                fontSize: '11px',
                fontWeight: 600,
                cursor: !result || loading ? 'not-allowed' : pdfExporting ? 'wait' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {pdfExporting ? (
                <Loader2 size={12} style={{ animation: 'spin 0.8s linear infinite' }} />
              ) : (
                <FileText size={12} />
              )}
              <span>{pdfExporting ? 'PDF...' : 'Export PDF'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
