import { normalizeLocation, RECIFE_BOUNDS, distanceKm, type SearchLocation } from "./recife.ts"

// Photon (komoot) is an OSM geocoder designed for search-as-you-type, unlike the
// public Nominatim instance. It fills gaps of the local index, e.g. named
// condominiums mapped as landuse=residential ("Reserva Polidoro").
const PHOTON_URL = "https://photon.komoot.io/api/"
const cache = new Map<string, SearchLocation[]>()

type PhotonFeature = {
  geometry?: { type?: string; coordinates?: unknown }
  properties?: Record<string, unknown>
}
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")

export function parsePhotonResults(data: unknown): SearchLocation[] {
  const features = (data as { features?: unknown })?.features
  if (!Array.isArray(features)) return []
  return features.flatMap((feature: PhotonFeature) => {
    const p = feature?.properties
    const c = feature?.geometry?.coordinates
    if (!p || feature.geometry?.type !== "Point" || !Array.isArray(c)) return []
    const [lng, lat] = c.map(Number)
    const city = text(p.city) || text(p.county)
    if (
      text(p.countrycode).toUpperCase() !== "BR" ||
      normalizeLocation(city) !== "recife" ||
      !Number.isFinite(lat) || !Number.isFinite(lng) ||
      lat < RECIFE_BOUNDS[0][0] || lat > RECIFE_BOUNDS[1][0] ||
      lng < RECIFE_BOUNDS[0][1] || lng > RECIFE_BOUNDS[1][1]
    ) return []
    const street = text(p.street)
    const number = text(p.housenumber)
    const streetLine = street ? `${street}${number ? `, ${number}` : ""}` : ""
    const type = text(p.type)
    const name = text(p.name) || streetLine
    if (!name) return []
    const precision: SearchLocation["precision"] = number && !text(p.name)
      ? "address"
      : type === "street" ? "street"
        : ["district", "locality", "city"].includes(type) ? "neighborhood" : "place"
    const district = text(p.district) || text(p.locality)
    return [{
      name,
      position: [lat, lng] as const,
      address: [name !== streetLine ? streetLine : "", district && district !== name ? district : "", "Recife, PE", text(p.postcode)]
        .filter(Boolean).join(" · "),
      precision,
    }]
  })
}

export async function remoteAutocompleteRecife(query: string, signal: AbortSignal) {
  const key = normalizeLocation(query)
  const cached = cache.get(key)
  if (cached) return cached
  const params = new URLSearchParams({
    q: query.trim(),
    limit: "8",
    lang: "default",
    lat: "-8.06",
    lon: "-34.91",
    bbox: `${RECIFE_BOUNDS[0][1]},${RECIFE_BOUNDS[0][0]},${RECIFE_BOUNDS[1][1]},${RECIFE_BOUNDS[1][0]}`,
  })
  const response = await fetch(`${PHOTON_URL}?${params}`, { signal })
  if (!response.ok) throw new Error("Photon unavailable")
  const results = parsePhotonResults(await response.json())
  if (cache.size >= 200) cache.delete(cache.keys().next().value!)
  cache.set(key, results)
  return results
}

// Remote matches first when they are more specific; drop near-identical duplicates.
export function mergeSuggestions(local: SearchLocation[], remote: SearchLocation[], limit = 8) {
  const merged: SearchLocation[] = []
  for (const item of [...local.slice(0, 5), ...remote, ...local.slice(5)]) {
    const duplicate = merged.some((other) =>
      normalizeLocation(other.name) === normalizeLocation(item.name) &&
      distanceKm(other.position, item.position) < 0.3)
    if (!duplicate) merged.push(item)
  }
  return merged.slice(0, limit)
}
