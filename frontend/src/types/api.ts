// Exact TypeScript contracts matching DSSE FastAPI backend schemas

export type Quadrant = 'BEST_PETROL' | 'BEST_EV' | 'BOTH_VIABLE' | 'POOR_BOTH'

export interface InfraScore {
  viability: number
  throughput: number
  composite: number
  interval: [number, number]
}

export interface ShapValue {
  feature: string
  shap_value: number
}

export interface ScoreResult {
  lat: number
  lon: number
  city: string
  features: Record<string, number>
  petrol: InfraScore
  ev: InfraScore
  quadrant: Quadrant
  shap: {
    petrol: ShapValue[]
    ev: ShapValue[]
  }
  warnings: string[]
  constraints_passed?: boolean
  quadrant_label?: string
}

export interface CompareResult {
  location_a: ScoreResult
  location_b: ScoreResult
  winner_petrol: 'A' | 'B'
  winner_ev: 'A' | 'B'
}

export interface DivergenceResult {
  city?: string
  sfds: number
  ci_low?: number
  ci_high?: number
  report_str?: string
  archetype: string
  interpretation: string
  weights_petrol: number[]
  weights_ev: number[]
  feature_names: string[]
  sensitivity_low: number
  sensitivity_high: number
}

export interface CityInfo {
  id: string
  name: string
  state: string
  bbox: { south: number; west: number; north: number; east: number }
  ready: boolean
  heatmap: boolean
}

export interface HeatmapFeatureProperties {
  hex_id: string
  petrol_score: number
  ev_score: number
  quadrant: Quadrant
  warnings: string[]
}

export type HeatmapGeoJSON = GeoJSON.FeatureCollection<
  GeoJSON.Polygon,
  HeatmapFeatureProperties
>

export interface StationMarker {
  lat: number
  lon: number
  type: 'ev' | 'petrol'
  name: string | null
  rating: number | null
  user_ratings_total: number | null
}

export interface StationsResponse {
  city: string
  count: number
  stations: StationMarker[]
}

export interface ParseLocationResponse {
  lat: number
  lon: number
  source: 'coordinates' | 'google_maps_url' | 'google_maps_short_url'
  in_pune_bounds: boolean
  warning: string | null
}

export type TopSiteCategory = 'ev' | 'petrol' | 'both'

export interface TopSite {
  lat: number
  lon: number
  ev_score: number
  petrol_score: number
  quadrant: Quadrant
}

export interface TopSitesResponse {
  city: string
  category: TopSiteCategory
  count: number
  sites: TopSite[]
}

export type AppMode = 'score' | 'compare' | 'research'
export type BasemapId = 'positron' | 'voyager' | 'satellite'
export type HeatmapColorMode = 'quadrant' | 'ev' | 'petrol'

export interface MarkerState {
  lat: number
  lon: number
  label?: string
}

export interface FlyTarget {
  lat: number
  lon: number
  zoom?: number
  key: number
}
