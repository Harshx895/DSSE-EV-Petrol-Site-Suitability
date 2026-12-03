import React, { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  Check,
  Copy,
  FileJson,
  FileText,
  Fuel,
  GitCompareArrows,
  Loader2,
  Route,
  Store,
  X,
  Zap,
} from 'lucide-react'
import type { ScoreResult } from '../types/api'
import { exportSiteJson, exportSitePdf } from '../utils/exportReports'
import {
  FEATURE_GROUPS,
  formatSpatialValue,
  getFeatureLabel,
} from '../utils/features'
import ScoreRing from './ScoreRing'
import ShapChart from './ShapChart'
import QuadrantBadge from './QuadrantBadge'

interface Props {
  result: ScoreResult | null
  loading: boolean
  error: string | null
  lat: number | null
  lon: number | null
  onClose: () => void
  onCompareSite: (lat: number, lon: number) => void
}

const GROUP_ICONS: Record<'roads' | 'dwell' | 'grid', React.ReactNode> = {
  roads: <Route size={13} style={{ color: '#6366F1' }} />,
  dwell: <Store size={13} style={{ color: '#0D9488' }} />,
  grid: <Zap size={13} style={{ color: '#D97706' }} />,
}

function getVerdictDescription(result: ScoreResult): string | undefined {
  const hasWarnings = Boolean(result.warnings && result.warnings.length > 0)
  const blocked =
    result.constraints_passed === false ||
    /^blocked by hard spatial constraint/i.test(result.quadrant_label ?? '')
  if (blocked && hasWarnings) {
    return 'Blocked by hard spatial constraints. Underlying ML scores shown for reference.'
  }
  return result.quadrant_label
}

function ShimmerSkeleton() {
  return (
    <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="dsse-shimmer" style={{ height: '62px', borderRadius: '12px' }} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <div className="dsse-shimmer" style={{ height: '220px', borderRadius: '14px' }} />
        <div className="dsse-shimmer" style={{ height: '220px', borderRadius: '14px' }} />
      </div>
      <div className="dsse-shimmer" style={{ height: '290px', borderRadius: '14px' }} />
      <div className="dsse-shimmer" style={{ height: '180px', borderRadius: '14px' }} />
    </div>
  )
}

export default function ScorePanel({
  result,
  loading,
  error,
  lat,
  lon,
  onClose,
  onCompareSite,
}: Props) {
  const [shapType, setShapType] = useState<'ev' | 'petrol'>('ev')
  const [copied, setCopied] = useState(false)
  const [pdfExporting, setPdfExporting] = useState(false)

  function handleCopyCoords() {
    if (lat === null || lon === null) return
    const text = `${lat.toFixed(5)}, ${lon.toFixed(5)}`
    navigator.clipboard?.writeText(text).catch(() => undefined)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  async function handleExportPdf() {
    if (!result || pdfExporting) return
    setPdfExporting(true)
    try {
      await exportSitePdf(result)
    } finally {
      setPdfExporting(false)
    }
  }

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
      {/* Sticky Decision Hero Header */}
      <div
        style={{
          padding: '14px 20px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            marginBottom: result && !loading ? '12px' : 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: '10.5px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                marginBottom: '4px',
              }}
            >
              Site Decision Workspace
            </div>

            {lat !== null && lon !== null && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="mono" style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>
                  {lat.toFixed(5)}°N, {lon.toFixed(5)}°E
                </span>
                <button
                  type="button"
                  onClick={handleCopyCoords}
                  title="Copy coordinates"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    height: '24px',
                    padding: '0 8px',
                    borderRadius: '6px',
                    border: `1px solid ${copied ? '#99F6E4' : '#E2E8F0'}`,
                    background: copied ? '#F0FDFA' : '#F8FAFC',
                    color: copied ? '#0D9488' : '#475569',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close site analytics pane"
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
              flexShrink: 0,
            }}
          >
            <X size={15} />
          </button>
        </div>

        {!loading && result && (
          <QuadrantBadge
            quadrant={result.quadrant}
            quadrantLabel={getVerdictDescription(result)}
            large
          />
        )}
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <ShimmerSkeleton />
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            padding: '28px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'var(--rose-soft)',
              border: '1px solid var(--rose-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rose-accent)',
            }}
          >
            <AlertTriangle size={22} />
          </div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: '#9F1239', maxWidth: '320px', lineHeight: 1.5 }}>
            {error}
          </div>
        </div>
      )}

      {/* Loaded Analytics Workspace */}
      {!loading && result && (
        <>
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '16px 20px 22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            {/* Hard Constraint Alerts */}
            <AnimatePresence>
              {result.warnings && result.warnings.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  style={{
                    background: '#FFF1F2',
                    border: '1px solid #FECDD3',
                    borderRadius: '12px',
                    padding: '11px 13px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  {result.warnings.map((w, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        fontSize: '12px',
                        fontWeight: 500,
                        color: '#9F1239',
                        lineHeight: 1.45,
                      }}
                    >
                      <AlertTriangle size={15} style={{ color: '#E11D48', flexShrink: 0, marginTop: '1px' }} />
                      <span>{w}</span>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Dual Suitability Scorecards */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              {[
                {
                  key: 'ev',
                  title: 'EV Charging',
                  score: result.ev,
                  accent: '#0D9488',
                  softBg: '#F0FDFA',
                  softBorder: '#99F6E4',
                  icon: <Zap size={14} />,
                },
                {
                  key: 'petrol',
                  title: 'Petrol Station',
                  score: result.petrol,
                  accent: '#D97706',
                  softBg: '#FFFBEB',
                  softBorder: '#FDE68A',
                  icon: <Fuel size={14} />,
                },
              ].map(card => {
                const isViable = card.score.composite >= 45
                return (
                  <motion.div
                    key={card.key}
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.18 }}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '14px',
                      padding: '14px',
                      boxShadow: 'var(--shadow-sm)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '12px',
                          fontWeight: 700,
                          color: card.accent,
                        }}
                      >
                        {card.icon}
                        {card.title}
                      </span>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 600,
                          padding: '2px 6px',
                          borderRadius: '999px',
                          background: isViable ? card.softBg : '#F1F5F9',
                          border: `1px solid ${isViable ? card.softBorder : '#CBD5E1'}`,
                          color: isViable ? card.accent : '#64748B',
                        }}
                      >
                        {isViable ? 'Viable' : 'Sub-45'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <ScoreRing value={card.score.composite} color={card.accent} size={102} strokeWidth={8} />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {[
                        { label: 'PU Viability (85%)', val: card.score.viability },
                        { label: 'ACTI Throughput (15%)', val: card.score.throughput },
                      ].map(sub => (
                        <div key={sub.label}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', marginBottom: '3px' }}>
                            <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{sub.label}</span>
                            <span className="mono" style={{ fontWeight: 600, color: '#0F172A' }}>
                              {sub.val.toFixed(1)}
                            </span>
                          </div>
                          <div style={{ height: '5px', borderRadius: '999px', background: '#F1F5F9', overflow: 'hidden' }}>
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min(Math.max(sub.val, 0), 100)}%` }}
                              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                              style={{ height: '100%', background: card.accent, borderRadius: '999px' }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '5px 8px',
                        borderRadius: '8px',
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        fontSize: '10.5px',
                      }}
                    >
                      <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>Conformal 90%</span>
                      <span className="mono" style={{ fontWeight: 600, color: '#334155' }}>
                        {card.score.interval[0].toFixed(1)} – {card.score.interval[1].toFixed(1)}
                      </span>
                    </div>
                  </motion.div>
                )
              })}
            </div>

            {/* Interactive SHAP Explainability Card */}
            <section
              style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '14px',
                padding: '15px 16px',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  marginBottom: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h3 style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                    SHAP Feature Attribution
                  </h3>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Top drivers pushing suitability up or down
                  </p>
                </div>

                {/* Animated layoutId Toggle */}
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
                      { id: 'ev', label: 'EV Drivers', color: '#0D9488' },
                      { id: 'petrol', label: 'Petrol Drivers', color: '#D97706' },
                    ] as const
                  ).map(opt => {
                    const active = shapType === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setShapType(opt.id)}
                        style={{
                          position: 'relative',
                          padding: '5px 10px',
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
                            layoutId="shap-driver-pill"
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

              <ShapChart
                values={shapType === 'ev' ? result.shap.ev : result.shap.petrol}
                features={result.features}
                accentColor={shapType === 'ev' ? '#0D9488' : '#D97706'}
                maxDisplay={10}
              />

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '14px',
                  marginTop: '6px',
                  paddingTop: '8px',
                  borderTop: '1px solid #F1F5F9',
                  fontSize: '10.5px',
                  color: 'var(--text-muted)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '2px',
                      background: shapType === 'ev' ? '#0D9488' : '#D97706',
                    }}
                  />
                  Positive boost
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#E11D48' }} />
                  Negative drag
                </span>
              </div>
            </section>

            {/* 14-Feature Spatial Profile Card */}
            <section
              style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '14px',
                padding: '15px 16px',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
              }}
            >
              <div>
                <h3 style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                  14-Feature Spatial Profile
                </h3>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Extracted from 13 local KDTree indices (0.5 km &amp; 1 km catchment)
                </p>
              </div>

              {FEATURE_GROUPS.map((group, gIdx) => (
                <motion.div
                  key={group.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: gIdx * 0.06 }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#334155',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      marginBottom: '7px',
                    }}
                  >
                    {GROUP_ICONS[group.id]}
                    <span>{group.title}</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {group.keys.map(key => {
                      const raw = result.features?.[key]
                      const isHighGridCost = key === 'power_grid_dist_m' && typeof raw === 'number' && raw > 2500
                      return (
                        <div
                          key={key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            background: isHighGridCost ? '#FFF1F2' : '#F8FAFC',
                            border: `1px solid ${isHighGridCost ? '#FECDD3' : '#E2E8F0'}`,
                          }}
                        >
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 500,
                              color: isHighGridCost ? '#9F1239' : '#475569',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={getFeatureLabel(key)}
                          >
                            {getFeatureLabel(key, true)}
                          </span>
                          <span
                            className="mono"
                            style={{
                              fontSize: '11.5px',
                              fontWeight: 700,
                              color: isHighGridCost ? '#E11D48' : '#0F172A',
                              flexShrink: 0,
                            }}
                          >
                            {formatSpatialValue(key, raw)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </motion.div>
              ))}
            </section>
          </div>

          {/* Sticky Action Footer */}
          <div
            style={{
              padding: '10px 14px',
              background: '#FFFFFF',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '6px',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={() => onCompareSite(result.lat, result.lon)}
              style={{
                flex: '1 1 auto',
                height: '34px',
                padding: '0 10px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                borderRadius: '8px',
                border: 'none',
                background: '#0F172A',
                color: '#FFFFFF',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <GitCompareArrows size={13} />
              Compare Site
            </button>

            <button
              type="button"
              onClick={() => exportSiteJson(result)}
              title="Download raw JSON site report"
              style={{
                height: '34px',
                padding: '0 9px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#0F172A',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <FileJson size={13} style={{ color: '#475569' }} />
              Export JSON
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={pdfExporting}
              title="Download formatted A4 PDF report"
              style={{
                height: '34px',
                padding: '0 9px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                borderRadius: '8px',
                border: '1px solid #99F6E4',
                background: '#F0FDFA',
                color: '#0D9488',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: pdfExporting ? 'wait' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {pdfExporting ? (
                <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} />
              ) : (
                <FileText size={13} />
              )}
              <span>{pdfExporting ? 'PDF...' : 'Export PDF'}</span>
            </button>
          </div>
        </>
      )}
    </div>
  )
}
