import assert from "node:assert/strict"
import { test } from "node:test"
import {
  calculateDrivingRoute,
  formatRouteDistance,
  formatRouteDuration,
  googleMapsRouteUrl,
  isInRoutingArea,
  parseDrivingRoute,
  routeInstruction,
  calculateTransportRoute,
  isInAppMode,
  routingProfiles,
  travelModes,
} from "../src/lib/routing.ts"

const response = {
  code: "Ok",
  routes: [
    {
      distance: 10261.1,
      duration: 798.9,
      geometry: {
        type: "LineString",
        coordinates: [
          [-34.9033955, -8.1235027],
          [-34.900435, -8.115403],
          [-34.8980234, -8.0530102],
        ],
      },
      legs: [
        {
          steps: [
            {
              name: "Rua Ribeiro de Brito",
              distance: 62.8,
              maneuver: { type: "depart" },
            },
            {
              name: "Avenida Visconde de Jequitinhonha",
              distance: 217.5,
              maneuver: { type: "turn", modifier: "right" },
            },
            { distance: 0, maneuver: { type: "arrive" } },
          ],
        },
      ],
    },
  ],
}

test("parses real street-route metrics, flips GeoJSON lon/lat for Leaflet and translates steps", () => {
  const route = parseDrivingRoute(response)
  assert.equal(route.distanceMeters, 10261.1)
  assert.equal(route.durationSeconds, 798.9)
  assert.deepEqual(route.coordinates[0], [-8.1235027, -34.9033955])
  assert.equal(
    route.steps[1].instruction,
    "Vire à direita em Avenida Visconde de Jequitinhonha.",
  )
  assert.equal(route.steps.at(-1).instruction, "Você chegou ao destino.")
})

test("unavailable, missing or malformed routes never become a made-up straight line", () => {
  for (const data of [
    null,
    { code: "NoRoute" },
    { code: "NoSegment" },
    { code: "Ok", routes: [] },
    { code: "Ok", routes: [{ ...response.routes[0], distance: -1 }] },
    { code: "Ok", routes: [{ ...response.routes[0], duration: null }] },
    {
      code: "Ok",
      routes: [
        {
          ...response.routes[0],
          geometry: {
            type: "LineString",
            coordinates: [
              [-34, "bad"],
              [-34, -8],
            ],
          },
        },
      ],
    },
    {
      code: "Ok",
      routes: [
        {
          ...response.routes[0],
          geometry: { type: "LineString", coordinates: [[-34, -8]] },
        },
      ],
    },
    {
      code: "Ok",
      routes: [
        {
          ...response.routes[0],
          geometry: {
            type: "LineString",
            coordinates: [
              [-340, -8],
              [-34, -8],
            ],
          },
        },
      ],
    },
  ])
    assert.throws(() => parseDrivingRoute(data))
})

test("Google Maps fallback preserves destination, selected origin and car mode", () => {
  const destination = [-8.0530102, -34.8980234]
  const origin = [-8.1235027, -34.9033955]
  const url = new URL(googleMapsRouteUrl(destination, origin))
  assert.equal(url.origin, "https://www.google.com")
  assert.equal(url.searchParams.get("destination"), "-8.0530102,-34.8980234")
  assert.equal(url.searchParams.get("origin"), "-8.1235027,-34.9033955")
  assert.equal(url.searchParams.get("travelmode"), "driving")
  assert(!new URL(googleMapsRouteUrl(destination)).searchParams.has("origin"))
})

test("all five modes have distinct Google Maps modes; transit and motorcycles never reuse car routing", () => {
  assert.equal(travelModes.length, 5)
  const expected = {
    car: "driving",
    transit: "transit",
    walking: "walking",
    cycling: "bicycling",
    motorcycle: "two-wheeler",
  }
  for (const mode of travelModes) {
    const url = new URL(
      googleMapsRouteUrl([-8.053, -34.898], [-8.123, -34.903], mode.id),
    )
    assert.equal(url.searchParams.get("travelmode"), expected[mode.id])
  }
  assert(isInAppMode("car"))
  assert(isInAppMode("walking"))
  assert(isInAppMode("cycling"))
  assert(!isInAppMode("transit"))
  assert(isInAppMode("motorcycle"))
  assert(routingProfiles.walking.url.endsWith("/routed-foot"))
  assert(routingProfiles.cycling.url.endsWith("/routed-bike"))
})

test("formats road distance and estimated driving duration without live-traffic claims", () => {
  assert.equal(formatRouteDistance(62.8), "63 m")
  assert.equal(formatRouteDistance(10261.1), "10,3 km")
  assert.equal(formatRouteDuration(798.9), "14 min")
  assert.equal(formatRouteDuration(20), "Menos de 1 min")
  assert.equal(formatRouteDuration(3600), "1 h")
  assert.equal(formatRouteDuration(3660), "1 h 1 min")
})

test("turns, forks, returns and roundabouts have Portuguese instructions", () => {
  assert.match(
    routeInstruction({ maneuver: { type: "fork", modifier: "left" } }),
    /Mantenha-se à esquerda/,
  )
  assert.match(
    routeInstruction({ maneuver: { type: "continue", modifier: "uturn" } }),
    /Faça o retorno/,
  )
  assert.match(
    routeInstruction({ maneuver: { type: "roundabout", exit: 3 } }),
    /3ª saída/,
  )
  assert.equal(routeInstruction(null), "Continue em frente.")
})

test("GPS positions outside the map's available Recife area are rejected", () => {
  assert(isInRoutingArea([-8.1235027, -34.9033955]))
  assert(!isInRoutingArea([-23.55, -46.63]))
  assert(!isInRoutingArea([NaN, -34.9]))
})

test("explicit requests use car routing with full road geometry; repeated results are session-cached", async (t) => {
  let calls = 0
  t.mock.method(globalThis, "fetch", async (input) => {
    calls++
    const url = new URL(input)
    assert.equal(url.hostname, "router.project-osrm.org")
    assert(
      url.pathname.includes(
        "/route/v1/driving/-34.903396,-8.123503;-34.898023,-8.053010",
      ),
    )
    assert.equal(url.searchParams.get("geometries"), "geojson")
    assert.equal(url.searchParams.get("overview"), "full")
    assert.equal(url.searchParams.get("steps"), "true")
    return new Response(JSON.stringify(response), { status: 200 })
  })
  const origin = [-8.1235027, -34.9033955]
  const destination = [-8.0530102, -34.8980234]
  const first = await calculateDrivingRoute(
    origin,
    destination,
    new AbortController().signal,
  )
  const second = await calculateDrivingRoute(
    origin,
    destination,
    new AbortController().signal,
  )
  assert.equal(first, second)
  assert.equal(calls, 1)
})

test("walking and cycling use their own routing profiles and never share cached car estimates", async (t) => {
  const urls = []
  t.mock.method(globalThis, "fetch", async (input) => {
    urls.push(String(input))
    const duration = String(input).includes("/routed-foot/") ? 8102.7 : 3060.3
    return new Response(
      JSON.stringify({
        ...response,
        routes: [{ ...response.routes[0], duration }],
      }),
      { status: 200 },
    )
  })
  const origin = [-8.1235027, -34.9033955]
  const destination = [-8.0530102, -34.8980234]
  const foot = await calculateTransportRoute(
    origin,
    destination,
    "walking",
    new AbortController().signal,
  )
  const bike = await calculateTransportRoute(
    origin,
    destination,
    "cycling",
    new AbortController().signal,
  )
  assert(urls[0].includes("/routed-foot/route/v1/foot/"))
  assert(urls[1].includes("/routed-bike/route/v1/bike/"))
  assert.equal(foot.durationSeconds, 8102.7)
  assert.equal(bike.durationSeconds, 3060.3)
  assert.notEqual(foot, bike)
  assert.equal(
    await calculateTransportRoute(
      origin,
      destination,
      "walking",
      new AbortController().signal,
    ),
    foot,
  )
  assert.equal(urls.length, 2)
})

test("motorcycles use a real Valhalla motorcycle profile, separate from cached car estimates", async (t) => {
  let calls = 0
  t.mock.method(globalThis, "fetch", async (input) => {
    calls++
    const url = new URL(input)
    assert.equal(url.origin, "https://valhalla1.openstreetmap.de")
    const request = JSON.parse(url.searchParams.get("json"))
    assert.equal(request.costing, "motorcycle")
    assert.equal(request.format, "osrm")
    assert.equal(request.shape_format, "geojson")
    assert.equal(request.costing_options.motorcycle.use_tracks, 0)
    assert.deepEqual(request.locations[0], { lat: -8.1235027, lon: -34.9033955 })
    return new Response(JSON.stringify({
      ...response,
      routes: [{ ...response.routes[0], weight_name: "motorcycle", duration: 1463.4 }],
    }), { status: 200 })
  })
  const route = await calculateTransportRoute([-8.1235027, -34.9033955], [-8.0530102, -34.8980234], "motorcycle", new AbortController().signal)
  assert.equal(route.durationSeconds, 1463.4)
  assert.equal(await calculateTransportRoute([-8.1235027, -34.9033955], [-8.0530102, -34.8980234], "motorcycle", new AbortController().signal), route)
  assert.equal(calls, 1)
})

test("motorcycle responses that silently fall back to car are rejected; transit cannot call car routing", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({
    ...response, routes: [{ ...response.routes[0], weight_name: "auto" }],
  }), { status: 200 }))
  await assert.rejects(
    calculateTransportRoute([-8.1236, -34.9034], [-8.053, -34.898], "motorcycle", new AbortController().signal),
    /não confirmou uma rota específica para moto/,
  )
  await assert.rejects(
    calculateTransportRoute([-8.1236, -34.9034], [-8.053, -34.898], "transit", new AbortController().signal),
    /transporte público.*Google Maps/,
  )
})
