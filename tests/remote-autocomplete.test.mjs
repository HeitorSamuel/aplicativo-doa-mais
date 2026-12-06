import assert from "node:assert/strict"
import { test } from "node:test"
import { mergeSuggestions, parsePhotonResults, remoteAutocompleteRecife } from "../src/lib/remote-autocomplete.ts"
import { standaloneLocationUrl, wantsStandaloneLocation } from "../src/lib/geolocation.ts"

const polidoro = {
  geometry: { type: "Point", coordinates: [-34.9467616, -8.0394604] },
  properties: { name: "Reserva Polidoro", osm_key: "landuse", osm_value: "residential", type: "other", city: "Recife", district: "Várzea", countrycode: "BR" },
}
test("Photon results keep Recife condominiums such as Reserva Polidoro with their neighborhood", () => {
  const [result] = parsePhotonResults({ features: [polidoro] })
  assert.equal(result.name, "Reserva Polidoro")
  assert.deepEqual(result.position, [-8.0394604, -34.9467616])
  assert.match(result.address, /Várzea · Recife, PE/)
  assert.equal(result.precision, "place")
})
test("Photon results outside Recife, outside Brazil or without coordinates are rejected", () => {
  const variants = [
    { ...polidoro, properties: { ...polidoro.properties, city: "Olinda" } },
    { ...polidoro, properties: { ...polidoro.properties, countrycode: "PT" } },
    { ...polidoro, geometry: { type: "Point", coordinates: [-46.6, -23.5] } },
    { ...polidoro, geometry: { type: "Point", coordinates: ["x", "y"] } },
    { properties: { name: "Sem geometria", city: "Recife", countrycode: "BR" } },
    null,
  ]
  assert.deepEqual(parsePhotonResults({ features: variants }), [])
  assert.deepEqual(parsePhotonResults("invalid"), [])
})
test("house numbers become address precision and keep the street line", () => {
  const [address] = parsePhotonResults({ features: [{ geometry: { type: "Point", coordinates: [-34.8892, -8.0543] }, properties: { street: "Rua do Príncipe", housenumber: "526", city: "Recife", countrycode: "BR", district: "Boa Vista", type: "house" } }] })
  assert.equal(address.name, "Rua do Príncipe, 526")
  assert.equal(address.precision, "address")
})
test("local and remote suggestions are merged without near-identical duplicates", () => {
  const local = [{ name: "Reserva Polidoro", position: [-8.0395, -34.9468] }, { name: "Rua General Polidoro", position: [-8.0428, -34.947] }]
  const remote = [{ name: "Reserva Polidoro", position: [-8.03946, -34.94676] }, { name: "Reserva do Poço", position: [-8.03, -34.92] }]
  assert.deepEqual(mergeSuggestions(local, remote).map((item) => item.name), ["Reserva Polidoro", "Rua General Polidoro", "Reserva do Poço"])
})
test("remote lookup is restricted to Recife and cached per normalized query", async (t) => {
  let calls = 0
  t.mock.method(globalThis, "fetch", async (url) => {
    calls++
    const params = new URL(url).searchParams
    assert.equal(new URL(url).origin, "https://photon.komoot.io")
    assert.equal(params.get("q"), "Reserva Polid")
    assert(params.get("bbox"))
    return Response.json({ features: [polidoro] })
  })
  const first = await remoteAutocompleteRecife("Reserva Polid", new AbortController().signal)
  assert.equal(first[0].name, "Reserva Polidoro")
  assert.equal(await remoteAutocompleteRecife("reserva polid", new AbortController().signal), first)
  assert.equal(calls, 1)
})
test("the standalone tab URL keeps the app address and asks the map to request location", () => {
  const url = standaloneLocationUrl("https://exemplo.figma.site/app?x=1#mapa")
  assert.equal(new URL(url).searchParams.get("x"), "1")
  assert(wantsStandaloneLocation(url))
  assert(!wantsStandaloneLocation("https://exemplo.figma.site/app"))
})
