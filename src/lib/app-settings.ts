export const fontScales = [100, 125, 150, 200] as const
export type FontScale = typeof fontScales[number]

export type AppPreferences = {
  readAloud: boolean
  visualAlerts: boolean
  highContrast: boolean
  reducedMotion: boolean
  darkMode: boolean
  simpleMode: boolean
  lightMode: boolean
  fontScale: FontScale
}
export type BooleanPreferenceKey = Exclude<keyof AppPreferences, "fontScale">
export type UpdatePreference = <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => void

export const defaultPreferences: AppPreferences = {
  readAloud: false,
  visualAlerts: false,
  highContrast: false,
  reducedMotion: false,
  darkMode: false,
  simpleMode: false,
  lightMode: false,
  fontScale: 100,
}

export function settingsAttributes(settings: AppPreferences) {
  return {
    "data-theme": settings.darkMode ? "dark" : "light",
    "data-contrast": settings.highContrast ? "high" : "normal",
    "data-simple": String(settings.simpleMode),
    "data-light": String(settings.lightMode),
    "data-motion":
      settings.reducedMotion || settings.lightMode ? "reduce" : "normal",
    "data-visual": String(settings.visualAlerts),
    "data-font-scale": String(settings.fontScale),
    "data-audio": String(settings.readAloud),
  }
}

export function nextFontScale(current: FontScale, direction: -1 | 1): FontScale {
  return fontScales[Math.max(0, Math.min(fontScales.length - 1, fontScales.indexOf(current) + direction))]
}

export function activePreferenceCount(settings: AppPreferences) {
  return (Object.keys(defaultPreferences) as (keyof AppPreferences)[]).filter((key) => settings[key] !== defaultPreferences[key]).length
}

// Colors are applied through map-theme paint updates, without reloading sources.
export function mapPresentation(_darkMode: boolean, lightMode: boolean) {
  return {
    style: "https://tiles.openfreemap.org/styles/liberty",
    pixelRatio: lightMode ? 1 : undefined,
    fadeDuration: lightMode ? 0 : 300,
    maxTileCacheSize: lightMode ? 16 : undefined,
  }
}
