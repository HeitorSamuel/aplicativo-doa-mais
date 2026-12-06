import assert from "node:assert/strict"
import { test } from "node:test"
import {
  currentLocationFromPosition,
  locationFailureStatus,
  locationMessages,
  shouldRequestAfterPermissionChange,
  requestCurrentLocation,
  locationEnvironment as readLocationEnvironment,
  canOpenStandaloneForLocation,
  openStandaloneForLocation,
} from "../src/lib/geolocation.ts"
import { campaignVenues, donationGuidance } from "../src/lib/donation.ts"

const position = (latitude, longitude, accuracy = 25) => ({
  coords: { latitude, longitude, accuracy },
})

const technicalPreviewUrls = [
  "https://geo.makeproxy-c.figma.site/",
  "https://geo.makeproxy-a.figma.site/?doa=localizar",
  "https://makeproxy.figma.site/",
  "https://geo-review-figmacachedpreview.figma.site/?doa=localizar",
  "https://figmacachedpreview.figma.site./",
]

test("standalone location permits public/local addresses but not Make proxy or cached preview URLs", () => {
  for (const url of ["https://doa.figma.site/", "http://localhost:3000/", "https://doa.example/app", "https://geo-review-figmacachedpreview.figma.site.example.org/"]) {
    assert.equal(canOpenStandaloneForLocation(url), true)
  }
  for (const url of technicalPreviewUrls) {
    assert.equal(canOpenStandaloneForLocation(url), false)
  }
})

test("opening a technical preview never navigates; public standalone location keeps its explicit action", (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window")
  const calls = []
  const opened = { opener: {} }
  const windowStub = {
    location: { href: "https://geo.makeproxy-c.figma.site/" },
    open: (...args) => { calls.push(args); return opened },
  }
  Object.defineProperty(globalThis, "window", { configurable: true, value: windowStub })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor)
    else delete globalThis.window
  })
  for (const url of technicalPreviewUrls) {
    windowStub.location.href = url
    assert.equal(openStandaloneForLocation(), false)
  }
  assert.deepEqual(calls, [])
  windowStub.location.href = "https://doa.figma.site/"
  assert.equal(openStandaloneForLocation(), true)
  assert.equal(new URL(calls[0][0]).searchParams.get("doa"), "localizar")
  assert.equal(opened.opener, null)
})

function locationEnvironment(t, getCurrentPosition, secure = true) {
  const descriptors = ["navigator", "isSecureContext"].map((key) => [
    key, Object.getOwnPropertyDescriptor(globalThis, key),
  ])
  Object.defineProperty(globalThis, "navigator", {
    configurable: true, value: { geolocation: { getCurrentPosition } },
  })
  Object.defineProperty(globalThis, "isSecureContext", {
    configurable: true, value: secure,
  })
  t.after(() => {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
  t.mock.timers.enable({ apis: ["setTimeout"] })
}

test("native location does not fetch an endpoint even if HTTP fetching would reject a favicon 401", (t) => {
  const http = t.mock.method(globalThis, "fetch", async () => { throw new Error("HTTP 401 /favicon.ico (test only)") })
  locationEnvironment(t, (_success, failure) => failure({ code: 2 }))
  const statuses = []
  requestCurrentLocation(() => assert.fail("unexpected position"), (status) => statuses.push(status))
  assert.deepEqual(statuses, ["unavailable"])
  assert.equal(http.mock.callCount(), 0)
})

test("silent browsers stop waiting after 12 seconds and ignore late callbacks", (t) => {
  let success, failure
  locationEnvironment(t, (ok, fail) => { success = ok; failure = fail })
  const events = []
  requestCurrentLocation(
    () => events.push("ready"),
    (status) => events.push(status),
  )
  t.mock.timers.tick(11999)
  assert.deepEqual(events, [])
  t.mock.timers.tick(1)
  assert.deepEqual(events, ["timeout"])
  success(position(-8.05, -34.9))
  failure({ code: 1 })
  assert.deepEqual(events, ["timeout"])
})

test("manual address entry can cancel location without a later result changing the origin", (t) => {
  let success, failure
  locationEnvironment(t, (ok, fail) => { success = ok; failure = fail })
  const events = []
  const cancel = requestCurrentLocation(
    () => events.push("ready"),
    (status) => events.push(status),
  )
  cancel()
  cancel()
  success(position(-8.05, -34.9))
  failure({ code: 1 })
  t.mock.timers.tick(20000)
  assert.deepEqual(events, [])
})

test("a fresh retry is not overwritten by an older, cancelled request", (t) => {
  const callbacks = []
  locationEnvironment(t, (ok, fail) => callbacks.push({ ok, fail }))
  const events = []
  const cancel = requestCurrentLocation(
    (location) => events.push(location),
    (status) => events.push(status),
  )
  cancel()
  requestCurrentLocation(
    (location) => events.push(location),
    (status) => events.push(status),
  )
  callbacks[1].ok(position(-8.053, -34.898))
  callbacks[0].fail({ code: 1 })
  callbacks[0].ok(position(-23.55, -46.63))
  t.mock.timers.tick(20000)
  assert.equal(events.length, 1)
  assert.deepEqual(events[0].position, [-8.053, -34.898])
})

test("invalid coordinates finish as unavailable instead of leaving the request pending", (t) => {
  locationEnvironment(t, (success) => success(position(NaN, -34.9)))
  const events = []
  requestCurrentLocation(() => assert.fail("unexpected position"), (status) => events.push(status))
  t.mock.timers.tick(20000)
  assert.deepEqual(events, ["unavailable"])
})

test("native positioning requests fresh high accuracy without claiming a physical GPS provider", (t) => {
  locationEnvironment(t, (success, _failure, options) => {
    assert.equal(options.enableHighAccuracy, true)
    assert.equal(options.maximumAge, 0)
    assert.equal(options.timeout, 10000)
    success(position(-8.05, -34.9, 400))
  })
  const events = []
  requestCurrentLocation(
    (location) => events.push(location),
    (status) => events.push(status),
  )
  t.mock.timers.tick(20000)
  assert.equal(events.length, 1)
  assert.deepEqual(events[0].position, [-8.05, -34.9])
  assert.match(events[0].name, /aproximada/)
})

test("denial ends a request once, without automatic retry or a second timeout", (t) => {
  let calls = 0
  locationEnvironment(t, (_success, failure) => { calls++; failure({ code: 1 }) })
  const events = []
  requestCurrentLocation(() => assert.fail("unexpected position"), (status) => events.push(status))
  t.mock.timers.tick(20000)
  assert.equal(calls, 1)
  assert.deepEqual(events, ["denied"])
})

test("security exceptions and insecure contexts release the loading state", (t) => {
  locationEnvironment(t, () => { throw new DOMException("Blocked", "SecurityError") })
  const events = []
  requestCurrentLocation(() => assert.fail("unexpected position"), (status) => events.push(status))
  Object.defineProperty(globalThis, "isSecureContext", { configurable: true, value: false })
  requestCurrentLocation(() => assert.fail("unexpected position"), (status) => events.push(status))
  t.mock.timers.tick(20000)
  assert.deepEqual(events, ["denied", "insecure"])
})

test("a document policy block is distinguished from user denial and never triggers the native prompt", (t) => {
  let calls = 0
  locationEnvironment(t, () => { calls++ })
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "document")
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { permissionsPolicy: { allowsFeature: (feature) => {
      assert.equal(feature, "geolocation")
      return false
    } } },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "document", descriptor)
    else delete globalThis.document
  })
  assert.equal(readLocationEnvironment().policyAllowed, false)
  const failures = []
  requestCurrentLocation(() => assert.fail("unexpected position"), (failure) => failures.push(failure))
  assert.deepEqual(failures, ["policy-blocked"])
  assert.equal(calls, 0)
  assert.match(locationMessages["policy-blocked"], /site que hospeda/)
})

test("GPS positions preserve actual coordinates, even outside Recife", () => {
  assert.deepEqual(
    currentLocationFromPosition(position(-8.0555, -34.9513)).position,
    [-8.0555, -34.9513],
  )
  assert.deepEqual(
    currentLocationFromPosition(position(-23.55, -46.63)).position,
    [-23.55, -46.63],
  )
  assert.match(
    currentLocationFromPosition(position(-8.05, -34.95, 500)).name,
    /aproximada/,
  )
})

test("invalid GPS results never become a fake location", () => {
  for (const args of [
    [NaN, 1],
    [91, 0],
    [0, -181],
    [0, 0, -1],
    [0, 0, Infinity],
  ]) {
    assert.equal(currentLocationFromPosition(position(...args)), null)
  }
})

test("permission, missing position and timeout have distinct actionable messages", () => {
  assert.equal(locationFailureStatus(1), "denied")
  assert.equal(locationFailureStatus(2), "unavailable")
  assert.equal(locationFailureStatus(3), "timeout")
  assert.match(locationMessages.denied, /permissões/)
  assert.match(
    locationMessages.unavailable,
    /não informa se o GPS está desligado/,
  )
})

test("permission notifications cannot restart a pending request or an active location", () => {
  assert.equal(
    shouldRequestAfterPermissionChange("prompt", "granted", true, false),
    false,
  )
  assert.equal(
    shouldRequestAfterPermissionChange("prompt", "granted", false, true),
    false,
  )
  assert.equal(
    shouldRequestAfterPermissionChange("granted", "granted", false, false),
    false,
  )
  assert.equal(
    shouldRequestAfterPermissionChange("granted", "denied", false, true),
    false,
  )
  assert.equal(
    shouldRequestAfterPermissionChange("denied", "granted", false, false),
    true,
  )
})

test("location success and failure messages explicitly describe connection state", () => {
  assert.match(locationMessages.ready, /Localização atual ativa/)
  for (const state of ["denied", "unavailable", "timeout", "unsupported"]) {
    assert.match(locationMessages[state], /Localização não conectada/)
    assert.match(locationMessages[state], /celular.*computador/)
  }
})
test("campaign venues are separate, approximate prototype points with no fabricated live schedule", () => {
  assert(campaignVenues.some((venue) => venue.name.includes("CIn")))
  assert.equal(
    new Set(campaignVenues.map((venue) => venue.id)).size,
    campaignVenues.length,
  )
  for (const venue of campaignVenues) {
    assert.match(venue.status, /confirm/)
    assert.equal(venue.position.length, 2)
  }
})

test("new venues cite institutional records of past collections, not unverified live campaigns", () => {
  const historical = campaignVenues.filter(
    (venue) => venue.evidence === "historical",
  )
  assert(historical.some((venue) => venue.id === "unicap"))
  assert(historical.some((venue) => venue.id === "alepe-anexo-ii"))
  for (const venue of historical) {
    const source = new URL(venue.sourceUrl)
    assert.equal(source.protocol, "https:")
    assert(
      ["portal.unicap.br", "www.alepe.pe.gov.br"].includes(source.hostname),
    )
    assert.match(venue.status, /não confirmada/)
  }
})

test("donation guidance covers documents, screening and preparation without declaring eligibility", () => {
  assert.deepEqual(
    donationGuidance.map((section) => section.id),
    ["documents", "requirements", "before", "after"],
  )
  const guidance = JSON.stringify(donationGuidance)
  assert.match(guidance, /triagem/)
  assert.match(guidance, /Não suspenda medicamentos/)
  assert.match(guidance, /Documento oficial/)
})
