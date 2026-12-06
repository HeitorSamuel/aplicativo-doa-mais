import assert from "node:assert/strict"
import { test } from "node:test"
import {
  defaultPreferences,
  mapPresentation,
  settingsAttributes,
  activePreferenceCount,
  nextFontScale,
} from "../src/lib/app-settings.ts"

test("default settings preserve the original light interface", () => {
  assert.equal(defaultPreferences.fontScale, 100)
  assert.equal(activePreferenceCount(defaultPreferences), 0)
  const attrs = settingsAttributes(defaultPreferences)
  assert.equal(attrs["data-theme"], "light")
  assert.equal(attrs["data-contrast"], "normal")
  assert.equal(attrs["data-motion"], "normal")
})

test("light mode really disables animation and selects a lower-cost map", () => {
  const attrs = settingsAttributes({ ...defaultPreferences, lightMode: true })
  assert.equal(attrs["data-motion"], "reduce")
  assert.equal(attrs["data-light"], "true")
  const map = mapPresentation(false, true)
  assert.equal(map.pixelRatio, 1)
  assert.equal(map.fadeDuration, 0)
  assert.equal(map.maxTileCacheSize, 16)
  assert(map.style.endsWith("/liberty"))
})

test("themes retain one colored map source and avoid expensive source/style reloads", () => {
  assert(mapPresentation(true, false).style.endsWith("/liberty"))
  assert(mapPresentation(true, true).style.endsWith("/liberty"))
  assert(mapPresentation(false, false).style.endsWith("/liberty"))
})

test("font size increases and decreases in bounded steps and counts only non-default changes", () => {
  assert.equal(nextFontScale(100, -1), 100)
  assert.equal(nextFontScale(100, 1), 125)
  assert.equal(nextFontScale(125, 1), 150)
  assert.equal(nextFontScale(150, 1), 200)
  assert.equal(nextFontScale(200, 1), 200)
  assert.equal(nextFontScale(200, -1), 150)
  assert.equal(settingsAttributes({ ...defaultPreferences, fontScale: 200 })["data-font-scale"], "200")
  assert.equal(activePreferenceCount({ ...defaultPreferences, fontScale: 125, darkMode: true }), 2)
})

test("accessibility settings combine instead of cancelling each other", () => {
  const attrs = settingsAttributes({
    ...defaultPreferences,
    darkMode: true,
    highContrast: true,
    simpleMode: true,
    reducedMotion: true,
    visualAlerts: true,
  })
  assert.equal(attrs["data-theme"], "dark")
  assert.equal(attrs["data-contrast"], "high")
  assert.equal(attrs["data-simple"], "true")
  assert.equal(attrs["data-motion"], "reduce")
  assert.equal(attrs["data-visual"], "true")
})
