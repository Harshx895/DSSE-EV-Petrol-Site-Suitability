// API types matching the FastAPI backend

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
  quadrant_label?: string
}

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

export type Quadrant = 'BEST_PETROL' | 'BEST_EV' | 'BOTH_VIABLE' | 'POOR_BOTH'

export interface DivergenceResult {
  city: string
  sfds: number
  archetype: string
  interpretation: string
  weights_petrol: number[]
  weights_ev: number[]
  feature_names: string[]
  sensitivity_low: number
  sensitivity_high: number
}

export interface CompareResult {
  location_a: ScoreResult
  location_b: ScoreResult
  winner_petrol: 'A' | 'B'
  winner_ev: 'A' | 'B'
}

export interface CityInfo {
  id: string
  name: string
  state: string
  bbox: { south: number; west: number; north: number; east: number }
  ready: boolean
  heatmap: boolean
}

export type AppMode = 'score' | 'compare' | 'research'

export interface MarkerState {
  lat: number
  lon: number
  label?: string
}
