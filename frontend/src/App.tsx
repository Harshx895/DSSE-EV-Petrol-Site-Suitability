import React, { useState, useCallback, useEffect } from 'react'
import DSSEMap from './components/DSSEMap'
import Sidebar from './components/Sidebar'
import ScorePanel from './components/ScorePanel'
import ComparePanel from './components/ComparePanel'
import ResearchPanel from './components/ResearchPanel'
import { fetchScore, fetchCompare, fetchHeatmap } from './hooks/useApi'
import type { AppMode, MarkerState, ScoreResult, CompareResult } from './types/api'

export default function App() {
  const [mode, setMode] = useState<AppMode>('score')
  const [city] = useState('pune')
  const [showHeatmap, setShowHeatmap] = useState(true)
  const [heatmapData, setHeatmapData] = useState<GeoJSON.FeatureCollection | null>(null)

  // Score mode state
  const [markerA, setMarkerA] = useState<MarkerState | null>(null)
  const [scoreResult, setScoreResult] = useState<ScoreResult | null>(null)
  const [scoreLoading, setScoreLoading] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)

  // Compare mode state
  const [markerB, setMarkerB] = useState<MarkerState | null>(null)
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null)
  const [compareLoading, setCompareLoading] = useState(false)

  // Load heatmap GeoJSON on mount
  useEffect(() => {
    fetchHeatmap(city).then(setHeatmapData).catch(() => {})
  }, [city])

  const handleReset = useCallback(() => {
    setMarkerA(null)
    setMarkerB(null)
    setScoreResult(null)
    setCompareResult(null)
    setPanelOpen(false)
    setScoreLoading(false)
    setCompareLoading(false)
  }, [])

  const handleMapClick = useCallback(async (lat: number, lon: number) => {
    if (mode === 'score') {
      setMarkerA({ lat, lon })
      setScoreResult(null)
      setScoreLoading(true)
      setPanelOpen(true)
      try {
        const result = await fetchScore(lat, lon, city)
        setScoreResult(result)
      } catch (err) {
        console.error('Score fetch failed:', err)
      } finally {
        setScoreLoading(false)
      }
    }

    if (mode === 'compare') {
      if (!markerA) {
        setMarkerA({ lat, lon })
      } else if (!markerB) {
        const bMarker = { lat, lon }
        setMarkerB(bMarker)
        setCompareResult(null)
        setCompareLoading(true)
        setPanelOpen(true)
        try {
          const result = await fetchCompare(markerA.lat, markerA.lon, lat, lon, city)
          setCompareResult(result)
        } catch (err) {
          console.error('Compare fetch failed:', err)
        } finally {
          setCompareLoading(false)
        }
      }
    }
  }, [mode, city, markerA, markerB])

  const rightPanelOpen = panelOpen && mode !== 'research'
  const researchOpen = mode === 'research'

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column' }}>
      {/* Full-screen map */}
      <div style={{ position: 'absolute', inset: 0 }}>
        <DSSEMap
          mode={mode}
          city={city}
          markerA={markerA}
          markerB={mode === 'compare' ? markerB : null}
          onMapClick={handleMapClick}
          heatmapData={heatmapData}
          showHeatmap={showHeatmap}
        />
      </div>

      {/* Left sidebar */}
      <Sidebar
        mode={mode}
        setMode={setMode}
        showHeatmap={showHeatmap}
        setShowHeatmap={setShowHeatmap}
        city={city}
        setCity={() => {}}
        onReset={handleReset}
        markerASet={markerA !== null}
        markerBSet={markerB !== null}
      />

      {/* Score panel */}
      {mode === 'score' && panelOpen && (
        <ScorePanel
          result={scoreResult!}
          loading={scoreLoading}
          lat={markerA?.lat ?? null}
          lon={markerA?.lon ?? null}
          onClose={() => { setPanelOpen(false); setMarkerA(null); setScoreResult(null) }}
        />
      )}

      {/* Compare panel */}
      {mode === 'compare' && (panelOpen || markerA) && (
        <ComparePanel
          result={compareResult}
          loading={compareLoading}
          markerASet={markerA !== null}
          markerBSet={markerB !== null}
          onClose={handleReset}
        />
      )}

      {/* Research panel */}
      {mode === 'research' && (
        <ResearchPanel city={city} />
      )}

      {/* Bottom status bar */}
      <div style={{
        position: 'absolute', bottom: '28px', left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 999, pointerEvents: 'none',
      }}>
        <div style={{
          background: 'rgba(10,13,20,0.85)',
          backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '20px', padding: '6px 16px',
          fontSize: '11px', color: 'var(--text-muted)',
          display: 'flex', alignItems: 'center', gap: '12px',
        }}>
          <span style={{ color: '#22d3a5', fontWeight: 600 }}>● LIVE</span>
          <span>Pune · {heatmapData ? `${heatmapData.features.length} hexagons` : 'Loading…'}</span>
          <span>·</span>
          <span>XGBoost PU · SHAP</span>
        </div>
      </div>
    </div>
  )
}
