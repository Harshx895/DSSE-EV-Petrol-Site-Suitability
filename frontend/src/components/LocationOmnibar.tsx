import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { extractApiError, parseLocationQuery } from '../hooks/useApi'

export interface PunePreset {
  name: string
  area: string
  lat: number
  lon: number
}

// Verified strictly within Pune bounding box: 18.40–18.63°N, 73.75–73.98°E
export const PUNE_PRESETS: PunePreset[] = [
  { name: 'Koregaon Park',        area: 'Central-East · Lifestyle & Cafes',  lat: 18.5362, lon: 73.8940 },
  { name: 'FC Road / Shivajinagar', area: 'Urban Core · Metro & Transit',    lat: 18.5225, lon: 73.8414 },
  { name: 'Baner',                area: 'North-West Corridor · Residential', lat: 18.5590, lon: 73.7868 },
  { name: 'Viman Nagar',          area: 'North-East · Airport & Retail',     lat: 18.5679, lon: 73.9143 },
  { name: 'Magarpatta City',      area: 'East · IT Township & Offices',      lat: 18.5158, lon: 73.9272 },
  { name: 'Kothrud',              area: 'West · High-Density Residential',   lat: 18.5074, lon: 73.8077 },
  { name: 'Kharadi',              area: 'East IT Hub · EON & Arterial',      lat: 18.5515, lon: 73.9475 },
  { name: 'Aundh',                area: 'North-West · Commercial & Retail',  lat: 18.5580, lon: 73.8075 },
]

const PUNE_BBOX = { south: 18.40, north: 18.63, west: 73.75, east: 73.98 }

interface Props {
  onSelectLocation: (
    lat: number,
    lon: number,
    options?: { label?: string; inBounds?: boolean; zoom?: number }
  ) => void
}

export default function LocationOmnibar({ onSelectLocation }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || q.startsWith('http') || /^[\d.\s,+-]+$/.test(q)) {
      return PUNE_PRESETS
    }
    return PUNE_PRESETS.filter(
      p => p.name.toLowerCase().includes(q) || p.area.toLowerCase().includes(q)
    )
  }, [query])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) {
      setOpen(true)
      return
    }

    // If text exactly matches a preset name, jump straight there
    const presetMatch = PUNE_PRESETS.find(
      p => p.name.toLowerCase() === trimmed.toLowerCase()
    )
    if (presetMatch) {
      handlePresetClick(presetMatch)
      return
    }

    setLoading(true)
    setWarning(null)
    setOpen(false)
    try {
      const parsed = await parseLocationQuery(trimmed)
      if (!parsed.in_pune_bounds) {
        setWarning(
          parsed.warning ||
            `Location (${parsed.lat.toFixed(4)}, ${parsed.lon.toFixed(4)}) is outside Pune bounds (18.40–18.63°N, 73.75–73.98°E).`
        )
      }
      onSelectLocation(parsed.lat, parsed.lon, {
        inBounds: parsed.in_pune_bounds,
        zoom: 15,
      })
    } catch (err) {
      setWarning(
        extractApiError(
          err,
          'Could not parse location. Paste a Google Maps link or enter "18.5312, 73.8474".'
        )
      )
    } finally {
      setLoading(false)
    }
  }

  function handlePresetClick(preset: PunePreset) {
    setQuery(`${preset.name} (${preset.lat.toFixed(4)}, ${preset.lon.toFixed(4)})`)
    setOpen(false)
    setWarning(null)
    onSelectLocation(preset.lat, preset.lon, {
      label: preset.name,
      inBounds: true,
      zoom: 15,
    })
  }

  function handleLocateMe() {
    if (!navigator.geolocation) {
      setWarning('Browser geolocation is not supported in this environment.')
      return
    }
    setGpsLoading(true)
    setWarning(null)
    setOpen(false)
    navigator.geolocation.getCurrentPosition(
      pos => {
        setGpsLoading(false)
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lon = Number(pos.coords.longitude.toFixed(6))
        const inBounds =
          lat >= PUNE_BBOX.south &&
          lat <= PUNE_BBOX.north &&
          lon >= PUNE_BBOX.west &&
          lon <= PUNE_BBOX.east

        setQuery(`${lat.toFixed(4)}, ${lon.toFixed(4)}`)
        if (!inBounds) {
          setWarning(
            `Your GPS coordinates (${lat.toFixed(4)}, ${lon.toFixed(4)}) are outside Pune bounds (18.40–18.63°N, 73.75–73.98°E).`
          )
        }
        onSelectLocation(lat, lon, { inBounds, zoom: 15 })
      },
      err => {
        setGpsLoading(false)
        setWarning(err.message || 'Unable to retrieve your current GPS location.')
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', maxWidth: '470px' }}>
      <form
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          height: '40px',
          padding: '0 6px 0 13px',
          borderRadius: '999px',
          background: open ? '#FFFFFF' : '#F8FAFC',
          border: `1px solid ${open ? 'var(--ev-accent)' : '#E2E8F0'}`,
          boxShadow: open
            ? '0 0 0 3px rgba(13, 148, 136, 0.14), var(--shadow-sm)'
            : 'inset 0 1px 2px rgba(15, 23, 42, 0.03)',
          transition: 'border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease',
        }}
      >
        {loading ? (
          <Loader2
            size={16}
            style={{ color: 'var(--ev-accent)', flexShrink: 0, animation: 'spin 0.8s linear infinite' }}
          />
        ) : (
          <Search size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
        )}

        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={e => {
            setQuery(e.target.value)
            if (!open) setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              setOpen(false)
              inputRef.current?.blur()
            }
          }}
          placeholder="Paste Google Maps link, lat, lon, or jump to Pune area..."
          aria-label="Search coordinates or Google Maps link"
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'var(--text-primary)',
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'var(--font-sans)',
          }}
        />

        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setWarning(null)
              inputRef.current?.focus()
            }}
            title="Clear search"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              borderRadius: '6px',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={14} />
          </button>
        )}

        <button
          type="button"
          onClick={handleLocateMe}
          disabled={gpsLoading}
          title="Locate Me (GPS)"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            height: '28px',
            padding: '0 9px',
            borderRadius: '999px',
            border: '1px solid var(--border-subtle)',
            background: '#FFFFFF',
            color: 'var(--text-secondary)',
            fontSize: '11.5px',
            fontWeight: 600,
            cursor: gpsLoading ? 'wait' : 'pointer',
            flexShrink: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {gpsLoading ? (
            <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite', color: 'var(--ev-accent)' }} />
          ) : (
            <LocateFixed size={13} style={{ color: 'var(--ev-accent)' }} />
          )}
          <span className="dsse-gps-label">GPS</span>
        </button>

        <button
          type="submit"
          disabled={loading}
          style={{
            height: '28px',
            padding: '0 13px',
            borderRadius: '999px',
            border: 'none',
            background: 'var(--text-primary)',
            color: '#FFFFFF',
            fontSize: '12px',
            fontWeight: 600,
            cursor: loading ? 'wait' : 'pointer',
            flexShrink: 0,
          }}
        >
          Go
        </button>
      </form>

      {/* Quick-Jump Presets Dropdown */}
      {open && (
        <div
          className="glass-card-elevated fade-in"
          style={{
            position: 'absolute',
            top: '52px',
            left: 0,
            right: 0,
            borderRadius: '12px',
            padding: '8px',
            zIndex: 1200,
            maxHeight: '340px',
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 8px 8px',
              borderBottom: '1px solid var(--border-subtle)',
              marginBottom: '6px',
            }}
          >
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              <Sparkles size={12} style={{ color: 'var(--ev-accent)' }} />
              Pune Quick-Jump Presets
            </span>
            <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
              18.40–18.63°N · 73.75–73.98°E
            </span>
          </div>

          {filteredPresets.length === 0 ? (
            <div style={{ padding: '12px 10px', fontSize: '12px', color: 'var(--text-muted)' }}>
              Press <strong>Enter</strong> or click <strong>Go</strong> to resolve via{' '}
              <span className="mono">/api/parse-location</span>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '4px' }}>
              {filteredPresets.map(preset => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 9px',
                    borderRadius: '8px',
                    border: '1px solid transparent',
                    background: 'transparent',
                    cursor: 'pointer',
                    transition: 'background 0.12s ease, border-color 0.12s ease',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = 'var(--bg-subtle)'
                    e.currentTarget.style.borderColor = 'var(--border-subtle)'
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = 'transparent'
                    e.currentTarget.style.borderColor = 'transparent'
                  }}
                >
                  <MapPin
                    size={14}
                    style={{ color: 'var(--ev-accent)', marginTop: '2px', flexShrink: 0 }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {preset.name}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '1px' }}>
                      {preset.area}
                    </div>
                    <div
                      className="mono"
                      style={{ fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px' }}
                    >
                      {preset.lat.toFixed(4)}, {preset.lon.toFixed(4)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Dismissible Out-of-Bounds / Parse Error Toast */}
      {warning && (
        <div
          className="fade-in"
          role="alert"
          style={{
            position: 'absolute',
            top: '52px',
            left: 0,
            right: 0,
            zIndex: 1190,
            display: 'flex',
            alignItems: 'flex-start',
            gap: '9px',
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'var(--rose-soft)',
            border: '1px solid var(--rose-border)',
            boxShadow: 'var(--shadow-float)',
            color: '#9F1239',
            fontSize: '12px',
            lineHeight: 1.45,
          }}
        >
          <AlertTriangle size={15} style={{ color: 'var(--rose-accent)', flexShrink: 0, marginTop: '1px' }} />
          <span style={{ flex: 1 }}>{warning}</span>
          <button
            type="button"
            onClick={() => setWarning(null)}
            aria-label="Dismiss warning"
            style={{
              background: 'none',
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
        </div>
      )}
    </div>
  )
}
