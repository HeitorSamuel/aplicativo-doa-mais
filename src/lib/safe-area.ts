export type SafeAreaInsets = { top: number; right: number; bottom: number; left: number }

export function isMakePreviewHost(hostname: string) {
  return /(?:^|\.)makeproxy(?:-[a-z0-9]+)?\.figma\.site\.?$/i.test(hostname) ||
    /(?:^|[.-])figmacachedpreview\.figma\.site\.?$/i.test(hostname)
}

export function parseSafeAreaInsets(style: Pick<CSSStyleDeclaration, "getPropertyValue">): SafeAreaInsets {
  const pixels = (value: string) => Math.max(0, parseFloat(value) || 0)
  const value = (edge: string) => {
    const computed = style.getPropertyValue(`--safe-${edge}`)
    const number = parseFloat(computed)
    if (Number.isFinite(number)) return Math.max(0, number)
    // Browsers without @property leave max() unresolved on custom properties.
    if (computed.trim().startsWith("max(")) {
      return Math.max(pixels(style.getPropertyValue(`--device-safe-${edge}`)), pixels(style.getPropertyValue(`--preview-safe-${edge}`)))
    }
    return 0
  }
  return { top: value("top"), right: value("right"), bottom: value("bottom"), left: value("left") }
}

// Read only during layout/resize, never in the pointer-move handler.
export function readSafeAreaInsets(): SafeAreaInsets {
  return parseSafeAreaInsets(getComputedStyle(document.documentElement))
}
