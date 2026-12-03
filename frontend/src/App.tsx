import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, BarChart3, Compass, GitCompareArrows, X, Zap } from 'lucide-react'
import DSSEMap from './components/DSSEMap'
import LayerDock from './components/LayerDock'
import LocationOmnibar from './components/LocationOmnibar'
import MapLegend from './components/MapLegend'
import ScorePanel from './components/ScorePanel'
import ComparePanel from './components/ComparePanel'
import ResearchPanel from './components/ResearchPanel'
import {
  extractApiError,
  fetchCompare,
  fetchHeatmap,
  fetchScore,
  fetchStations,
} from './hooks/useApi'
import type {
  AppMode,
  BasemapId,
  CompareResult,
  FlyTarget,
  HeatmapColorMode,
  HeatmapGeoJSON,
  MarkerState,
  ScoreResult,
  StationMarker,
} from './types/api'

const MODE_OPTIONS: { key: AppMode; label: string; icon: React.ReactNode }[] = [
  { key: 'score',    label: 'Explore',         icon: <Compass size={14} /> },
  { key: 'compare',  label: 'Compare A vs B',  icon: <GitCompareArrows size={14} /> },
  { key: 'research', label: 'Research & SFDS', icon: <BarChart3 size={14} /> },
]

export default function App() {
  const city = 'pune'
  const [mode, setMode] = useState<AppMode>('score')

  // Map layer state
  const [basemap, setBasemap] = useState<BasemapId>('positron')
  const [showHeatmap, setShowHeatmap] = useState(true)
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.70)
  const [colorMode, setColorMode] = useState<HeatmapColorMode>('quadrant')

  // Geospatial datasets
  const [heatmapData, setHeatmapData] = useState<HeatmapGeoJSON | null>(null)
  const [stations, setStations] = useState<StationMarker[]>([])
  const [stationsLoading, setStationsLoading] = useState(true)
  const [showEvStations, setShowEvStations] = useState(false)
  const [showPetrolStations, setShowPetrolStations] = useState(false)

  // Separate Explore vs Compare pins so switching modes never clobbers state
  const [scoreMarker, setScoreMarker] = useState<MarkerState | null>(null)
  const [compareMarkerA, setCompareMarkerA] = useState<MarkerState | null>(null)
  const [compareMarkerB, setCompareMarkerB] = useState<MarkerState | null>(null)
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null)
  const flySeqRef = useRef(0)
  const [autoCollapseSignal, setAutoCollapseSignal] = useState(0)

  // Score / Compare / App toast states
  const [scoreResult, setScoreResult] = useState<ScoreResult | null>(null)
  const [scoreLoading, setScoreLoading] = useState(false)
  const [scoreError, setScoreError] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)

  const [compareResult, setCompareResult] = useState<CompareResult | null>(null)
  const [compareLoading, setCompareLoading] = useState(false)
  const [compareError, setCompareError] = useState<string | null>(null)
  const [toastWarning, setToastWarning] = useState<string | null>(null)

  useEffect(() => {
    fetchHeatmap(city)
      .then(setHeatmapData)
      .catch(err =>
        setToastWarning(
          extractApiError(err, 'Failed to load suitability heatmap from backend.')
        )
      )
    setStationsLoading(true)
    fetchStations(city)
      .then(res => setStations(res.stations))
      .catch(err =>
        setToastWarning(
          extractApiError(err, 'Failed to load existing EV & Petrol stations overlay.')
        )
      )
      .finally(() => setStationsLoading(false))
  }, [city])

  const evStationCount = useMemo(
    () => stations.filter(s => s.type === 'ev').length,
    [stations]
  )
  const petrolStationCount = useMemo(
    () => stations.filter(s => s.type === 'petrol').length,
    [stations]
  )

  const handleReset = useCallback(() => {
    if (mode === 'compare') {
      setCompareMarkerA(null)
      setCompareMarkerB(null)
      setCompareResult(null)
      setCompareError(null)
      setCompareLoading(false)
      return
    }
    setScoreMarker(null)
    setScoreResult(null)
    setScoreError(null)
    setPanelOpen(false)
    setScoreLoading(false)
  }, [mode])

  const runComparison = useCallback(
    async (a: MarkerState, b: MarkerState) => {
      setCompareResult(null)
      setCompareError(null)
      setCompareLoading(true)
      try {
        const result = await fetchCompare(a.lat, a.lon, b.lat, b.lon, city)
        setCompareResult(result)
      } catch (err) {
        setCompareError(extractApiError(err, 'Failed to compare these two sites.'))
      } finally {
        setCompareLoading(false)
      }
    },
    [city]
  )

  const triggerScore = useCallback(
    async (lat: number, lon: number) => {
      setAutoCollapseSignal(n => n + 1)
      setScoreMarker({ lat, lon })
      setScoreResult(null)
      setScoreError(null)
      setScoreLoading(true)
      setPanelOpen(true)
      try {
        const result = await fetchScore(lat, lon, city)
        setScoreResult(result)
      } catch (err) {
        setScoreError(extractApiError(err, 'Unable to score this location.'))
      } finally {
        setScoreLoading(false)
      }
    },
    [city]
  )

  const handleMapClick = useCallback(
    async (lat: number, lon: number) => {
      setAutoCollapseSignal(n => n + 1)
      if (mode === 'score') {
        await triggerScore(lat, lon)
      } else if (mode === 'compare') {
        if (!compareMarkerA) {
          setCompareMarkerA({ lat, lon })
          setCompareError(null)
        } else {
          const nextB = { lat, lon }
          setCompareMarkerB(nextB)
          await runComparison(compareMarkerA, nextB)
        }
      }
    },
    [mode, compareMarkerA, triggerScore, runComparison]
  )

  const handleSetCompareSite = useCallback(
    async (slot: 'A' | 'B', lat: number, lon: number) => {
      setAutoCollapseSignal(n => n + 1)
      const nextPin: MarkerState = { lat, lon }
      if (slot === 'A') {
        setCompareMarkerA(nextPin)
        if (!compareMarkerB) {
          flySeqRef.current += 1
          setFlyTarget({ lat, lon, zoom: 15, key: flySeqRef.current })
          setCompareError(null)
        } else {
          await runComparison(nextPin, compareMarkerB)
        }
      } else {
        setCompareMarkerB(nextPin)
        if (!compareMarkerA) {
          flySeqRef.current += 1
          setFlyTarget({ lat, lon, zoom: 15, key: flySeqRef.current })
          setCompareError(null)
        } else {
          await runComparison(compareMarkerA, nextPin)
        }
      }
    },
    [compareMarkerA, compareMarkerB, runComparison]
  )

  const handleSwapCompareSites = useCallback(() => {
    const prevA = compareMarkerA
    const prevB = compareMarkerB
    setCompareMarkerA(prevB)
    setCompareMarkerB(prevA)

    if (compareResult) {
      const nextA = compareResult.location_b
      const nextB = compareResult.location_a
      setCompareResult({
        location_a: nextA,
        location_b: nextB,
        winner_petrol: nextA.petrol.composite >= nextB.petrol.composite ? 'A' : 'B',
        winner_ev: nextA.ev.composite >= nextB.ev.composite ? 'A' : 'B',
      })
    }
  }, [compareMarkerA, compareMarkerB, compareResult])

  const handleOmnibarSelect = useCallback(
    async (
      lat: number,
      lon: number,
      options?: { label?: string; inBounds?: boolean; zoom?: number }
    ) => {
      setAutoCollapseSignal(n => n + 1)
      flySeqRef.current += 1
      setFlyTarget({ lat, lon, zoom: options?.zoom ?? 15, key: flySeqRef.current })

      // Preserve existing markers & results when an out-of-bounds query is entered
      if (options?.inBounds === false) {
        if (mode === 'research') {
          setMode('score')
        }
        return
      }

      if (mode === 'compare') {
        if (!compareMarkerA) {
          setCompareMarkerA({ lat, lon, label: options?.label })
          setCompareError(null)
          return
        }
        if (!compareMarkerB) {
          const nextB: MarkerState = { lat, lon, label: options?.label }
          setCompareMarkerB(nextB)
          await runComparison(compareMarkerA, nextB)
          return
        }
        setToastWarning(
          'Both Site A and Site B are already pinned. Use Clear or the Site A / Site B inputs to replace one.'
        )
        return
      }

      if (mode === 'research') {
        setMode('score')
      }
      await triggerScore(lat, lon)
    },
    [mode, compareMarkerA, compareMarkerB, runComparison, triggerScore]
  )

  const handleInspectFromResearch = useCallback(
    async (lat: number, lon: number) => {
      setMode('score')
      flySeqRef.current += 1
      setFlyTarget({ lat, lon, zoom: 15, key: flySeqRef.current })
      await triggerScore(lat, lon)
    },
    [triggerScore]
  )

  const handleCompareFromScore = useCallback((lat: number, lon: number) => {
    setMode('compare')
    setCompareMarkerA({ lat, lon })
    setCompareMarkerB(null)
    setCompareResult(null)
    setCompareError(null)
    setCompareLoading(false)
    flySeqRef.current += 1
    setFlyTarget({ lat, lon, zoom: 14, key: flySeqRef.current })
  }, [])

  const handleModeChange = useCallback((nextMode: AppMode) => {
    setMode(nextMode)
  }, [])

  const handleBasemapFallback = useCallback(() => {
    setBasemap('voyager')
    setToastWarning('Light Minimal tiles unavailable — switched automatically to Street Detail (OSM).')
  }, [])

  const activeMarkerA = mode === 'compare' ? compareMarkerA : scoreMarker
  const activeMarkerB = mode === 'compare' ? compareMarkerB : null
  const splitPaneOpen = (mode === 'score' && panelOpen) || mode === 'compare'

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: 'var(--bg-canvas)',
      }}
    >
      {/* Sleek 60px Top Workspace Bar */}
      <header
        className="dsse-topbar"
        style={{
          height: '60px',
          minHeight: '60px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 1100,
        }}
      >
        {/* Left: Refined Brand Mark + Pune Status Pill */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              background: 'linear-gradient(135deg, #0D9488 0%, #6366F1 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FFFFFF',
              boxShadow: '0 2px 6px rgba(13, 148, 136, 0.25)',
            }}
          >
            <Zap size={16} />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
            <span style={{ fontSize: '14.5px', fontWeight: 700, letterSpacing: '-0.02em', color: '#0F172A' }}>
              DSSE
            </span>
            <span className="dsse-brand-sub" style={{ fontSize: '11.5px', fontWeight: 500, color: '#64748B', whiteSpace: 'nowrap' }}>
              Site Suitability
            </span>
          </div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '3px 9px',
              borderRadius: '999px',
              background: '#F0FDFA',
              border: '1px solid #99F6E4',
              fontSize: '11.5px',
              fontWeight: 600,
              color: '#0D9488',
            }}
          >
            <span
              className="status-dot-pulse"
              style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0D9488' }}
            />
            Pune
          </div>
        </div>

        {/* Center: Location Omnibar */}
        <div style={{ flex: '1 1 200px', display: 'flex', justifyContent: 'center', minWidth: 0 }}>
          <LocationOmnibar onSelectLocation={handleOmnibarSelect} />
        </div>

        {/* Right: Animated Segmented Mode Switcher */}
        <nav
          aria-label="Workspace modes"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '2px',
            height: '38px',
            padding: '3px',
            borderRadius: '10px',
            background: '#F1F5F9',
            border: '1px solid #E2E8F0',
            flexShrink: 0,
          }}
        >
          {MODE_OPTIONS.map(opt => {
            const active = mode === opt.key
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleModeChange(opt.key)}
                className="dsse-mode-btn"
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '30px',
                  borderRadius: '7px',
                  border: 'none',
                  background: 'transparent',
                  color: active ? '#0F172A' : '#64748B',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {active && (
                  <motion.div
                    layoutId="workspace-mode-pill"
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
                <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {opt.icon}
                  <span>{opt.label}</span>
                </span>
              </button>
            )
          })}
        </nav>
      </header>

      {/* Main Workspace Body below 60px bar */}
      <main
        style={{
          height: 'calc(100vh - 60px)',
          width: '100%',
          display: 'flex',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {mode === 'research' ? (
          /* Spacious Full-Width Research & SFDS Analytics View */
          <motion.section
            key="research-workspace"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            style={{ width: '100%', height: '100%' }}
          >
            <ResearchPanel
              city={city}
              heatmapData={heatmapData}
              onInspectSite={handleInspectFromResearch}
            />
          </motion.section>
        ) : (
          /* Adaptive Split-Screen Workspace (Explore & Compare A vs B) */
          <>
            <section
              aria-label="Interactive Pune Suitability Map"
              style={{
                flex: 1,
                minWidth: 0,
                height: '100%',
                position: 'relative',
              }}
            >
              <DSSEMap
                mode={mode}
                splitOpen={splitPaneOpen}
                basemap={basemap}
                onBasemapFallback={handleBasemapFallback}
                markerA={activeMarkerA}
                markerB={activeMarkerB}
                flyTarget={flyTarget}
                onMapClick={handleMapClick}
                heatmapData={heatmapData}
                showHeatmap={showHeatmap}
                heatmapOpacity={heatmapOpacity}
                colorMode={colorMode}
                stations={stations}
                showEvStations={showEvStations}
                showPetrolStations={showPetrolStations}
              />

              <LayerDock
                basemap={basemap}
                setBasemap={setBasemap}
                showHeatmap={showHeatmap}
                setShowHeatmap={setShowHeatmap}
                heatmapOpacity={heatmapOpacity}
                setHeatmapOpacity={setHeatmapOpacity}
                colorMode={colorMode}
                setColorMode={setColorMode}
                hexCount={heatmapData?.features.length ?? 0}
                showEvStations={showEvStations}
                setShowEvStations={setShowEvStations}
                showPetrolStations={showPetrolStations}
                setShowPetrolStations={setShowPetrolStations}
                evStationCount={evStationCount}
                petrolStationCount={petrolStationCount}
                stationsLoading={stationsLoading}
                mode={mode}
                markerASet={!!activeMarkerA}
                markerBSet={!!activeMarkerB}
                onReset={handleReset}
                autoCollapseSignal={autoCollapseSignal}
              />

              <MapLegend
                showHeatmap={showHeatmap}
                colorMode={colorMode}
                showEvStations={showEvStations}
                showPetrolStations={showPetrolStations}
                hasActivePin={!!activeMarkerA || !!activeMarkerB}
              />

              {/* Subtle Idle Prompt Pill */}
              <AnimatePresence>
                {!splitPaneOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.2 }}
                    className="glass-card"
                    style={{
                      position: 'absolute',
                      bottom: '18px',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      zIndex: 970,
                      padding: '7px 14px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: 500,
                      color: '#334155',
                      pointerEvents: 'none',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Click any hexagon or drop a pin to inspect EV &amp; Petrol suitability
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            <AnimatePresence initial={false}>
              {splitPaneOpen && (
                <motion.aside
                  key="right-analytics-pane"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 'auto', opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                  style={{
                    height: '100%',
                    overflow: 'hidden',
                    flexShrink: 0,
                    background: '#F8FAFC',
                    borderLeft: '1px solid #E2E8F0',
                    zIndex: 995,
                  }}
                >
                  <div style={{ width: 'clamp(390px, 41vw, 540px)', height: '100%' }}>
                    {mode === 'score' && panelOpen && (
                      <ScorePanel
                        result={scoreResult}
                        loading={scoreLoading}
                        error={scoreError}
                        lat={scoreMarker?.lat ?? null}
                        lon={scoreMarker?.lon ?? null}
                        onClose={() => {
                          setPanelOpen(false)
                          setScoreMarker(null)
                          setScoreResult(null)
                          setScoreError(null)
                        }}
                        onCompareSite={handleCompareFromScore}
                      />
                    )}

                    {mode === 'compare' && (
                      <ComparePanel
                        result={compareResult}
                        loading={compareLoading}
                        error={compareError}
                        markerA={compareMarkerA}
                        markerB={compareMarkerB}
                        onSetSite={handleSetCompareSite}
                        onSwap={handleSwapCompareSites}
                        onReset={handleReset}
                        onClose={() => setMode('score')}
                      />
                    )}
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>
          </>
        )}

        {/* Dismissible Backend / UX Warning Toast */}
        <AnimatePresence>
          {toastWarning && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="glass-card-elevated"
              style={{
                position: 'fixed',
                top: '72px',
                right: '18px',
                zIndex: 1300,
                maxWidth: '410px',
                padding: '10px 12px',
                borderRadius: '11px',
                background: 'var(--rose-soft)',
                border: '1px solid var(--rose-border)',
                color: '#9F1239',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                fontSize: '12px',
                fontWeight: 500,
                lineHeight: 1.4,
              }}
            >
              <AlertTriangle size={15} style={{ color: 'var(--rose-accent)', flexShrink: 0, marginTop: '1px' }} />
              <span style={{ flex: 1 }}>{toastWarning}</span>
              <button
                type="button"
                onClick={() => setToastWarning(null)}
                aria-label="Dismiss alert"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#9F1239',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  flexShrink: 0,
                }}
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  )
}
