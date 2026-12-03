import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import {
  Circle,
  CircleMarker,
  GeoJSON as LeafletGeoJSON,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import type {
  AppMode,
  BasemapId,
  FlyTarget,
  HeatmapColorMode,
  HeatmapFeatureProperties,
  HeatmapGeoJSON,
  MarkerState,
  Quadrant,
  StationMarker,
} from '../types/api'
import { haversineDistanceKm } from '../utils/features'

const PUNE_CENTER: [number, number] = [18.5204, 73.8567]

const BASEMAPS: Record<BasemapId, { url: string; attribution: string }> = {
  // Stadia Alidade Smooth provides a clean Positron-style minimal light canvas
  // without CartoDB's "API KEY REQUIRED" watermark overlay on local dev.
  positron: {
    url: 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
  voyager: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
  },
}

const QUADRANT_META: Record<Quadrant, { color: string; label: string }> = {
  BOTH_VIABLE: { color: '#6366F1', label: 'Both Viable' },
  BEST_EV:     { color: '#0D9488', label: 'EV Optimal' },
  BEST_PETROL: { color: '#D97706', label: 'Petrol Optimal' },
  POOR_BOTH:   { color: '#94A3B8', label: 'Poor Both' },
}

function interpolateHexColor(score: number, stops: [number, [number, number, number]][]): string {
  const s = Math.max(0, Math.min(100, score))
  for (let i = 0; i < stops.length - 1; i++) {
    const [s0, c0] = stops[i]
    const [s1, c1] = stops[i + 1]
    if (s >= s0 && s <= s1) {
      const t = s1 === s0 ? 0 : (s - s0) / (s1 - s0)
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * t)
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * t)
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * t)
      return `rgb(${r}, ${g}, ${b})`
    }
  }
  const last = stops[stops.length - 1][1]
  return `rgb(${last[0]}, ${last[1]}, ${last[2]})`
}

const EV_RAMP: [number, [number, number, number]][] = [
  [0, [226, 232, 240]],
  [35, [153, 246, 228]],
  [65, [20, 184, 166]],
  [85, [13, 148, 136]],
  [100, [17, 94, 89]],
]

const PETROL_RAMP: [number, [number, number, number]][] = [
  [0, [226, 232, 240]],
  [35, [253, 230, 138]],
  [65, [245, 158, 11]],
  [85, [217, 119, 6]],
  [100, [146, 64, 14]],
]

function getHexColor(props: HeatmapFeatureProperties | undefined, colorMode: HeatmapColorMode): string {
  if (!props) return '#94A3B8'
  if (colorMode === 'ev') return interpolateHexColor(props.ev_score ?? 0, EV_RAMP)
  if (colorMode === 'petrol') return interpolateHexColor(props.petrol_score ?? 0, PETROL_RAMP)
  return (QUADRANT_META[props.quadrant] ?? QUADRANT_META.POOR_BOTH).color
}

function getPolygonCentroid(feature: GeoJSON.Feature): [number, number] | null {
  const geom = feature.geometry
  if (!geom || geom.type !== 'Polygon' || !geom.coordinates[0]?.length) return null
  const ring = geom.coordinates[0]
  const pts =
    ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring
  if (!pts.length) return null
  const lon = pts.reduce((acc, p) => acc + p[0], 0) / pts.length
  const lat = pts.reduce((acc, p) => acc + p[1], 0) / pts.length
  return [lat, lon]
}

function makePinIcon(color: string, pulseRgba: string, label: string) {
  return L.divIcon({
    className: '',
    html: `<div class="dsse-pin-wrapper">
      <div class="dsse-pin-pulse" style="background:${pulseRgba};"></div>
      <div style="
        position:relative;width:30px;height:30px;border-radius:50% 50% 50% 0;
        transform:rotate(-45deg);background:${color};
        border:2.5px solid #FFFFFF;
        box-shadow:0 4px 12px rgba(15,23,42,0.28);
        display:flex;align-items:center;justify-content:center;
      ">
        <span style="transform:rotate(45deg);font-size:11px;font-weight:700;color:#FFFFFF;font-family:Inter,sans-serif;">
          ${label || '&bull;'}
        </span>
      </div>
    </div>`,
    iconSize: [36, 44],
    iconAnchor: [18, 40],
  })
}

function makeDistanceBadgeIcon(distanceKm: number) {
  return L.divIcon({
    className: '',
    html: `<div style="
      transform: translate(-50%, -50%);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.96);
      border: 1px solid #CBD5E1;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.14);
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      font-weight: 700;
      color: #0F172A;
      white-space: nowrap;
      pointer-events: none;
    ">${distanceKm.toFixed(2)} km</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
}

function MapClickHandler({ onMapClick }: { onMapClick: (lat: number, lon: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

function FlyController({
  flyTarget,
  lastFlyAtRef,
}: {
  flyTarget: FlyTarget | null
  lastFlyAtRef: React.MutableRefObject<number>
}) {
  const map = useMap()
  useEffect(() => {
    if (!flyTarget) return
    lastFlyAtRef.current = Date.now()
    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false })
      map.flyTo([flyTarget.lat, flyTarget.lon], flyTarget.zoom ?? 15, {
        duration: 0.95,
        easeLinearity: 0.25,
      })
    }, 120)
    return () => window.clearTimeout(timer)
  }, [flyTarget, map, lastFlyAtRef])
  return null
}

function CompareBoundsSync({
  mode,
  markerA,
  markerB,
  lastFlyAtRef,
}: {
  mode: AppMode
  markerA: MarkerState | null
  markerB: MarkerState | null
  lastFlyAtRef: React.MutableRefObject<number>
}) {
  const map = useMap()
  useEffect(() => {
    if (mode !== 'compare' || !markerA || !markerB) return
    lastFlyAtRef.current = Date.now()
    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false })
      map.fitBounds(
        [
          [markerA.lat, markerA.lon],
          [markerB.lat, markerB.lon],
        ],
        { padding: [72, 72], maxZoom: 15, animate: true }
      )
    }, 140)
    return () => window.clearTimeout(timer)
  }, [mode, markerA, markerB, map, lastFlyAtRef])
  return null
}

function MapResizeSync({
  mode,
  splitOpen,
  markerA,
  markerB,
  lastFlyAtRef,
}: {
  mode: AppMode
  splitOpen: boolean
  markerA: MarkerState | null
  markerB: MarkerState | null
  lastFlyAtRef: React.MutableRefObject<number>
}) {
  const map = useMap()
  const stateRef = useRef({ mode, markerA, markerB })
  stateRef.current = { mode, markerA, markerB }
  const prevWidthRef = useRef<number>(0)

  const syncCenter = useCallback(() => {
    map.invalidateSize({ animate: true })
    const recentlyFlew = Date.now() - lastFlyAtRef.current < 1100
    if (recentlyFlew) return

    const { mode: curMode, markerA: a, markerB: b } = stateRef.current
    if (curMode === 'compare' && a && b) {
      map.fitBounds(
        [
          [a.lat, a.lon],
          [b.lat, b.lon],
        ],
        { padding: [72, 72], maxZoom: 15, animate: true }
      )
    } else {
      const pin = curMode === 'compare' ? b ?? a : a
      if (pin) {
        map.panTo([pin.lat, pin.lon], { animate: true, duration: 0.45 })
      }
    }
  }, [map, lastFlyAtRef])

  useEffect(() => {
    const container = map.getContainer()
    prevWidthRef.current = container.getBoundingClientRect().width
    let settleTimer: number | null = null

    const observer = new ResizeObserver(entries => {
      const nextWidth = entries[0]?.contentRect.width ?? container.getBoundingClientRect().width
      map.invalidateSize({ animate: false })

      if (Math.abs(nextWidth - prevWidthRef.current) > 4) {
        prevWidthRef.current = nextWidth
        if (settleTimer !== null) window.clearTimeout(settleTimer)
        settleTimer = window.setTimeout(syncCenter, 320)
      }
    })

    observer.observe(container)
    return () => {
      observer.disconnect()
      if (settleTimer !== null) window.clearTimeout(settleTimer)
    }
  }, [map, syncCenter])

  useEffect(() => {
    const timer = window.setTimeout(syncCenter, 340)
    return () => window.clearTimeout(timer)
  }, [splitOpen, mode, markerA, markerB, syncCenter])

  return null
}

interface Props {
  mode: AppMode
  splitOpen: boolean
  basemap: BasemapId
  onBasemapFallback?: () => void
  markerA: MarkerState | null
  markerB: MarkerState | null
  flyTarget: FlyTarget | null
  onMapClick: (lat: number, lon: number) => void
  heatmapData: HeatmapGeoJSON | null
  showHeatmap: boolean
  heatmapOpacity: number
  colorMode: HeatmapColorMode
  stations: StationMarker[]
  showEvStations: boolean
  showPetrolStations: boolean
}

export default function DSSEMap({
  mode,
  splitOpen,
  basemap,
  onBasemapFallback,
  markerA,
  markerB,
  flyTarget,
  onMapClick,
  heatmapData,
  showHeatmap,
  heatmapOpacity,
  colorMode,
  stations,
  showEvStations,
  showPetrolStations,
}: Props) {
  const geoJsonRef = useRef<L.GeoJSON | null>(null)
  const onMapClickRef = useRef(onMapClick)
  onMapClickRef.current = onMapClick
  const lastFlyAtRef = useRef(0)
  const tileErrCountRef = useRef(0)

  useEffect(() => {
    tileErrCountRef.current = 0
  }, [basemap])

  const handleTileError = useCallback(() => {
    if (basemap !== 'positron') return
    tileErrCountRef.current += 1
    if (tileErrCountRef.current >= 3) {
      tileErrCountRef.current = 0
      onBasemapFallback?.()
    }
  }, [basemap, onBasemapFallback])

  const styleFn = useCallback(
    (feature?: GeoJSON.Feature<GeoJSON.Geometry, HeatmapFeatureProperties>): L.PathOptions => {
      const props = feature?.properties
      const fill = getHexColor(props, colorMode)
      const isPoor = colorMode === 'quadrant' && props?.quadrant === 'POOR_BOTH'
      const fillOpacity = isPoor ? Math.min(heatmapOpacity * 0.28, 0.25) : heatmapOpacity
      return {
        fillColor: fill,
        fillOpacity,
        color: isPoor ? '#CBD5E1' : fill,
        weight: isPoor ? 0.5 : 1,
        opacity: isPoor ? 0.45 : Math.min(heatmapOpacity + 0.15, 0.9),
      }
    },
    [colorMode, heatmapOpacity]
  )

  useEffect(() => {
    if (geoJsonRef.current) {
      geoJsonRef.current.setStyle(styleFn as L.StyleFunction)
    }
  }, [styleFn])

  const onEachFeature = useCallback(
    (feature: GeoJSON.Feature<GeoJSON.Geometry, HeatmapFeatureProperties>, layer: L.Layer) => {
      const p = feature.properties
      const meta = QUADRANT_META[p?.quadrant ?? 'POOR_BOTH'] ?? QUADRANT_META.POOR_BOTH
      const petrolVal = typeof p?.petrol_score === 'number' ? p.petrol_score.toFixed(1) : '--'
      const evVal = typeof p?.ev_score === 'number' ? p.ev_score.toFixed(1) : '--'

      layer.bindTooltip(
        `<div style="font-family:Inter,sans-serif;min-width:155px">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">
            <span style="width:8px;height:8px;border-radius:2px;background:${meta.color};display:inline-block"></span>
            <strong style="font-size:11.5px;color:#0F172A">${meta.label}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;gap:12px;font-size:11.5px">
            <span style="color:#475569">EV Score</span>
            <span style="font-family:'JetBrains Mono',monospace;font-weight:600;color:#0D9488">${evVal}</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:12px;font-size:11.5px;margin-top:2px">
            <span style="color:#475569">Petrol Score</span>
            <span style="font-family:'JetBrains Mono',monospace;font-weight:600;color:#D97706">${petrolVal}</span>
          </div>
          <div style="font-size:10px;color:#64748B;margin-top:5px;border-top:1px solid #E2E8F0;padding-top:4px">
            Click hexagon to score centroid
          </div>
        </div>`,
        { className: 'dsse-tooltip', sticky: true, opacity: 1 }
      )

      layer.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e)
        const centroid = getPolygonCentroid(feature)
        if (centroid) {
          onMapClickRef.current(centroid[0], centroid[1])
        } else {
          onMapClickRef.current(e.latlng.lat, e.latlng.lng)
        }
      })
    },
    []
  )

  const evStations = useMemo(
    () => (showEvStations ? stations.filter(s => s.type === 'ev') : []),
    [stations, showEvStations]
  )
  const petrolStations = useMemo(
    () => (showPetrolStations ? stations.filter(s => s.type === 'petrol') : []),
    [stations, showPetrolStations]
  )

  // Explore pin = Teal; Compare Site A = Indigo (#6366F1), Site B = Teal (#0D9488)
  const pinAColor = mode === 'compare' ? '#6366F1' : '#0D9488'
  const pinAPulse = mode === 'compare' ? 'rgba(99,102,241,0.35)' : 'rgba(13,148,136,0.35)'
  const iconA = useMemo(
    () => makePinIcon(pinAColor, pinAPulse, mode === 'compare' ? 'A' : ''),
    [pinAColor, pinAPulse, mode]
  )
  const iconB = useMemo(
    () => makePinIcon('#0D9488', 'rgba(13,148,136,0.35)', 'B'),
    []
  )

  const compareDistanceBadge = useMemo(() => {
    if (mode !== 'compare' || !markerA || !markerB) return null
    const distKm = haversineDistanceKm(markerA.lat, markerA.lon, markerB.lat, markerB.lon)
    return {
      center: [(markerA.lat + markerB.lat) / 2, (markerA.lon + markerB.lon) / 2] as [number, number],
      icon: makeDistanceBadgeIcon(distKm),
    }
  }, [mode, markerA, markerB])

  const tile = BASEMAPS[basemap]

  return (
    <MapContainer
      center={PUNE_CENTER}
      zoom={12}
      zoomControl={false}
      preferCanvas={true}
      style={{ width: '100%', height: '100%' }}
    >
      <TileLayer
        key={basemap}
        url={tile.url}
        attribution={tile.attribution}
        maxZoom={19}
        eventHandlers={{ tileerror: handleTileError }}
      />
      <ZoomControl position="bottomright" />
      <MapClickHandler onMapClick={onMapClick} />
      <FlyController flyTarget={flyTarget} lastFlyAtRef={lastFlyAtRef} />
      <CompareBoundsSync mode={mode} markerA={markerA} markerB={markerB} lastFlyAtRef={lastFlyAtRef} />
      <MapResizeSync
        mode={mode}
        splitOpen={splitOpen}
        markerA={markerA}
        markerB={markerB}
        lastFlyAtRef={lastFlyAtRef}
      />

      {/* H3 Hexagonal Suitability Heatmap */}
      {showHeatmap && heatmapData && (
        <LeafletGeoJSON
          ref={geoJsonRef}
          key={`heatmap-${heatmapData.features.length}`}
          data={heatmapData}
          style={styleFn as L.StyleFunction}
          onEachFeature={onEachFeature}
        />
      )}

      {/* Existing EV Charging Stations */}
      {evStations.map((st, idx) => (
        <CircleMarker
          key={`ev-${idx}-${st.lat}-${st.lon}`}
          center={[st.lat, st.lon]}
          radius={5}
          pathOptions={{
            fillColor: '#0D9488',
            fillOpacity: 0.9,
            color: '#FFFFFF',
            weight: 1.5,
          }}
        >
          <Popup className="dsse-popup">
            <div style={{ minWidth: '175px', fontFamily: 'Inter, sans-serif' }}>
              <div
                style={{
                  display: 'inline-block',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  background: '#F0FDFA',
                  border: '1px solid #99F6E4',
                  color: '#0D9488',
                  fontSize: '9.5px',
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  marginBottom: '5px',
                }}
              >
                EV Charging Station
              </div>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#0F172A' }}>
                {st.name || 'Unnamed EV Station'}
              </div>
              <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>
                {st.rating !== null ? (
                  <span className="mono">
                    {st.rating.toFixed(1)} &#9733;
                    {st.user_ratings_total !== null ? ` (${st.user_ratings_total} reviews)` : ''}
                  </span>
                ) : (
                  <span>No public ratings</span>
                )}
              </div>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {/* Existing Petrol Stations */}
      {petrolStations.map((st, idx) => (
        <CircleMarker
          key={`petrol-${idx}-${st.lat}-${st.lon}`}
          center={[st.lat, st.lon]}
          radius={5}
          pathOptions={{
            fillColor: '#D97706',
            fillOpacity: 0.9,
            color: '#FFFFFF',
            weight: 1.5,
          }}
        >
          <Popup className="dsse-popup">
            <div style={{ minWidth: '175px', fontFamily: 'Inter, sans-serif' }}>
              <div
                style={{
                  display: 'inline-block',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  background: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  color: '#D97706',
                  fontSize: '9.5px',
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  marginBottom: '5px',
                }}
              >
                Petrol Pump
              </div>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#0F172A' }}>
                {st.name || 'Unnamed Petrol Station'}
              </div>
              <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>
                {st.rating !== null ? (
                  <span className="mono">
                    {st.rating.toFixed(1)} &#9733;
                    {st.user_ratings_total !== null ? ` (${st.user_ratings_total} reviews)` : ''}
                  </span>
                ) : (
                  <span>No public ratings</span>
                )}
              </div>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {/* Compare Connecting Line & Midpoint Distance Badge */}
      {mode === 'compare' && markerA && markerB && (
        <>
          <Polyline
            positions={[
              [markerA.lat, markerA.lon],
              [markerB.lat, markerB.lon],
            ]}
            interactive={false}
            pathOptions={{
              color: '#475569',
              weight: 2.25,
              dashArray: '6 6',
              opacity: 0.9,
            }}
          />
          {compareDistanceBadge && (
            <Marker
              position={compareDistanceBadge.center}
              icon={compareDistanceBadge.icon}
              interactive={false}
            />
          )}
        </>
      )}

      {/* Pin A + 500m POI & 1000m Competitor Context Rings */}
      {markerA && (
        <>
          <Circle
            center={[markerA.lat, markerA.lon]}
            radius={1000}
            interactive={false}
            pathOptions={{
              color: '#64748B',
              weight: 1.25,
              dashArray: '4 6',
              fillColor: '#64748B',
              fillOpacity: 0.03,
            }}
          />
          <Circle
            center={[markerA.lat, markerA.lon]}
            radius={500}
            interactive={false}
            pathOptions={{
              color: pinAColor,
              weight: 1.5,
              dashArray: '5 4',
              fillColor: pinAColor,
              fillOpacity: 0.06,
            }}
          />
          <Marker position={[markerA.lat, markerA.lon]} icon={iconA} />
        </>
      )}

      {/* Compare Pin B (Teal #0D9488) */}
      {mode === 'compare' && markerB && (
        <>
          <Circle
            center={[markerB.lat, markerB.lon]}
            radius={1000}
            interactive={false}
            pathOptions={{
              color: '#64748B',
              weight: 1.25,
              dashArray: '4 6',
              fillColor: '#64748B',
              fillOpacity: 0.03,
            }}
          />
          <Circle
            center={[markerB.lat, markerB.lon]}
            radius={500}
            interactive={false}
            pathOptions={{
              color: '#0D9488',
              weight: 1.5,
              dashArray: '5 4',
              fillColor: '#0D9488',
              fillOpacity: 0.06,
            }}
          />
          <Marker position={[markerB.lat, markerB.lon]} icon={iconB} />
        </>
      )}
    </MapContainer>
  )
}
