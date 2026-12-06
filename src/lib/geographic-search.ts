import { centers, normalizeLocation, RECIFE_BOUNDS, type SearchLocation } from "./recife.ts"
import { campaignVenues } from "./donation.ts"

export type GeographicRow = [number, string, "street" | "neighborhood" | "public-space" | "place", string, [number, number]]
export type GeographicEntry = { location: SearchLocation; normalized: string; tokens: string[]; context: string }
const kindLabels = { street: "Logradouro", neighborhood: "Referência de bairro", "public-space": "Espaço público", place: "Local" }
const stopWords = new Set(["de", "da", "do", "das", "dos", "e", "em", "rua", "avenida", "travessa", "praca", "bairro", "recife", "pe", "brasil"])
export function normalizeGeographicQuery(value: string) {
  return normalizeLocation(value)
    .replace(/^(av|r|tv|trav|pca|pc)\.?\s+/g, (prefix) => ({ av: "avenida ", r: "rua ", tv: "travessa ", trav: "travessa ", pca: "praca ", pc: "praca " })[prefix.replace(/[.\s]/g, "")] || prefix)
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ")
}
const tokens = (value: string) => normalizeGeographicQuery(value).split(" ").filter((part) => part && !stopWords.has(part) && !/^\d/.test(part))
export function prepareGeographicRows(rows: unknown): GeographicEntry[] {
  if (!Array.isArray(rows)) throw new Error("Formato da base geográfica inválido.")
  const seen = new Set<number>()
  return rows.flatMap((row: GeographicRow) => {
    if (!Array.isArray(row) || !Number.isInteger(row[0]) || seen.has(row[0]) || typeof row[1] !== "string" || !row[1].trim() || !(row[2] in kindLabels) || typeof row[3] !== "string" || !Array.isArray(row[4]) || row[4].length !== 2) return []
    const [lat, lng] = row[4]
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < RECIFE_BOUNDS[0][0] || lat > RECIFE_BOUNDS[1][0] || lng < RECIFE_BOUNDS[0][1] || lng > RECIFE_BOUNDS[1][1]) return []
    seen.add(row[0])
    return [{
      location: {
        name: row[1],
        position: [lat, lng],
        precision: row[2] === "street" ? "street" : row[2] === "neighborhood" ? "neighborhood" : "place",
        address: `${kindLabels[row[2]]}${row[3] ? ` · próximo a ${row[3]} (rótulo OSM)` : ""} · Recife, PE`,
        geometryId: row[0],
        source: "local-osm",
      },
      normalized: normalizeGeographicQuery(row[1]),
      tokens: tokens(row[1]),
      context: normalizeGeographicQuery(row[3]),
    } satisfies GeographicEntry]
  })
}

function nearToken(query: string, value: string) {
  if (value.startsWith(query)) return 0
  const max = query.length >= 8 ? 2 : query.length >= 4 ? 1 : 0
  if (!max || Math.abs(query.length - value.length) > max) return max + 1
  if (query.length === value.length) {
    const different = [...query].map((letter, index) => letter !== value[index] ? index : -1).filter((index) => index >= 0)
    if (different.length === 2 && different[1] === different[0] + 1 && query[different[0]] === value[different[1]] && query[different[1]] === value[different[0]]) return 1
  }
  let previous = Array.from({ length: value.length + 1 }, (_, index) => index)
  for (let i = 1; i <= query.length; i++) {
    const current = [i]
    for (let j = 1; j <= value.length; j++) current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (query[i - 1] === value[j - 1] ? 0 : 1))
    if (Math.min(...current) > max) return max + 1
    previous = current
  }
  return previous[value.length]
}
export function searchGeographicEntries(entries: GeographicEntry[], query: string, limit = 8) {
  const normalized = normalizeGeographicQuery(query)
  const parts = tokens(normalized)
  if (normalized.length < 2 || !parts.length) return []
  const matches: { location: SearchLocation; score: number }[] = []
  for (const entry of entries) {
    const streetPrefix = normalized.match(/^(rua|avenida|travessa)\b/)?.[1]
    if (streetPrefix && (entry.location.precision !== "street" || !entry.normalized.startsWith(`${streetPrefix} `))) continue
    if (/^praca\b/.test(normalized) && !entry.normalized.startsWith("praca ")) continue
    let score = entry.normalized === normalized ? 1200 : entry.normalized.startsWith(normalized) ? 1000 : entry.normalized.includes(normalized) ? 850 : 0
    if (!score) {
      let penalty = 0
      let matched = true
      for (const part of parts) {
        const best = Math.min(...entry.tokens.map((word) => nearToken(part, word)), 99)
        const allowed = part.length >= 8 ? 2 : part.length >= 4 ? 1 : 0
        if (best > allowed) {
          if (entry.context.includes(part)) penalty += 80
          else { matched = false; break }
        } else penalty += best * 100
      }
      if (!matched) continue
      score = 700 - penalty
    }
    if (entry.location.source === "catalog") score += 25
    if (entry.location.precision === "neighborhood") score += 10
    matches.push({ location: entry.location, score })
  }
  return matches.sort((a, b) => b.score - a.score || a.location.name.localeCompare(b.location.name, "pt-BR")).slice(0, limit).map((item) => item.location)
}

export const catalogEntries: GeographicEntry[] = [...centers, ...campaignVenues].map((place) => ({
  location: { name: place.name, address: place.address, position: place.position, precision: "place", source: "catalog" },
  normalized: normalizeGeographicQuery(place.name),
  tokens: tokens(place.name),
  context: normalizeGeographicQuery(place.address),
}))
let index: Promise<GeographicEntry[]> | undefined
const queryCache = new Map<string, SearchLocation[]>()
async function assetJson(file: string) {
  const response = await fetch(`/geography/${file}`, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error("Não foi possível carregar a base local de Recife.")
  return response.json()
}
export function loadGeographicIndex() {
  if (!index) {
    index = assetJson("recife-index.json").then((data) => {
      const entries = prepareGeographicRows(data.records)
      if (!entries.length) throw new Error("A base local está vazia.")
      return [...catalogEntries, ...entries]
    }).catch((error) => { index = undefined; throw error })
  }
  return index
}
export async function autocompleteRecife(query: string) {
  const key = normalizeGeographicQuery(query)
  if (queryCache.has(key)) return queryCache.get(key)!
  const entries = await loadGeographicIndex()
  const results = searchGeographicEntries(entries, query)
  if (queryCache.size >= 200) queryCache.delete(queryCache.keys().next().value!)
  queryCache.set(key, results)
  return results
}
const shapes = new Map<number, Promise<Record<string, GeoJSON.Geometry>>>()
export async function loadGeographicShape(id: number) {
  if (!Number.isInteger(id) || id < 0) return null
  const shard = id % 16
  if (!shapes.has(shard)) shapes.set(shard, assetJson(`shapes/${shard}.json`).catch((error) => { shapes.delete(shard); throw error }))
  const geometry = (await shapes.get(shard)!)[id]
  return geometry && ["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon"].includes(geometry.type) ? geometry : null
}
