import React, { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { MarkerState, AppMode, Quadrant } from '../types/api'

// Stadia Alidade Smooth Dark — free, no watermark, no API key for small/dev usage
const TILE_URL = 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png'
const TILE_ATTR = '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

const QUADRANT_COLORS: Record<Quadrant, string> = {
  BEST_EV:     '#00d4ff',
  BEST_PETROL: '#ff7b2b',
  BOTH_VIABLE: '#22d3a5',
  POOR_BOTH:   '#1a2232',
}
const QUADRANT_OPACITY: Record<Quadrant, number> = {
  BEST_EV: 0.75, BEST_PETROL: 0.75, BOTH_VIABLE: 0.75, POOR_BOTH: 0.18
}

function makeMarkerIcon(color: string, label: string) {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:36px;height:36px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
      background:${color};border:3px solid #fff;box-shadow:0 2px 12px rgba(0,0,0,0.5);
      display:flex;align-items:center;justify-content:center;
    "><span style="transform:rotate(45deg);font-size:11px;font-weight:700;color:#fff;font-family:Inter,sans-serif">${label}</span></div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
  })
}

interface Props {
  mode: AppMode
  city: string
  markerA: MarkerState | null
  markerB: MarkerState | null
  onMapClick: (lat: number, lon: number) => void
  heatmapData: GeoJSON.FeatureCollection | null
  showHeatmap: boolean
}

export default function DSSEMap({ mode, city, markerA, markerB, onMapClick, heatmapData, showHeatmap }: Props) {
  const mapRef = useRef<L.Map | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const heatLayerRef = useRef<L.GeoJSON | null>(null)
  const markerARef = useRef<L.Marker | null>(null)
  const markerBRef = useRef<L.Marker | null>(null)

  // Init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = L.map(containerRef.current, {
      center: [18.52, 73.86],
      zoom: 12,
      zoomControl: false,
      attributionControl: true,
    })
    L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    map.on('click', (e: L.LeafletMouseEvent) => onMapClick(e.latlng.lat, e.latlng.lng))
    mapRef.current = map
    return () => { map.remove(); mapRef.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Update click handler when callback changes
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const handler = (e: L.LeafletMouseEvent) => onMapClick(e.latlng.lat, e.latlng.lng)
    map.off('click')
    map.on('click', handler)
  }, [onMapClick])

  // Fly to city on change
  useEffect(() => {
    if (!mapRef.current) return
    const centers: Record<string, [number, number]> = {
      pune: [18.52, 73.86], bengaluru: [12.97, 77.59],
      mumbai: [19.08, 72.88], delhi: [28.64, 77.21],
    }
    const center = centers[city]
    if (center) mapRef.current.flyTo(center, 12, { duration: 1.2 })
  }, [city])

  // Heatmap layer
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (heatLayerRef.current) { map.removeLayer(heatLayerRef.current); heatLayerRef.current = null }
    if (!heatmapData || !showHeatmap) return

    const layer = L.geoJSON(heatmapData, {
      style: (feature) => {
        const q: Quadrant = feature?.properties?.quadrant || 'POOR_BOTH'
        return {
          fillColor: QUADRANT_COLORS[q],
          fillOpacity: QUADRANT_OPACITY[q],
          color: QUADRANT_COLORS[q],
          weight: q === 'POOR_BOTH' ? 0 : 0.6,
          opacity: 0.5,
        }
      },
      onEachFeature: (feature, lyr) => {
        const p = feature.properties
        const q: Quadrant = p?.quadrant || 'POOR_BOTH'
        const labels: Record<Quadrant, string> = {
          BEST_EV: 'Best for EV',
          BEST_PETROL: 'Best for Petrol',
          BOTH_VIABLE: 'Viable for Both',
          POOR_BOTH: 'Poor for Both',
        }
        lyr.bindTooltip(
          `<div style="font-family:Inter,sans-serif;font-size:12px;color:#f0f4f8;padding:4px 2px">
            <strong>${labels[q]}</strong><br/>
            Petrol: <span style="color:#ff7b2b">${typeof p?.score_petrol === 'number' ? p.score_petrol.toFixed(1) : '--'}</span>
            &nbsp; EV: <span style="color:#00d4ff">${typeof p?.score_ev === 'number' ? p.score_ev.toFixed(1) : '--'}</span>
          </div>`,
          { className: 'dsse-tooltip', sticky: true, opacity: 1 }
        )
      },
    })
    layer.addTo(map)
    heatLayerRef.current = layer
  }, [heatmapData, showHeatmap])

  // Marker A
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (markerARef.current) { map.removeLayer(markerARef.current); markerARef.current = null }
    if (!markerA) return
    markerARef.current = L.marker([markerA.lat, markerA.lon], {
      icon: makeMarkerIcon('#00d4ff', mode === 'compare' ? 'A' : '')
    }).addTo(map)
  }, [markerA, mode])

  // Marker B
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (markerBRef.current) { map.removeLayer(markerBRef.current); markerBRef.current = null }
    if (!markerB) return
    markerBRef.current = L.marker([markerB.lat, markerB.lon], {
      icon: makeMarkerIcon('#ff7b2b', 'B')
    }).addTo(map)
  }, [markerB])

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
}
