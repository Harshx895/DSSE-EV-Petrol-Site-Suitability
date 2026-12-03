import axios from 'axios'
import type {
  CityInfo,
  CompareResult,
  DivergenceResult,
  HeatmapGeoJSON,
  ParseLocationResponse,
  ScoreResult,
  StationsResponse,
  TopSiteCategory,
  TopSitesResponse,
} from '../types/api'

const api = axios.create({ baseURL: '/api', timeout: 15000 })

export function extractApiError(err: unknown, fallback = 'Request failed'): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail
    if (typeof detail === 'string' && detail.trim()) return detail
    if (err.code === 'ECONNABORTED') return 'Request timed out — check your connection.'
    if (!err.response) return 'Backend API unavailable — verify FastAPI server is running.'
  }
  return fallback
}

export async function fetchScore(lat: number, lon: number, city: string): Promise<ScoreResult> {
  const { data } = await api.get<ScoreResult>('/score', { params: { lat, lon, city } })
  return data
}

export async function fetchDivergence(city: string): Promise<DivergenceResult> {
  const { data } = await api.get<DivergenceResult>(`/divergence/${city}`)
  return data
}

export async function fetchCompare(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  city: string
): Promise<CompareResult> {
  const { data } = await api.get<CompareResult>('/compare', {
    params: { lat1, lon1, lat2, lon2, city },
  })
  return data
}

export async function fetchCities(): Promise<CityInfo[]> {
  const { data } = await api.get<{ cities: CityInfo[] }>('/cities')
  return data.cities
}

export async function fetchHeatmap(city: string): Promise<HeatmapGeoJSON> {
  const { data } = await api.get<HeatmapGeoJSON>(`/heatmap/${city}`)
  return data
}

export async function fetchStations(city: string): Promise<StationsResponse> {
  const { data } = await api.get<StationsResponse>(`/stations/${city}`)
  return data
}

export async function parseLocationQuery(q: string): Promise<ParseLocationResponse> {
  const { data } = await api.get<ParseLocationResponse>('/parse-location', {
    params: { q },
  })
  return data
}

export async function fetchTopSites(
  city: string,
  category: TopSiteCategory = 'ev',
  limit = 10
): Promise<TopSitesResponse> {
  const { data } = await api.get<TopSitesResponse>(`/top-sites/${city}`, {
    params: { category, limit },
  })
  return data
}
