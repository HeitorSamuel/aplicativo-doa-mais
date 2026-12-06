import assert from "node:assert/strict"
import { test } from "node:test"
import {
  centers,
  distanceKm,
  nearestCenters,
  normalizeLocation,
  parseRecifeNeighborhoods,
  parseRecifeOrigins,
  recifeSearchQuery,
  findRecifeOrigins,
} from "../src/lib/recife.ts"

const boaViagem = {
  lat: "-8.1235027",
  lon: "-34.9033955",
  name: "Boa Viagem",
  addresstype: "suburb",
  address: { city: "Recife", country_code: "br" },
}

test("normalizes accents, case and whitespace", () => {
  assert.equal(normalizeLocation("  VÁRZEA  "), "varzea")
  assert.equal(normalizeLocation("Água   Fria"), "agua fria")
})

test("accepts common street abbreviations and pasted Recife addresses without duplicating the city", () => {
  assert.equal(recifeSearchQuery(" R.  do Príncipe, 526 "), "Rua do Príncipe, 526, Recife, Pernambuco, Brasil")
  assert.equal(recifeSearchQuery("Av. Caxangá"), "Avenida Caxangá, Recife, Pernambuco, Brasil")
  assert.equal(recifeSearchQuery("Bairro de Boa Viagem"), "Boa Viagem, Recife, Pernambuco, Brasil")
  assert.equal(recifeSearchQuery("Rua do Príncipe, 526, Recife - PE"), "Rua do Príncipe, 526, Recife - PE")
})

test("submitted searches stay Recife-only, cache results, queue rapid retries and cancel obsolete queries", async (t) => {
  const requests = []
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const params = new URL(url).searchParams
    assert.equal(params.get("bounded"), "1")
    assert.equal(params.get("countrycodes"), "br")
    assert.equal(params.get("addressdetails"), "1")
    assert(options.signal instanceof AbortSignal)
    requests.push({ at: Date.now(), query: params.get("q") })
    return { ok: true, json: async () => [boaViagem] }
  })
  const signal = new AbortController().signal
  const first = await findRecifeOrigins("Boa Viagem", signal)
  assert.equal(first[0].name, "Boa Viagem")
  assert.deepEqual(await findRecifeOrigins("boa viagem", signal), first)
  assert.equal(requests.length, 1)
  const obsolete = new AbortController()
  const abandoned = findRecifeOrigins("Rua cancelada", obsolete.signal)
  obsolete.abort()
  await assert.rejects(abandoned, { name: "AbortError" })
  await findRecifeOrigins("Av. Caxangá", signal)
  assert.equal(requests.length, 2)
  assert(requests[1].at - requests[0].at >= 1000)
  assert.equal(requests[1].query, "Avenida Caxangá, Recife, Pernambuco, Brasil")
})

test("route origins accept a street address with house number and distinguish approximate street results", () => {
  const address = {
    lat: "-8.0530102",
    lon: "-34.8980234",
    name: "Hemope",
    addresstype: "building",
    address: {
      city: "Recife",
      country_code: "br",
      road: "Rua Joaquim Nabuco",
      house_number: "171",
      suburb: "Graças",
      postcode: "52011-000",
    },
  }
  const [exact] = parseRecifeOrigins([address])
  assert.equal(exact.name, "Rua Joaquim Nabuco, 171")
  assert.equal(exact.precision, "address")
  assert.match(exact.address, /Graças.*Recife/)
  const [street] = parseRecifeOrigins([
    { ...address, address: { ...address.address, house_number: undefined } },
  ])
  assert.equal(street.precision, "street")
  assert.equal(street.name, "Rua Joaquim Nabuco")
  assert.deepEqual(
    parseRecifeOrigins([
      { ...address, address: { ...address.address, city: "Olinda" } },
    ]),
    [],
  )
  assert.deepEqual(parseRecifeOrigins([null, { lat: "bad" }, "invalid"]), [])
})

test("distances are geographic, symmetric and zero for the same point", () => {
  assert.equal(distanceKm(centers[0].position, centers[0].position), 0)
  const forward = distanceKm(centers[0].position, centers[1].position)
  assert(forward > 0.8 && forward < 1)
  assert(
    Math.abs(forward - distanceKm(centers[1].position, centers[0].position)) <
      0.0001,
  )
})

test("general places retain their name and street address, while only Recife results are accepted", () => {
  const place = {
    lat: "-8.0874",
    lon: "-34.8916",
    name: "Shopping RioMar",
    addresstype: "mall",
    address: {
      city: "Recife",
      country_code: "br",
      road: "Avenida República do Líbano",
      house_number: "251",
      suburb: "Pina",
    },
  }
  const [origin] = parseRecifeOrigins([place])
  assert.equal(origin.name, "Shopping RioMar")
  assert.equal(origin.precision, "place")
  assert.match(origin.address, /Avenida República do Líbano, 251/)
  assert.match(origin.address, /Pina.*Recife/)
  const nearest = nearestCenters(origin.position)
  assert.equal(nearest.length, centers.length)
  assert(
    nearest.every(
      (center, i) => i === 0 || center.distanceKm >= nearest[i - 1].distanceKm,
    ),
  )
  assert.deepEqual(
    parseRecifeOrigins([
      { ...place, address: { ...place.address, city: "Olinda" } },
    ]),
    [],
  )
})

test("Boa Viagem returns the closest center first, not the original fixed order", () => {
  const results = nearestCenters([-8.1235027, -34.9033955])
  assert.equal(results[0].index, 1)
  assert(results[0].distanceKm < results[1].distanceKm)
  assert(results[1].distanceKm < results[2].distanceKm)
  assert.match(results[0].distance, /^\d+,\d KM$/)
  assert.equal(nearestCenters(centers[0].position)[0].index, 0)
  assert.equal(nearestCenters(centers[2].position)[0].index, 2)
})

test("accepts a bairro in Recife with valid coordinates", () => {
  assert.deepEqual(parseRecifeNeighborhoods([boaViagem]), [
    {
      name: "Boa Viagem",
      position: [-8.1235027, -34.9033955],
    },
  ])
})

test("rejects other cities even inside the rectangular map bounds", () => {
  for (const city of ["Olinda", "Jaboatão dos Guararapes", "São Paulo"]) {
    assert.deepEqual(
      parseRecifeNeighborhoods([
        { ...boaViagem, address: { city, country_code: "br" } },
      ]),
      [],
    )
  }
})

test("rejects streets, bad coordinates, foreign countries and malformed data", () => {
  for (const value of [
    null,
    "unexpected",
    { ...boaViagem, lat: "invalid" },
    { ...boaViagem, lat: "-22" },
    { ...boaViagem, lon: "-43" },
    { ...boaViagem, addresstype: "road" },
    { ...boaViagem, name: "" },
    { ...boaViagem, address: { city: 12, country_code: "br" } },
    { ...boaViagem, address: { city: "Recife", country_code: "pt" } },
  ])
    assert.deepEqual(parseRecifeNeighborhoods([value]), [])
  assert.deepEqual(parseRecifeNeighborhoods({ error: "unavailable" }), [])
})
