import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { isMakePreviewHost, parseSafeAreaInsets } from "../src/lib/safe-area.ts"
import { sheetHeights } from "../src/lib/map-sheet.ts"

test("safe-area measurements retain each edge and fractional CSS pixels", () => {
  const values = { "--safe-top": "59px", "--safe-right": "44px", "--safe-bottom": "34.5px", "--safe-left": "0px" }
  assert.deepEqual(parseSafeAreaInsets({ getPropertyValue: (name) => values[name] ?? "" }), { top: 59, right: 44, bottom: 34.5, left: 0 })
})
test("missing, invalid or negative safe-area measurements cannot produce invalid offsets", () => {
  const values = { "--safe-top": "-1px", "--safe-right": "env(unavailable)", "--safe-bottom": "", "--safe-left": "0px" }
  assert.deepEqual(parseSafeAreaInsets({ getPropertyValue: (name) => values[name] }), { top: 0, right: 0, bottom: 0, left: 0 })
})
test("unregistered CSS properties preserve the larger device or preview clearance", () => {
  const values = {
    "--safe-top": "max(70px, 64px)", "--device-safe-top": "70px", "--preview-safe-top": "64px",
    "--safe-bottom": "max(0px, 32px)", "--device-safe-bottom": "0px", "--preview-safe-bottom": "32px",
  }
  assert.deepEqual(parseSafeAreaInsets({ getPropertyValue: (name) => values[name] ?? "" }), { top: 70, right: 0, bottom: 32, left: 0 })
})
test("only internal Make preview hosts are eligible for device-frame clearance", () => {
  assert(isMakePreviewHost("app-example.makeproxy-c.figma.site"))
  assert(isMakePreviewHost("example-figmacachedpreview.figma.site"))
  assert(!isMakePreviewHost("doa.figma.site"))
  assert(!isMakePreviewHost("makeproxy-c.figma.site.example.com"))
  assert(!isMakePreviewHost("localhost"))
})
test("panels reserve the bottom safe area, without changing normal collapsed controls", () => {
  const heights = sheetHeights(390, 844, 144, 1, 260, 34)
  assert.equal(heights.collapsed, 68)
  assert.equal(heights.search, 144)
  assert(heights.expanded <= 844 - 260 - 34 - 16)
  assert.deepEqual(sheetHeights(390, 844), sheetHeights(390, 844, 154, 1, 110, 0))
})
test("short landscape panels stay within the available safe rectangle", () => {
  const available = 360 - 241 - 21 - 16
  const heights = sheetHeights(640, 360, 144, 1, 241, 21)
  assert(heights.collapsed >= 48)
  assert(heights.collapsed <= heights.search)
  assert(heights.search <= heights.expanded)
  assert(heights.expanded <= available)
})
test("viewport exposes safe insets without disabling browser zoom", () => {
  const html = readFileSync("index.html", "utf8")
  assert.match(html, /name="viewport"[^>]*viewport-fit=cover/)
  assert(!/user-scalable=no|maximum-scale=1(?:\.0)?[",\s]/.test(html))
})
