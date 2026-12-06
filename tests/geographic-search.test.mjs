import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { normalizeGeographicQuery, prepareGeographicRows, searchGeographicEntries, autocompleteRecife } from "../src/lib/geographic-search.ts"

const data = JSON.parse(readFileSync("public/geography/recife-index.json", "utf8"))
const manifest = JSON.parse(readFileSync("public/geography/manifest.json", "utf8"))
const entries = prepareGeographicRows(data.records)
const municipality = JSON.parse(readFileSync("public/geography/municipality.geojson", "utf8"))
function inRing([x, y], ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
function inMunicipality([lat, lng]) {
  const polygons = municipality.geometry.type === "Polygon" ? [municipality.geometry.coordinates] : municipality.geometry.coordinates
  return polygons.some((rings) => inRing([lng, lat], rings[0]) && !rings.slice(1).some((hole) => inRing([lng, lat], hole)))
}
test("the actual snapshot contains thousands of geographic references and no invented official provenance", () => {
  assert.equal(entries.length, data.records.length)
  assert.equal(entries.length, manifest.total)
  assert(entries.length > 15000)
  assert(manifest.counts.street > 8000)
  assert(manifest.counts["public-space"] > 500)
  assert.equal(manifest.municipalPortal.imported, false)
  assert.equal(new Set(data.records.map((row) => row[0])).size, entries.length)
  for (const entry of entries) assert(inMunicipality(entry.location.position), `outside municipality: ${entry.location.name}`)
})
test("partial, accentless, abbreviated and misspelled searches return actual selectable streets", () => {
  assert.equal(normalizeGeographicQuery(" Av. CAXANGÁ "), "avenida caxanga")
  for (const query of ["av caxagá", "Av. Caxagná", "Avenida Caxangá"]) {
    const found = searchGeographicEntries(entries, query)
    assert(found.some((entry) => entry.name === "Avenida Caxangá"))
    assert(found.every((entry) => entry.precision === "street"))
  }
  assert.equal(searchGeographicEntries(entries, "Boa Viag")[0].name, "Boa Viagem")
  assert.equal(searchGeographicEntries(entries, "Rua do Principe")[0].name, "Rua do Príncipe")
  assert.equal(searchGeographicEntries(entries, "marco zero")[0].name, "Marco Zero")
  assert.equal(searchGeographicEntries(entries, "zzzzlocalinexistente").length, 0)
})
test("street suggestions never claim to have verified a house number", () => {
  const found = searchGeographicEntries(entries, "Rua Joaquim Nabuco, 171")
  assert(found.some((entry) => entry.name === "Rua Joaquim Nabuco"))
  assert(found.every((entry) => entry.precision === "street"))
})
test("all references retain valid geometries in their lazy-loaded shards", () => {
  const shards = Array.from({ length: 16 }, (_, id) => JSON.parse(readFileSync(`public/geography/shapes/${id}.json`, "utf8")))
  for (const [id, name, kind] of data.records) {
    const shape = shards[id % 16][id]
    assert(shape?.coordinates, `missing shape: ${name}`)
    assert.equal(shape.type, kind === "street" ? "MultiLineString" : "Point")
  }
})
test("malformed data, repeated IDs and coordinates outside Recife are rejected", () => {
  const valid = [42, "Rua de teste", "street", "", [-8.05, -34.9]]
  assert.equal(prepareGeographicRows([valid, valid, null, ["bad"], [43, "", "place", "", [-8.05, -34.9]], [44, "Olinda", "place", "", [-7.8, -34.8]]]).length, 1)
})
test("local lookup recovers from an asset error and fetches the index only once for repeated queries", async (t) => {
  let calls = 0
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "/geography/recife-index.json")
    calls++
    return calls === 1 ? new Response("", { status: 503 }) : Response.json(data)
  })
  await assert.rejects(autocompleteRecife("Caxangá"))
  const first = await autocompleteRecife("Caxangá")
  assert.equal(await autocompleteRecife("Caxangá"), first)
  await autocompleteRecife("Jaqueira")
  assert.equal(calls, 2)
})
