// Offline, explicit snapshot import. Never run this from the browser or dev server.
// Optional tooling is isolated from app dependencies; see docs/geographic-search.md.
import fs from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { execFile } from "node:child_process"
import { promisify } from "node:util"

const tools = process.env.DOA_GEO_TOOLS
if (!tools) throw new Error("Set DOA_GEO_TOOLS to the directory containing the optional import tooling.")
const { VectorTile } = await import(pathToFileURL(path.join(tools, "node_modules/@mapbox/vector-tile/index.js")))
const { PbfReader } = await import(pathToFileURL(path.join(tools, "node_modules/pbf/index.js")))
const turf = await import(pathToFileURL(path.join(tools, "node_modules/@turf/turf/dist/esm/index.js")))
const cache = process.env.DOA_GEO_CACHE || "/tmp/doa-geographic-cache"
const out = "public/geography"
await fs.mkdir(cache, { recursive: true })
await fs.mkdir(`${out}/shapes`, { recursive: true })
const normalize = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ")
const run = promisify(execFile)
async function download(url, file, binary = false) {
  try { return await fs.readFile(file, binary ? undefined : "utf8") } catch { /* Cold cache. */ }
  const { stdout: bytes } = await run("curl", ["--fail", "--location", "--silent", "--show-error", "--max-time", "45", "--retry", "2", url], { encoding: "buffer", maxBuffer: 32 * 1024 * 1024 })
  await fs.writeFile(file, bytes)
  return binary ? bytes : bytes.toString("utf8")
}
const tilejsonUrl = "https://tiles.openfreemap.org/planet"
const tilejson = JSON.parse(await download(tilejsonUrl, `${cache}/tilejson.json`))
const boundaryUrl = "https://nominatim.openstreetmap.org/search?city=Recife&state=Pernambuco&country=Brasil&format=jsonv2&polygon_geojson=1&limit=1"
const boundaryData = JSON.parse(await download(boundaryUrl, `${cache}/municipality.json`))
if (boundaryData[0]?.osm_id !== 303585 || !boundaryData[0]?.geojson) throw new Error("Recife municipality not verified")
const city = turf.feature(boundaryData[0].geojson)
const cityBox = turf.bbox(city)
const z = 14, n = 2 ** z
const tileX = (lon) => Math.floor((lon + 180) / 360 * n)
const tileY = (lat) => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n)
const lonX = (x) => x / n * 360 - 180
const latY = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI
const tiles = []
for (let x = tileX(cityBox[0]); x <= tileX(cityBox[2]); x++) {
  for (let y = tileY(cityBox[3]); y <= tileY(cityBox[1]); y++) {
    if (turf.booleanIntersects(city, turf.bboxPolygon([lonX(x), latY(y + 1), lonX(x + 1), latY(y)]))) tiles.push([x, y])
  }
}
// Do not redistribute an unlicensed third-party neighborhood mirror. OSM's place
// labels provide neighborhood references; authoritative polygons remain pending.
const features = new Map()
const inside = (p) => p[0] >= cityBox[0] && p[0] <= cityBox[2] && p[1] >= cityBox[1] && p[1] <= cityBox[3] && turf.booleanPointInPolygon(p, city, { ignoreBoundary: true })
const round = (p) => p.map((v) => Math.round(v * 1e6) / 1e6)
const referencePoint = (p) => inside(round(p)) ? round(p) : p
const boundaryLines = turf.polygonToLine(city)
const splitters = boundaryLines.type === "FeatureCollection" ? boundaryLines.features : [boundaryLines]
const poiKinds = new Set(["park", "garden", "playground", "nature_reserve", "square"])
let done = 0
async function consume([x, y]) {
  const url = tilejson.tiles[0].replace("{z}", z).replace("{x}", x).replace("{y}", y)
  const raw = await download(url, `${cache}/${z}-${x}-${y}.pbf`, true)
  const tile = new VectorTile(new PbfReader(raw))
  for (const layer of ["transportation_name", "place", "poi", "park"]) {
    const data = tile.layers[layer]
    if (!data) continue
    for (let i = 0; i < data.length; i++) {
      const vector = data.feature(i)
      const f = vector.toGeoJSON(x, y, z), p = f.properties
      const name = p["name:pt"] || p.name
      if (typeof name !== "string" || name.trim().length < 2) continue
      if (layer === "place" && !["suburb", "quarter", "neighbourhood"].includes(p.class)) continue
      if (layer === "transportation_name" && ["rail", "ferry", "aerialway"].includes(p.class)) continue
      const kind = layer === "transportation_name" ? "street" : layer === "place" ? "neighborhood" : layer === "park" || poiKinds.has(p.class) || poiKinds.has(p.subclass) || /^(praça|parque|jardim)\b/i.test(name) ? "public-space" : "place"
      const g = f.geometry
      if (g.type === "Point" || g.type === "MultiPoint") {
        for (const coord of g.type === "Point" ? [g.coordinates] : g.coordinates) {
          if (!inside(coord)) continue
          const q = referencePoint(coord)
          const key = `${kind}|${normalize(name)}|${q.map((v) => v.toFixed(4)).join(",")}`
          if (!features.has(key)) features.set(key, { name: name.trim(), kind, coordinate: q, geometry: { type: "Point", coordinates: q }, class: p.subclass || p.class })
        }
      } else if (g.type === "LineString" || g.type === "MultiLineString") {
        for (const line of g.type === "LineString" ? [g.coordinates] : g.coordinates) {
          // Split at the municipal boundary; never assign an external coordinate
          // to a Recife result, even if a road continues into a neighboring city.
          let pieces = [turf.lineString(line)]
          for (const splitter of splitters) {
            pieces = pieces.flatMap((piece) => {
              const divided = turf.lineSplit(piece, splitter).features
              return divided.length ? divided : [piece]
            })
          }
          for (const piece of pieces) {
            const middle = turf.along(piece, turf.length(piece) / 2).geometry.coordinates
            if (!inside(middle)) continue
            const rounded = piece.geometry.coordinates.map(round)
            const key = `${kind}|${normalize(name)}|${JSON.stringify(rounded)}`
            if (!features.has(key)) features.set(key, { name: name.trim(), kind, coordinate: referencePoint(middle), geometry: { type: "LineString", coordinates: rounded }, class: p.class })
          }
        }
      }
    }
  }
  console.log(`Tile ${++done}/${tiles.length}`)
}
// Two concurrent downloads, on-disk cache, no requests from keystrokes.
let cursor = 0
await Promise.all(Array.from({ length: 2 }, async () => {
  while (cursor < tiles.length) await consume(tiles[cursor++])
}))
const all = [...features.values()]
const neighborhoods = all.filter((f) => f.kind === "neighborhood")
const groups = new Map()
for (const f of all) {
  // Approximate context from the nearest OSM place label, NOT a cadastral join.
  const nearby = neighborhoods.filter((b) => b !== f).map((b) => ({ b, d: turf.distance(f.coordinate, b.coordinate) })).sort((a, b) => a.d - b.d)[0]
  const context = f.kind === "neighborhood" ? "" : nearby && nearby.d < 3 ? nearby.b.name : ""
  const key = f.kind === "street" ? `${normalize(f.name)}|${context}` : `${f.kind}|${normalize(f.name)}|${f.coordinate.map((v) => v.toFixed(4))}`
  const existing = groups.get(key)
  if (existing && f.kind === "street") {
    existing.lines.push(f.geometry.coordinates)
  } else if (!existing) groups.set(key, { ...f, context, lines: f.kind === "street" ? [f.geometry.coordinates] : undefined })
}
const records = [], shards = Array.from({ length: 16 }, () => ({})), counts = {}
const deduplicated = [], placesByName = new Map()
for (const f of groups.values()) {
  if (f.kind === "street") { deduplicated.push(f); continue }
  const key = `${f.kind}|${normalize(f.name)}`
  const previous = placesByName.get(key) || []
  const toleranceKm = f.kind === "public-space" ? 0.25 : f.kind === "neighborhood" ? 0.15 : 0.01
  if (previous.some((p) => turf.distance(p.coordinate, f.coordinate) < toleranceKm)) continue
  previous.push(f); placesByName.set(key, previous); deduplicated.push(f)
}
for (const [id, f] of deduplicated.sort((a, b) => normalize(a.name).localeCompare(normalize(b.name)) || a.coordinate[0] - b.coordinate[0]).entries()) {
  const shape = f.lines ? { type: "MultiLineString", coordinates: f.lines } : f.geometry
  shards[id % 16][id] = shape
  records.push([id, f.name, f.kind, f.context, [f.coordinate[1], f.coordinate[0]]])
  counts[f.kind] = (counts[f.kind] || 0) + 1
}
const version = tilejson.tiles[0].match(/planet\/([^/]+)/)?.[1]
const manifest = {
  version, generatedAt: new Date().toISOString(), counts, total: records.length,
  sources: [
    { name: "OpenStreetMap via OpenFreeMap/OpenMapTiles", url: tilejson.tiles[0], license: "ODbL 1.0", licenseUrl: "https://www.openstreetmap.org/copyright", zoom: z },
    { name: "Limite municipal OSM: Recife, relação 303585", url: "https://www.openstreetmap.org/relation/303585", license: "ODbL 1.0" },
  ],
  municipalPortal: { url: "https://dados.recife.pe.gov.br/", status: "timeout-during-investigation", imported: false },
  limitations: [
    "Snapshot cartográfico, não cadastro completo ou oficial. Não há garantia de todas as vielas, quadras, estabelecimentos ou números.",
    "Contexto de bairro é o rótulo OSM mais próximo, não delimitação oficial nem endereço postal confirmado.",
    "Polígonos oficiais dos bairros/quadras não incorporados: portal indisponível; espelho comunitário sem licença expressa não redistribuído.",
    "Geometrias derivadas de tiles z14 são generalizadas. Números de imóveis não são inferidos por proximidade.",
  ],
}
await fs.writeFile(`${out}/recife-index.json`, JSON.stringify({ version, records }))
await fs.writeFile(`${out}/municipality.geojson`, JSON.stringify(city))
await fs.writeFile(`${out}/manifest.json`, JSON.stringify(manifest, null, 2))
for (let i = 0; i < 16; i++) await fs.writeFile(`${out}/shapes/${i}.json`, JSON.stringify(shards[i]))
console.log(JSON.stringify(manifest, null, 2))
