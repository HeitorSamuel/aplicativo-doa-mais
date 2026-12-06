import { distanceKm, RECIFE_BOUNDS, type Coordinates } from "./recife.ts"

export type RouteStep = {
  instruction: string
  distanceMeters: number
}
export type DrivingRoute = {
  coordinates: Coordinates[]
  distanceMeters: number
  durationSeconds: number
  steps: RouteStep[]
}
export type TravelMode = "car" | "transit" | "walking" | "cycling" | "motorcycle"
export type InAppTravelMode = "car" | "walking" | "cycling" | "motorcycle"
export const travelModes: {
  id: TravelMode
  label: string
  shortLabel: string
}[] = [
  { id: "car", label: "Carro", shortLabel: "Carro" },
  { id: "transit", label: "Transporte público", shortLabel: "Transp. público" },
  { id: "walking", label: "A pé", shortLabel: "A pé" },
  { id: "cycling", label: "Bicicleta", shortLabel: "Bicicleta" },
  { id: "motorcycle", label: "Moto", shortLabel: "Moto" },
]
export function isInAppMode(mode: TravelMode): mode is InAppTravelMode {
  return mode === "car" || mode === "walking" || mode === "cycling" || mode === "motorcycle"
}
export const routingProfiles: Record<InAppTravelMode, {
  url: string
  profile: string
}> = {
  car: { url: "https://router.project-osrm.org", profile: "driving" },
  walking: {
    url: "https://routing.openstreetmap.de/routed-foot",
    profile: "foot",
  },
  cycling: {
    url: "https://routing.openstreetmap.de/routed-bike",
    profile: "bike",
  },
  motorcycle: {
    url: "https://valhalla1.openstreetmap.de",
    profile: "motorcycle",
  },
}

const unavailable =
  "Não foi possível calcular o trajeto agora. Tente novamente ou abra a rota no Google Maps."
const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
const validNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value)

export function isInRoutingArea(position: Coordinates) {
  return (
    position.every(Number.isFinite) &&
    position[0] >= RECIFE_BOUNDS[0][0] &&
    position[0] <= RECIFE_BOUNDS[1][0] &&
    position[1] >= RECIFE_BOUNDS[0][1] &&
    position[1] <= RECIFE_BOUNDS[1][1]
  )
}

export function formatRouteDistance(meters: number) {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`
}

export function formatRouteDuration(seconds: number) {
  if (seconds < 60) return "Menos de 1 min"
  const minutes = Math.ceil(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const remainder = minutes % 60
  return `${Math.floor(minutes / 60)} h${remainder ? ` ${remainder} min` : ""}`
}

export function googleMapsRouteUrl(
  destination: Coordinates,
  origin?: Coordinates | null,
  mode: TravelMode = "car",
) {
  const params = new URLSearchParams({
    api: "1",
    destination: destination.join(","),
    travelmode: {
      car: "driving",
      transit: "transit",
      walking: "walking",
      cycling: "bicycling",
      motorcycle: "two-wheeler",
    }[mode],
  })
  if (origin) params.set("origin", origin.join(","))
  return `https://www.google.com/maps/dir/?${params}`
}

export function routeInstruction(step: unknown) {
  const data = record(step)
  const maneuver = record(data?.maneuver)
  const type = maneuver?.type
  const modifier = maneuver?.modifier
  const name = typeof data?.name === "string" ? data.name.trim() : ""
  const road = name ? ` em ${name}` : ""
  const direction =
    ({
      right: "à direita",
      left: "à esquerda",
      "slight right": "levemente à direita",
      "slight left": "levemente à esquerda",
      "sharp right": "acentuadamente à direita",
      "sharp left": "acentuadamente à esquerda",
      straight: "em frente",
    } as Record<string, string>)[
      typeof modifier === "string" ? modifier : ""
    ] ?? "em frente"
  if (type === "arrive") return "Você chegou ao destino."
  if (type === "depart")
    return name ? `Inicie o trajeto em ${name}.` : "Inicie o trajeto."
  if (modifier === "uturn") return `Faça o retorno${road}.`
  if (type === "roundabout" || type === "rotary") {
    const exit = maneuver?.exit
    return validNumber(exit) && exit > 0
      ? `Na rotatória, pegue a ${exit}ª saída${road}.`
      : `Entre na rotatória${road}.`
  }
  if (type === "exit roundabout" || type === "exit rotary")
    return `Saia da rotatória${road}.`
  if (type === "fork") return `Mantenha-se ${direction}${road}.`
  if (type === "merge") return `Incorpore-se à via ${direction}${road}.`
  if (type === "on ramp") return `Pegue o acesso ${direction}${road}.`
  if (type === "off ramp") return `Pegue a saída ${direction}${road}.`
  if (type === "end of road") return `No fim da via, siga ${direction}${road}.`
  if (type === "turn" || type === "roundabout turn")
    return modifier === "straight"
      ? `Siga em frente${road}.`
      : `Vire ${direction}${road}.`
  return name ? `Continue em ${name}.` : "Continue em frente."
}

export function parseDrivingRoute(response: unknown): DrivingRoute {
  const data = record(response)
  if (data?.code === "NoRoute" || data?.code === "NoSegment")
    throw new Error(
      "Não encontramos uma rota para este meio de locomoção entre esses pontos. Escolha outra origem ou use o Google Maps.",
    )
  if (data?.code !== "Ok" || !Array.isArray(data.routes))
    throw new Error(unavailable)
  const route = record(data.routes[0])
  const geometry = record(route?.geometry)
  if (
    !route ||
    !validNumber(route.distance) ||
    route.distance < 0 ||
    !validNumber(route.duration) ||
    route.duration < 0 ||
    geometry?.type !== "LineString" ||
    !Array.isArray(geometry.coordinates) ||
    geometry.coordinates.length < 2 ||
    geometry.coordinates.length > 50000
  )
    throw new Error(unavailable)
  const coordinates = geometry.coordinates.map(
    (point: unknown): Coordinates => {
      if (
        !Array.isArray(point) ||
        !validNumber(point[0]) ||
        !validNumber(point[1]) ||
        Math.abs(point[0]) > 180 ||
        Math.abs(point[1]) > 90
      )
        throw new Error(unavailable)
      return [point[1], point[0]]
    },
  )
  const steps = Array.isArray(route.legs)
    ? route.legs.flatMap((leg: unknown) => {
        const data = record(leg)
        return Array.isArray(data?.steps)
          ? data.steps.flatMap((step: unknown) => {
              const item = record(step)
              if (
                !item ||
                !record(item.maneuver) ||
                !validNumber(item.distance) ||
                item.distance < 0
              )
                return []
              return [
                {
                  instruction: routeInstruction(item),
                  distanceMeters: item.distance,
                },
              ]
            })
          : []
      })
    : []
  return {
    coordinates,
    distanceMeters: route.distance,
    durationSeconds: route.duration,
    steps,
  }
}

const cache = new Map<string, DrivingRoute>()
let lastRequest = 0
export async function calculateDrivingRoute(
  origin: Coordinates,
  destination: Coordinates,
  signal: AbortSignal,
) {
  return calculateTransportRoute(origin, destination, "car", signal)
}

async function waitForRouteSlot(signal: AbortSignal) {
  while (Date.now() - lastRequest < 1100) {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer)
        signal.removeEventListener("abort", onAbort)
      }
      const onAbort = () => {
        cleanup()
        reject(new DOMException("Request cancelled", "AbortError"))
      }
      const timer = setTimeout(
        () => {
          cleanup()
          resolve()
        },
        1100 - (Date.now() - lastRequest),
      )
      signal.addEventListener("abort", onAbort, { once: true })
      if (signal.aborted) onAbort()
    })
  }
  if (signal.aborted) throw new DOMException("Request cancelled", "AbortError")
  lastRequest = Date.now()
}

export async function calculateTransportRoute(
  origin: Coordinates,
  destination: Coordinates,
  mode: InAppTravelMode,
  signal: AbortSignal,
) {
  if (!isInAppMode(mode)) {
    throw new Error("O transporte público é consultado no Google Maps. Não há provedor de itinerários locais conectado ao Doa+.")
  }
  if (!isInRoutingArea(origin) || !isInRoutingArea(destination))
    throw new Error(
      "Escolha uma origem na área de Recife disponível neste protótipo.",
    )
  const positions = [origin, destination]
    .map((point) => `${point[1].toFixed(6)},${point[0].toFixed(6)}`)
    .join(";")
  const key = `${mode}:${positions}`
  const cached = cache.get(key)
  if (cached) return cached
  await waitForRouteSlot(signal)
  const profile = routingProfiles[mode]
  const params = new URLSearchParams({
    overview: "full",
    geometries: "geojson",
    steps: "true",
    alternatives: "false",
    radiuses: "500;500",
  })
  let response: Response
  try {
    // Public demo service: explicit, low-volume requests only; never background tracking.
    const url = mode === "motorcycle"
      ? `${profile.url}/route?${new URLSearchParams({
          json: JSON.stringify({
            locations: [origin, destination].map(([lat, lon]) => ({ lat, lon })),
            costing: "motorcycle",
            costing_options: { motorcycle: { use_tracks: 0 } },
            format: "osrm",
            shape_format: "geojson",
            directions_options: { language: "pt-BR", units: "kilometers" },
          }),
        })}`
      : `${profile.url}/route/v1/${profile.profile}/${positions}?${params}`
    response = await fetch(url, { signal })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error(unavailable)
  }
  if (!response.ok) throw new Error(unavailable)
  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new Error(unavailable)
  }
  if (mode === "motorcycle") {
    const payload = record(data)
    const firstRoute = Array.isArray(payload?.routes) ? record(payload.routes[0]) : null
    // A provider fallback must never be presented as a motorcycle calculation.
    if (payload?.code === "Ok" && firstRoute?.weight_name !== "motorcycle") {
      throw new Error("O provedor não confirmou uma rota específica para moto. Tente novamente ou abra no Google Maps.")
    }
  }
  const route = parseDrivingRoute(data)
  if (
    distanceKm(origin, route.coordinates[0]) > 0.75 ||
    distanceKm(destination, route.coordinates[route.coordinates.length - 1]) >
      0.75
  )
    throw new Error(unavailable)
  cache.set(key, route)
  return route
}
