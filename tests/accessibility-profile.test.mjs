import assert from "node:assert/strict"
import { test } from "node:test"
import { initialSessionProfile, parseDonorHistory } from "../src/lib/profiles.ts"
import { mapPaintUpdates, mapPalette } from "../src/lib/map-theme.ts"
import { sheetHeights } from "../src/lib/map-sheet.ts"

const layers = [
  { id: "background", type: "background", paint: { "background-color": "#fff" } },
  { id: "water", type: "fill", "source-layer": "water", paint: { "fill-color": "#aaf" } },
  { id: "park", type: "fill", "source-layer": "park", paint: { "fill-color": "#afa" } },
  { id: "building", type: "fill", "source-layer": "building", paint: { "fill-color": "#ccc" } },
  { id: "road_minor", type: "line", "source-layer": "transportation", paint: { "line-color": "#fff", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 16, 4] } },
  { id: "road_minor_casing", type: "line", "source-layer": "transportation", paint: { "line-color": "#ddd", "line-width": 3 } },
  { id: "label_city", type: "symbol", "source-layer": "place", paint: { "text-color": "#000" } },
]
function luminance(hex) {
  const rgb = hex.replace("#", "").match(/../g).map((p) => parseInt(p, 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722
}
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05)

test("map modes preserve distinct water, parks, buildings and roads, without mutating source layers", () => {
  const copy = structuredClone(layers)
  for (const dark of [false, true]) for (const high of [false, true]) {
    const updates = Object.fromEntries(mapPaintUpdates(layers, dark, high).map((u) => [u.id, u.paint]))
    assert.notEqual(updates.water["fill-color"], updates.park["fill-color"])
    assert.notEqual(updates.building["fill-color"], updates.water["fill-color"])
    assert.notEqual(updates.road_minor["line-color"], updates.road_minor_casing["line-color"])
    assert.equal(updates.label_city["text-halo-width"], high ? 2 : 1.25)
    assert.equal(updates.road_minor["line-width"][0], "interpolate")
    assert.deepEqual(updates.road_minor["line-width"][2], ["zoom"])
  }
  assert.deepEqual(layers, copy)
})

test("cartographic text/halos retain readable contrast in soft-dark and light palettes", () => {
  for (const dark of [false, true]) {
    const colors = mapPalette(dark)
    assert(contrast(colors.label, colors.halo) >= 4.5)
    assert(contrast(colors.waterLabel, colors.water) >= 4.5)
    assert(contrast(colors.parkLabel, colors.park) >= 4.5)
    assert(contrast(colors.road, colors.casing) >= 3)
  }
  assert.notEqual(mapPalette(true).background, "#000000")
})

test("larger text expands panel snap points but respects the space reserved for navigation", () => {
  const normal = sheetHeights(390, 844, 144, 1, 200)
  const large = sheetHeights(390, 844, 144, 2, 250)
  assert.equal(large.collapsed, normal.collapsed * 2)
  assert(large.search > normal.search)
  assert(large.expanded <= 844 - 250 - 16)
})

test("donor history starts unknown instead of presenting sample donations as verified data", () => {
  assert.equal(initialSessionProfile.age, null)
  assert.equal(initialSessionProfile.activeDonor, null)
  assert.equal(initialSessionProfile.donationCount, null)
  assert.deepEqual(parseDonorHistory({ age: "", status: "unknown", donationCount: "" }), { age: null, activeDonor: null, donationCount: null })
})

test("self-declared age, active status and donation count can be edited independently", () => {
  assert.deepEqual(parseDonorHistory({ age: "32", status: "active", donationCount: "12" }), { age: 32, activeDonor: true, donationCount: 12 })
  assert.deepEqual(parseDonorHistory({ age: "0", status: "inactive", donationCount: "0" }), { age: 0, activeDonor: false, donationCount: 0 })
  assert.equal(parseDonorHistory({ age: "", status: "active", donationCount: "" }).activeDonor, true)
})

test("profile validation rejects fractional, negative, invalid or extreme numbers", () => {
  for (const age of ["-1", "121", "2.5", "abc"]) assert.throws(() => parseDonorHistory({ age, status: "active", donationCount: "0" }))
  for (const donationCount of ["-1", "10000", "1.5", "NaN"]) assert.throws(() => parseDonorHistory({ age: "30", status: "unknown", donationCount }))
  assert.throws(() => parseDonorHistory({ age: "30", status: "verified", donationCount: "3" }))
})
