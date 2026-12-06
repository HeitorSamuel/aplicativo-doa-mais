export type Coordinates = readonly [number, number]
export type SearchLocation = {
  name: string
  position: Coordinates
  address?: string
  precision?: "address" | "street" | "neighborhood" | "place"
  geometryId?: number
  source?: "local-osm" | "catalog"
}

export const RECIFE_BOUNDS = [
  [-8.17, -35.08],
  [-7.9, -34.85],
] as const
export const INITIAL_MAP_CENTER: Coordinates = [-8.069, -34.899]
export const DEFAULT_ORIGIN: SearchLocation = {
  name: "Marco Zero",
  position: [-8.0631, -34.8711],
}

// OpenStreetMap / Nominatim, consulted 2026-11-03.
// Hemato's position is the geocoded street address, not a building entrance.
export const centers = [
  {
    name: "Hemope - Fundação de Hematologia e Hemoterapia de Pernambuco",
    image: "f33da.png",
    galleryId: "hemope",
    stars: "ce589.svg",
    address: "R. Joaquim Nabuco, 171 - Graças, Recife - PE, 52011-000",
    position: [-8.0530102, -34.8980234] as Coordinates,
  },
  {
    name: "GSH Banco de Sangue Hemato",
    image: "2f6f7.png",
    galleryId: "hemato",
    stars: "37b7c.svg",
    address: "R. Dom Bosco, 723 - Boa Vista, Recife - PE",
    position: [-8.0598611, -34.894212] as Coordinates,
  },
  {
    name: "Ihene-Instituto De Hematologia Do Nordeste",
    image: "aa379.png",
    galleryId: "ihene",
    stars: "37b7c.svg",
    address: "R. Tabira, 54 - Boa Vista, Recife - PE, 50050-200",
    position: [-8.0504885, -34.8929281] as Coordinates,
  },
]

export function normalizeLocation(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
    .replace(/\s+/g, " ")
}

export function distanceKm(from: Coordinates, to: Coordinates) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const deltaLat = radians(to[0] - from[0])
  const deltaLng = radians(to[1] - from[1])
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(radians(from[0])) *
      Math.cos(radians(to[0])) *
      Math.sin(deltaLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)))
}

export function nearestCenters(origin: Coordinates) {
  return centers
    .map((center, index) => {
      const distance = distanceKm(origin, center.position)
      return {
        ...center,
        index,
        distanceKm: distance,
        distance: `${distance.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} KM`,
      }
    })
    .sort((a, b) => a.distanceKm - b.distanceKm || a.index - b.index)
}

type GeocodingResult = {
  lat?: string
  lon?: string
  name?: string
  addresstype?: string
  address?: {
    city?: string
    town?: string
    municipality?: string
    country_code?: string
    road?: string
    pedestrian?: string
    house_number?: string
    suburb?: string
    neighbourhood?: string
    postcode?: string
  }
}

export function parseRecifeNeighborhoods(results: unknown): SearchLocation[] {
  if (!Array.isArray(results)) return []
  return results.flatMap((value: GeocodingResult | null) => {
    if (!value || typeof value !== "object") return []
    const lat = Number(value.lat)
    const lng = Number(value.lon)
    const city =
      value.address?.city ?? value.address?.town ?? value.address?.municipality
    if (
      typeof city !== "string" ||
      normalizeLocation(city) !== "recife" ||
      value.address?.country_code !== "br" ||
      ![
        "suburb",
        "quarter",
        "neighbourhood",
        "city_district",
        "borough",
      ].includes(value.addresstype ?? "") ||
      typeof value.name !== "string" ||
      !value.name.trim() ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < RECIFE_BOUNDS[0][0] ||
      lat > RECIFE_BOUNDS[1][0] ||
      lng < RECIFE_BOUNDS[0][1] ||
      lng > RECIFE_BOUNDS[1][1]
    )
      return []
    return [{ name: value.name, position: [lat, lng] as Coordinates }]
  })
}

export function parseRecifeOrigins(results: unknown): SearchLocation[] {
  if (!Array.isArray(results)) return []
  return results.flatMap((value: GeocodingResult | null) => {
    if (!value || typeof value !== "object") return []
    const lat = Number(value.lat)
    const lng = Number(value.lon)
    const address = value.address
    const city = address?.city ?? address?.town ?? address?.municipality
    if (
      typeof city !== "string" ||
      normalizeLocation(city) !== "recife" ||
      address?.country_code !== "br" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < RECIFE_BOUNDS[0][0] ||
      lat > RECIFE_BOUNDS[1][0] ||
      lng < RECIFE_BOUNDS[0][1] ||
      lng > RECIFE_BOUNDS[1][1]
    )
      return []
    const road =
      typeof address.road === "string"
        ? address.road
        : typeof address.pedestrian === "string"
          ? address.pedestrian
          : ""
    const number =
      typeof address.house_number === "string" ? address.house_number : ""
    const suburb =
      typeof address.suburb === "string"
        ? address.suburb
        : typeof address.neighbourhood === "string"
          ? address.neighbourhood
          : ""
    const streetTitle = road ? `${road}${number ? `, ${number}` : ""}` : ""
    const name = typeof value.name === "string" ? value.name.trim() : ""
    const neighborhood = [
      "suburb",
      "quarter",
      "neighbourhood",
      "city_district",
      "borough",
    ].includes(value.addresstype ?? "")
    const namedPlace =
      !!name &&
      !neighborhood &&
      ![
        "building",
        "house",
        "house_number",
        "road",
        "street",
        "pedestrian",
        "residential",
        "primary",
        "secondary",
        "tertiary",
        "unclassified",
        "service",
      ].includes(value.addresstype ?? "") &&
      normalizeLocation(name) !== normalizeLocation(road)
    const title = namedPlace ? name : streetTitle || name || suburb
    if (!title) return []
    const precision: SearchLocation["precision"] = namedPlace
      ? "place"
      : road
        ? number
          ? "address"
          : "street"
        : neighborhood
          ? "neighborhood"
          : "place"
    return [
      {
        name: title,
        position: [lat, lng] as Coordinates,
        address: [
          namedPlace ? streetTitle : "",
          suburb && suburb !== title ? suburb : "",
          "Recife, PE",
          typeof address.postcode === "string" ? address.postcode : "",
        ]
          .filter(Boolean)
          .join(" · "),
        precision,
      },
    ]
  })
}

// Only explicit submissions reach Nominatim: no remote autocomplete.
// Cache successful results for this session and respect the public 1 req/sec limit.
const searchCache = new Map<string, SearchLocation>()
const originCache = new Map<string, SearchLocation[]>()
let lastRequest = 0
let requestQueue = Promise.resolve()

export function recifeSearchQuery(query: string) {
  const cleaned = query.trim().replace(/\s+/g, " ")
    .replace(/^bairro\s+(?:(?:de|do|da)\s+)?/i, "")
    .replace(/^r\.?\s+/i, "Rua ")
    .replace(/^av\.?\s+/i, "Avenida ")
  return /\brecife\b/i.test(cleaned)
    ? cleaned
    : `${cleaned}, Recife, Pernambuco, Brasil`
}

function waitForSearchSlot(signal: AbortSignal) {
  const turn = requestQueue.then(async () => {
    signal.throwIfAborted()
    const wait = 1100 - (Date.now() - lastRequest)
    if (wait > 0) {
      await new Promise<void>((resolve, reject) => {
        const aborted = () => {
          clearTimeout(timer)
          reject(new DOMException("Search cancelled", "AbortError"))
        }
        const timer = setTimeout(() => {
          signal.removeEventListener("abort", aborted)
          resolve()
        }, wait)
        signal.addEventListener("abort", aborted, { once: true })
      })
    }
    signal.throwIfAborted()
    lastRequest = Date.now()
  })
  requestQueue = turn.catch(() => {})
  return turn
}

export async function findRecifeOrigins(
  query: string,
  signal: AbortSignal,
): Promise<SearchLocation[]> {
  const key = normalizeLocation(query)
  signal.throwIfAborted()
  const cached = originCache.get(key)
  if (cached) return cached
  const params = new URLSearchParams({
    q: recifeSearchQuery(query),
    format: "jsonv2",
    addressdetails: "1",
    countrycodes: "br",
    bounded: "1",
    dedupe: "1",
    limit: "5",
    "accept-language": "pt-BR",
    viewbox: `${RECIFE_BOUNDS[0][1]},${RECIFE_BOUNDS[1][0]},${RECIFE_BOUNDS[1][1]},${RECIFE_BOUNDS[0][0]}`,
  })
  try {
    await waitForSearchSlot(signal)
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${params}`,
      { signal },
    )
    if (!response.ok) throw new Error("Geocoding unavailable")
    const locations = parseRecifeOrigins(await response.json())
    if (locations.length) originCache.set(key, locations)
    return locations
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error(
      "Não foi possível buscar o endereço agora. Verifique a conexão e tente novamente.",
    )
  }
}

export async function findRecifeNeighborhood(
  query: string,
  signal: AbortSignal,
): Promise<SearchLocation | null> {
  const key = normalizeLocation(query).replace(/^bairro (?:de |do |da )?/, "")
  signal.throwIfAborted()
  const cached = searchCache.get(key)
  if (cached) return cached
  const params = new URLSearchParams({
    q: recifeSearchQuery(key),
    format: "jsonv2",
    addressdetails: "1",
    countrycodes: "br",
    bounded: "1",
    viewbox: `${RECIFE_BOUNDS[0][1]},${RECIFE_BOUNDS[1][0]},${RECIFE_BOUNDS[1][1]},${RECIFE_BOUNDS[0][0]}`,
    limit: "5",
    "accept-language": "pt-BR",
  })
  try {
    await waitForSearchSlot(signal)
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${params}`,
      { signal },
    )
    if (!response.ok) throw new Error("Geocoding service unavailable")
    const location = parseRecifeNeighborhoods(await response.json())[0] ?? null
    if (location) searchCache.set(key, location)
    return location
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error(
      "Não foi possível pesquisar agora. Verifique sua conexão e tente novamente.",
    )
  }
}
