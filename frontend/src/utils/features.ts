// Shared feature metadata and spatial value formatting across DSSE analytics views

export interface FeatureMeta {
  key: string
  label: string
  shortLabel: string
  kind: 'distance' | 'count'
  group: 'roads' | 'dwell' | 'grid'
}

export const FEATURE_META: Record<string, FeatureMeta> = {
  dist_primary_highway_m: {
    key: 'dist_primary_highway_m',
    label: 'Primary Highway',
    shortLabel: 'Primary Hwy',
    kind: 'distance',
    group: 'roads',
  },
  dist_secondary_road_m: {
    key: 'dist_secondary_road_m',
    label: 'Secondary Road',
    shortLabel: 'Secondary Rd',
    kind: 'distance',
    group: 'roads',
  },
  metro_station_dist_m: {
    key: 'metro_station_dist_m',
    label: 'Metro Station Dist',
    shortLabel: 'Metro Dist',
    kind: 'distance',
    group: 'roads',
  },
  bus_stop_count_500m: {
    key: 'bus_stop_count_500m',
    label: 'Bus Stops (500m)',
    shortLabel: 'Bus Stops',
    kind: 'count',
    group: 'roads',
  },
  cafe_count_500m: {
    key: 'cafe_count_500m',
    label: 'Cafes (500m)',
    shortLabel: 'Cafes',
    kind: 'count',
    group: 'dwell',
  },
  restaurant_count_500m: {
    key: 'restaurant_count_500m',
    label: 'Restaurants (500m)',
    shortLabel: 'Restaurants',
    kind: 'count',
    group: 'dwell',
  },
  retail_count_500m: {
    key: 'retail_count_500m',
    label: 'Retail Shops (500m)',
    shortLabel: 'Retail',
    kind: 'count',
    group: 'dwell',
  },
  supermarket_count_500m: {
    key: 'supermarket_count_500m',
    label: 'Supermarkets (500m)',
    shortLabel: 'Supermarkets',
    kind: 'count',
    group: 'dwell',
  },
  office_count_500m: {
    key: 'office_count_500m',
    label: 'Offices (500m)',
    shortLabel: 'Offices',
    kind: 'count',
    group: 'dwell',
  },
  parking_count_500m: {
    key: 'parking_count_500m',
    label: 'Parking (500m)',
    shortLabel: 'Parking',
    kind: 'count',
    group: 'dwell',
  },
  residential_count_500m: {
    key: 'residential_count_500m',
    label: 'Residential (500m)',
    shortLabel: 'Residential',
    kind: 'count',
    group: 'dwell',
  },
  power_grid_dist_m: {
    key: 'power_grid_dist_m',
    label: 'Power Grid Dist',
    shortLabel: 'Power Grid',
    kind: 'distance',
    group: 'grid',
  },
  competitor_petrol_1km: {
    key: 'competitor_petrol_1km',
    label: 'Petrol Competitors (1km)',
    shortLabel: 'Petrol Comp.',
    kind: 'count',
    group: 'grid',
  },
  competitor_ev_1km: {
    key: 'competitor_ev_1km',
    label: 'EV Competitors (1km)',
    shortLabel: 'EV Comp.',
    kind: 'count',
    group: 'grid',
  },
}

export function getFeatureLabel(key: string, short = false): string {
  const meta = FEATURE_META[key]
  if (!meta) return key
  return short ? meta.shortLabel : meta.label
}

export function isDistanceFeature(key: string): boolean {
  return FEATURE_META[key]?.kind === 'distance' || key.includes('dist_') || key.includes('_dist_')
}

export function formatSpatialValue(key: string, value: number | undefined, includeNearbyUnit = false): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '--'
  if (isDistanceFeature(key)) {
    if (value >= 1000) return `${(value / 1000).toFixed(2)} km`
    return `${Math.round(value)} m`
  }
  const rounded = Math.round(value)
  return includeNearbyUnit ? `${rounded} nearby` : `${rounded}`
}

export const FEATURE_GROUPS: {
  id: 'roads' | 'dwell' | 'grid'
  title: string
  keys: string[]
}[] = [
  {
    id: 'roads',
    title: 'Roads & Transit',
    keys: [
      'dist_primary_highway_m',
      'dist_secondary_road_m',
      'metro_station_dist_m',
      'bus_stop_count_500m',
    ],
  },
  {
    id: 'dwell',
    title: 'Dwell & Commercial (500m)',
    keys: [
      'cafe_count_500m',
      'restaurant_count_500m',
      'retail_count_500m',
      'supermarket_count_500m',
      'office_count_500m',
      'parking_count_500m',
      'residential_count_500m',
    ],
  },
  {
    id: 'grid',
    title: 'Grid & Competition',
    keys: [
      'power_grid_dist_m',
      'competitor_petrol_1km',
      'competitor_ev_1km',
    ],
  },
]

/** Great-circle Haversine distance in kilometers between two WGS84 points. */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371.0
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
