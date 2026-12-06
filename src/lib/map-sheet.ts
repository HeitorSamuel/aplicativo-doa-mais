export type SheetState = "collapsed" | "search" | "expanded"

export function sheetHeights(width: number, height: number, peek = 154, fontFactor = 1, topInset = 110, bottomInset = 0) {
  const available = Math.max(48, height - topInset - 16 - bottomInset)
  const collapsed = Math.min(68 * fontFactor, Math.max(48, available - 44))
  const expanded = Math.max(collapsed, Math.min(height * (width >= 720 ? 0.78 : 0.72), available))
  return { collapsed, search: Math.min(peek * fontFactor, expanded), expanded }
}

export function snapSheetHeight(
  height: number,
  velocityY: number,
  heights: Record<SheetState, number>,
): SheetState {
  const projected = height - Math.max(-2, Math.min(2, velocityY)) * 120
  return (Object.keys(heights) as SheetState[]).reduce((nearest, state) =>
    Math.abs(heights[state] - projected) < Math.abs(heights[nearest] - projected) ? state : nearest, "collapsed")
}
