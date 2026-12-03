import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Fuel,
  Hexagon,
  Layers,
  Map as MapIcon,
  RotateCcw,
  Satellite,
  X,
  Zap,
} from 'lucide-react'
import type { AppMode, BasemapId, HeatmapColorMode } from '../types/api'

interface Props {
  basemap: BasemapId
  setBasemap: (b: BasemapId) => void
  showHeatmap: boolean
  setShowHeatmap: (v: boolean) => void
  heatmapOpacity: number
  setHeatmapOpacity: (v: number) => void
  colorMode: HeatmapColorMode
  setColorMode: (m: HeatmapColorMode) => void
  hexCount: number
  showEvStations: boolean
  setShowEvStations: (v: boolean) => void
  showPetrolStations: boolean
  setShowPetrolStations: (v: boolean) => void
  evStationCount: number
  petrolStationCount: number
  stationsLoading: boolean
  mode: AppMode
  markerASet: boolean
  markerBSet: boolean
  onReset: () => void
  autoCollapseSignal: number
}

const BASEMAP_OPTIONS: { id: BasemapId; label: string; icon: React.ReactNode }[] = [
  { id: 'positron', label: 'Light Minimal', icon: <MapIcon size={13} /> },
  { id: 'voyager', label: 'Street Detail', icon: <Layers size={13} /> },
  { id: 'satellite', label: 'Satellite', icon: <Satellite size={13} /> },
]

const COLOR_MODE_OPTIONS: { id: HeatmapColorMode; label: string }[] = [
  { id: 'quadrant', label: '4-Quadrant' },
  { id: 'ev', label: 'EV Score' },
  { id: 'petrol', label: 'Petrol Score' },
]

export default function LayerDock({
  basemap,
  setBasemap,
  showHeatmap,
  setShowHeatmap,
  heatmapOpacity,
  setHeatmapOpacity,
  colorMode,
  setColorMode,
  hexCount,
  showEvStations,
  setShowEvStations,
  showPetrolStations,
  setShowPetrolStations,
  evStationCount,
  petrolStationCount,
  stationsLoading,
  mode,
  markerASet,
  markerBSet,
  onReset,
  autoCollapseSignal,
}: Props) {
  const [open, setOpen] = useState(false)
  const dockRef = useRef<HTMLDivElement>(null)

  // Auto-collapse popover whenever a site/preset/pin action triggers
  useEffect(() => {
    if (autoCollapseSignal > 0) {
      setOpen(false)
    }
  }, [autoCollapseSignal])

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleOutsideClick)
      return () => document.removeEventListener('mousedown', handleOutsideClick)
    }
  }, [open])

  const activeLayerCount =
    (showHeatmap ? 1 : 0) + (showEvStations ? 1 : 0) + (showPetrolStations ? 1 : 0)

  return (
    <div
      ref={dockRef}
      style={{
        position: 'absolute',
        top: '14px',
        left: '14px',
        zIndex: 990,
      }}
    >
      {/* Compact Floating "Layers" Pill Button */}
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-expanded={open}
        aria-label="Toggle map layers popover"
        className="glass-card"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          height: '38px',
          padding: '0 12px',
          borderRadius: '999px',
          cursor: 'pointer',
          color: 'var(--text-primary)',
          borderColor: open ? 'var(--ev-accent)' : 'var(--border-subtle)',
          boxShadow: open
            ? '0 0 0 3px rgba(13, 148, 136, 0.12), var(--shadow-float)'
            : 'var(--shadow-float)',
          transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
        }}
      >
        <Layers size={15} style={{ color: 'var(--ev-accent)' }} />
        <span style={{ fontSize: '12.5px', fontWeight: 600 }}>Layers</span>
        <span
          className="mono"
          style={{
            minWidth: '20px',
            height: '20px',
            padding: '0 6px',
            borderRadius: '999px',
            background: activeLayerCount > 0 ? 'var(--ev-soft)' : 'var(--bg-subtle)',
            border: `1px solid ${activeLayerCount > 0 ? 'var(--ev-border)' : 'var(--border-subtle)'}`,
            color: activeLayerCount > 0 ? 'var(--ev-accent)' : 'var(--text-muted)',
            fontSize: '11px',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {activeLayerCount}
        </span>
      </button>

      {/* Expandable Frosted-White Popover Card */}
      <AnimatePresence>
        {open && (
          <motion.aside
            initial={{ opacity: 0, scale: 0.94, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="glass-card-elevated"
            style={{
              marginTop: '8px',
              width: '280px',
              borderRadius: '14px',
              transformOrigin: 'top left',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '11px 14px',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                Map &amp; Overlay Controls
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Collapse layers popover"
                style={{
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '6px',
                  width: '24px',
                  height: '24px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                <X size={13} />
              </button>
            </div>

            <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Basemap Switcher */}
              <div>
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    marginBottom: '7px',
                  }}
                >
                  Basemap
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                  {BASEMAP_OPTIONS.map(opt => {
                    const active = basemap === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBasemap(opt.id)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '7px 4px',
                          borderRadius: '8px',
                          border: `1px solid ${active ? 'var(--ev-accent)' : 'var(--border-subtle)'}`,
                          background: active ? 'var(--ev-soft)' : '#FFFFFF',
                          color: active ? 'var(--ev-accent)' : 'var(--text-secondary)',
                          fontSize: '10.5px',
                          fontWeight: active ? 600 : 500,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.icon}
                        <span style={{ textAlign: 'center', lineHeight: 1.15 }}>{opt.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div style={{ height: '1px', background: 'var(--border-subtle)' }} />

              {/* H3 Heatmap Controls */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: showHeatmap ? '10px' : 0,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <Hexagon size={14} style={{ color: 'var(--hybrid-accent)' }} />
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        H3 Suitability Grid
                      </div>
                      <div className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                        {hexCount > 0 ? `${hexCount} hexagons` : 'Loading grid...'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showHeatmap}
                    aria-label="Toggle H3 heatmap"
                    onClick={() => setShowHeatmap(!showHeatmap)}
                    style={{
                      width: '36px',
                      height: '20px',
                      borderRadius: '999px',
                      border: 'none',
                      padding: '2px',
                      background: showHeatmap ? 'var(--ev-accent)' : 'var(--border-strong)',
                      cursor: 'pointer',
                      position: 'relative',
                      transition: 'background 0.18s ease',
                      flexShrink: 0,
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: '#FFFFFF',
                        boxShadow: '0 1px 3px rgba(15,23,42,0.2)',
                        transform: showHeatmap ? 'translateX(16px)' : 'translateX(0)',
                        transition: 'transform 0.18s ease',
                      }}
                    />
                  </button>
                </div>

                {showHeatmap && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                      {COLOR_MODE_OPTIONS.map(opt => {
                        const active = colorMode === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setColorMode(opt.id)}
                            style={{
                              padding: '6px 4px',
                              borderRadius: '7px',
                              border: `1px solid ${active ? 'var(--hybrid-border)' : 'var(--border-subtle)'}`,
                              background: active ? 'var(--hybrid-soft)' : '#FFFFFF',
                              color: active ? 'var(--hybrid-accent)' : 'var(--text-secondary)',
                              fontSize: '10.5px',
                              fontWeight: active ? 600 : 500,
                              cursor: 'pointer',
                              textAlign: 'center',
                            }}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>

                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '11px',
                          color: 'var(--text-secondary)',
                          marginBottom: '4px',
                        }}
                      >
                        <span>Layer Opacity</span>
                        <span className="mono" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {Math.round(heatmapOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={0.95}
                        step={0.05}
                        value={heatmapOpacity}
                        onChange={e => setHeatmapOpacity(parseFloat(e.target.value))}
                        className="dsse-slider"
                        aria-label="Heatmap opacity"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ height: '1px', background: 'var(--border-subtle)' }} />

              {/* Existing Stations */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '7px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                    }}
                  >
                    Existing Infrastructure
                  </span>
                  {stationsLoading && (
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Syncing...</span>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '7px 9px',
                      borderRadius: '8px',
                      border: `1px solid ${showEvStations ? 'var(--ev-border)' : 'var(--border-subtle)'}`,
                      background: showEvStations ? 'var(--ev-soft)' : '#FFFFFF',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 500 }}>
                      <input
                        type="checkbox"
                        checked={showEvStations}
                        onChange={e => setShowEvStations(e.target.checked)}
                        style={{ accentColor: 'var(--ev-accent)', width: '14px', height: '14px', cursor: 'pointer' }}
                      />
                      <Zap size={13} style={{ color: 'var(--ev-accent)' }} />
                      <span>EV Chargers</span>
                    </span>
                    <span className="mono" style={{ fontSize: '10.5px', color: 'var(--ev-accent)', fontWeight: 600 }}>
                      {evStationCount}
                    </span>
                  </label>

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '7px 9px',
                      borderRadius: '8px',
                      border: `1px solid ${showPetrolStations ? 'var(--petrol-border)' : 'var(--border-subtle)'}`,
                      background: showPetrolStations ? 'var(--petrol-soft)' : '#FFFFFF',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 500 }}>
                      <input
                        type="checkbox"
                        checked={showPetrolStations}
                        onChange={e => setShowPetrolStations(e.target.checked)}
                        style={{ accentColor: 'var(--petrol-accent)', width: '14px', height: '14px', cursor: 'pointer' }}
                      />
                      <Fuel size={13} style={{ color: 'var(--petrol-accent)' }} />
                      <span>Petrol Pumps</span>
                    </span>
                    <span className="mono" style={{ fontSize: '10.5px', color: 'var(--petrol-accent)', fontWeight: 600 }}>
                      {petrolStationCount}
                    </span>
                  </label>
                </div>
              </div>

              {mode === 'compare' && (markerASet || markerBSet) && (
                <>
                  <div style={{ height: '1px', background: 'var(--border-subtle)' }} />
                  <button
                    type="button"
                    onClick={onReset}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '7px',
                      borderRadius: '8px',
                      border: '1px solid var(--rose-border)',
                      background: 'var(--rose-soft)',
                      color: 'var(--rose-accent)',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <RotateCcw size={13} />
                    Reset Comparison Pins
                  </button>
                </>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  )
}
