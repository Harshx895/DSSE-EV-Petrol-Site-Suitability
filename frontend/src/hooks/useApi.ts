import axios from 'axios'
import type { ScoreResult, DivergenceResult, CompareResult, CityInfo } from '../types/api'

const api = axios.create({ baseURL: '/api', timeout: 15000 })

export async function fetchScore(lat: number, lon: number, city: string): Promise<ScoreResult> {
  const { data } = await api.get('/score', { params: { lat, lon, city } })
  return data
}

export async function fetchDivergence(city: string): Promise<DivergenceResult> {
  const { data } = await api.get(`/divergence/${city}`)
  return data
}

export async function fetchCompare(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
  city: string
): Promise<CompareResult> {
  const { data } = await api.get('/compare', { params: { lat1, lon1, lat2, lon2, city } })
  return data
}

export async function fetchCities(): Promise<CityInfo[]> {
  const { data } = await api.get('/cities')
  return data.cities
}

export async function fetchHeatmap(city: string): Promise<GeoJSON.FeatureCollection> {
  // Try dedicated heatmap endpoint first, fall back to static file
  try {
    const { data } = await api.get(`/heatmap/${city}`)
    return data
  } catch {
    // Serve from public/ as fallback
    const res = await fetch(`/heatmap_${city}.geojson`)
    return res.json()
  }
}
