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
  const city = 'pune'
  const [showHeatmap, setShowHeatmap] = useState(true)
  const [heatmapData, setHeatmapData] = useState<GeoJSON.FeatureCollection | null>(null)

  const [markerA, setMarkerA] = useState<MarkerState | null>(null)
  const [markerB, setMarkerB] = useState<MarkerState | null>(null)
  const [scoreResult, setScoreResult] = useState<ScoreResult | null>(null)
  const [scoreLoading, setScoreLoading] = useState(false)
  const [scoreError, setScoreError] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null)
  const [compareLoading, setCompareLoading] = useState(false)

  useEffect(() => {
    fetchHeatmap(city).then(setHeatmapData).catch(console.error)
  }, [city])

  const handleReset = useCallback(() => {
    setMarkerA(null); setMarkerB(null)
    setScoreResult(null); setCompareResult(null)
    setPanelOpen(false); setScoreLoading(false)
    setCompareLoading(false); setScoreError(null)
  }, [])

  const handleMapClick = useCallback(async (lat: number, lon: number) => {
    if (mode === 'score') {
      setMarkerA({ lat, lon })
      setScoreResult(null); setScoreError(null)
      setScoreLoading(true); setPanelOpen(true)
      try {
        const result = await fetchScore(lat, lon, city)
        setScoreResult(result)
      } catch {
        setScoreError('API unavailable — is the backend running on port 8001?')
      } finally {
        setScoreLoading(false)
      }
    } else if (mode === 'compare') {
      if (!markerA) {
        setMarkerA({ lat, lon })
        setPanelOpen(true)
      } else if (!markerB) {
        setMarkerB({ lat, lon })
        setCompareLoading(true)
        try {
          const result = await fetchCompare(markerA.lat, markerA.lon, lat, lon, city)
          setCompareResult(result)
        } catch {
          setScoreError('Compare failed — backend unavailable')
        } finally {
          setCompareLoading(false)
        }
      }
    }
  }, [mode, city, markerA, markerB])

  const handleModeChange = useCallback((m: AppMode) => {
    setMode(m)
    handleReset()
  }, [handleReset])

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <div style={{ position: 'absolute', inset: 0 }}>
        <DSSEMap
          mode={mode} city={city}
          markerA={markerA}
          markerB={mode === 'compare' ? markerB : null}
          onMapClick={handleMapClick}
          heatmapData={heatmapData}
          showHeatmap={showHeatmap}
        />
      </div>

      <Sidebar
        mode={mode} setMode={handleModeChange}
        showHeatmap={showHeatmap} setShowHeatmap={setShowHeatmap}
        onReset={handleReset}
        markerASet={!!markerA} markerBSet={!!markerB}
      />

      {mode === 'score' && panelOpen && (
        <ScorePanel
          result={scoreResult} loading={scoreLoading} error={scoreError}
          lat={markerA?.lat ?? null} lon={markerA?.lon ?? null}
          onClose={() => { setPanelOpen(false); setMarkerA(null); setScoreResult(null) }}
        />
      )}

      {mode === 'compare' && (panelOpen || !!markerA) && (
        <ComparePanel
          result={compareResult} loading={compareLoading}
          markerASet={!!markerA} markerBSet={!!markerB}
          onClose={handleReset}
        />
      )}

      {mode === 'research' && <ResearchPanel city={city} />}

      {/* Status bar */}
      <div style={{
        position: 'absolute', bottom: '28px', left: '50%',
        transform: 'translateX(-50%)', zIndex: 999, pointerEvents: 'none',
      }}>
        <div style={{
          background: 'rgba(10,13,20,0.85)', backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255,255,255,0.08)', borderRadius: '20px',
          padding: '6px 16px', fontSize: '11px', color: 'var(--text-muted)',
          display: 'flex', alignItems: 'center', gap: '12px',
          whiteSpace: 'nowrap',
        }}>
          <span style={{ color: '#22d3a5', fontWeight: 600 }}>&#9679; LIVE</span>
          <span>Pune &middot; {heatmapData ? `${heatmapData.features.length} hexagons` : 'Loading...'}</span>
          <span>&middot;</span>
          <span>XGBoost PU + SHAP</span>
        </div>
      </div>
    </div>
  )
}
