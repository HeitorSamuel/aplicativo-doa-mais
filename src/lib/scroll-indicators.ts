const indicator = 'data-hide-vertical-indicator'

// These are the app's document, containers, text fields and Leaflet scrollports.
// Keep horizontal or dual-axis scrollports native: scrollbar-width is not axis-specific.
const scrollports = [
  '.app', '.modal', '.map-sheet', '.map-sheet-body', '.sheet-content', '.route-panel',
  '.center-detail', '.map-point-legend', '.light-map-card', '.map-connection-status',
  '.leaflet-control-attribution', '.leaflet-popup-scrolled', '.chat-messages',
  '.group-heading', '.group-pinned', '.group-conversation', 'textarea',
].join(', ')

export function hideVerticalIndicators(root: HTMLElement) {
  const { documentElement, body } = document
  let frame = 0
  let observed = new Set<HTMLElement>()
  const sizes = new ResizeObserver(schedule)

  function update() {
    frame = 0
    const current = new Set([documentElement, body, root, ...root.querySelectorAll<HTMLElement>(scrollports)])
    // Read layout once, then update styles. Never hide a native horizontal bar,
    // including a forced bar that currently has no overflow.
    const visibility = Array.from(current, (element) => {
      const { overflowX } = getComputedStyle(element)
      const hasHorizontalBar = overflowX === 'scroll' ||
        (!['hidden', 'clip'].includes(overflowX) && element.scrollWidth > element.clientWidth)
      return [element, !hasHorizontalBar] as const
    })
    for (const [element, hide] of visibility) element.toggleAttribute(indicator, hide)
    for (const element of current) if (!observed.has(element)) sizes.observe(element)
    for (const element of observed) if (!current.has(element)) sizes.unobserve(element)
    observed = current
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update)
  }

  const content = new MutationObserver((records) => {
    // Panning updates the map's tile/marker layers, not its scrollable popups.
    if (records.some(({ target }) => !(target instanceof Element) ||
      !target.closest('.leaflet-pane:not(.leaflet-popup-pane)'))) schedule()
  })
  content.observe(root, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'style', 'open', 'hidden'],
  })
  window.addEventListener('resize', schedule)
  root.addEventListener('load', schedule, true)
  root.addEventListener('input', schedule)
  document.fonts?.addEventListener('loadingdone', schedule)
  update()

  return () => {
    cancelAnimationFrame(frame)
    sizes.disconnect()
    content.disconnect()
    window.removeEventListener('resize', schedule)
    root.removeEventListener('load', schedule, true)
    root.removeEventListener('input', schedule)
    document.fonts?.removeEventListener('loadingdone', schedule)
    for (const element of observed) element.removeAttribute(indicator)
  }
}
