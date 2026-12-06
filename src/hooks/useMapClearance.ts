import { useEffect, useState, type RefObject } from "react"
import { readSafeAreaInsets } from "../lib/safe-area"

// The map must leave room for the real header height, including enlarged labels.
export function useMapClearance(root: RefObject<HTMLElement | null>, enabled: boolean, routing: boolean, simple: boolean, mapVisible = true) {
  const [layout, setLayout] = useState(() => {
    const { top } = readSafeAreaInsets()
    return { clearance: 200 + top, railTop: 96 + top, headerBottom: 80 + top, panelInset: 200 + top, reflow: false, horizontalZoom: simple, compactSide: false, creditSpace: 0 }
  })
  useEffect(() => {
    if (!enabled || !root.current) return
    const element = root.current
    const selector = routing ? ".route-map-header" : ".map-top"
    const update = () => {
      const header = element.querySelector<HTMLElement>(selector)
      if (!header) return
      const surface = element.getBoundingClientRect()
      const bounds = header.getBoundingClientRect()
      const { left, right } = readSafeAreaInsets()
      const short = surface.height <= 500 && surface.width > surface.height
      const safeWidth = surface.width - left - right
      // The regular simple-mode row needs room for the logo, legend,
      // location and two zoom buttons, measured within the safe width.
      const reflow = simple && (short || safeWidth < 306)
      const compactSide = short && surface.height <= 400 && safeWidth >= 500
      const horizontalZoom = simple || short
      const headerBottom = Math.ceil(bounds.bottom - surface.top)
      const railTop = simple && !reflow && !routing
        ? Math.ceil(bounds.top - surface.top)
        : headerBottom + 16
      const controls = routing && !mapVisible ? 0 : railTop + (mapVisible && !horizontalZoom ? 88 : 44)
      const clearance = Math.max(headerBottom, controls) + 16
      const credits = mapVisible ? element.querySelector(".leaflet-control-attribution") : null
      // On phones attribution sits above the sheet. Reserve its measured height
      // so expanded panels cannot push the credits onto the map controls.
      const creditSpace = surface.width < 720 && !compactSide && credits ? Math.ceil(credits.getBoundingClientRect().height) + 12 : 0
      const legend = routing ? null : element.querySelector(".map-point-legend")
      const legendTop = simple && !reflow ? headerBottom + 12 : railTop + 52
      const legendHeight = legend?.getBoundingClientRect().height ?? 0
      const overlayBottom = legendHeight && !compactSide ? Math.max(clearance, legendTop + Math.ceil(legendHeight) + 8) : clearance
      const warning = !compactSide && element.querySelector(".map-connection-status")
      const warningSpace = warning ? 72 : 0
      const panelInset = overlayBottom + (mapVisible ? creditSpace + warningSpace : compactSide ? 0 : 88)
      setLayout((current) => current.clearance === clearance && current.railTop === railTop &&
        current.headerBottom === headerBottom && current.panelInset === panelInset && current.reflow === reflow &&
        current.horizontalZoom === horizontalZoom && current.compactSide === compactSide && current.creditSpace === creditSpace
        ? current : { clearance, railTop, headerBottom, panelInset, reflow, horizontalZoom, compactSide, creditSpace })
    }
    const resize = new ResizeObserver(update)
    let observedHeader: Element | null = null
    let observedCredits: Element | null = null
    let observedLegend: Element | null = null
    let observedWarning: Element | null = null
    const observe = () => {
      const header = element.querySelector(selector)
      const credits = mapVisible ? element.querySelector(".leaflet-control-attribution") : null
      const legend = routing ? null : element.querySelector(".map-point-legend")
      observedWarning = element.querySelector(".map-connection-status")
      if (header !== observedHeader) {
        if (observedHeader) resize.unobserve(observedHeader)
        if (header) resize.observe(header)
        observedHeader = header
      }
      if (credits !== observedCredits) {
        if (observedCredits) resize.unobserve(observedCredits)
        if (credits) resize.observe(credits)
        observedCredits = credits
      }
      if (legend !== observedLegend) {
        if (observedLegend) resize.unobserve(observedLegend)
        if (legend) resize.observe(legend)
        observedLegend = legend
      }
      update()
    }
    // Lazy/StrictMode map remounts replace Leaflet controls. Rebind only when
    // an observed node disappeared; ordinary marker updates need no measuring.
    const mutation = new MutationObserver(() => {
      if (!observedHeader?.isConnected || (mapVisible && !observedCredits?.isConnected) ||
        (!routing && element.querySelector(".map-point-legend") !== observedLegend) ||
        element.querySelector(".map-connection-status") !== observedWarning) observe()
    })
    resize.observe(element)
    observe()
    mutation.observe(element, { childList: true, subtree: true })
    window.addEventListener("resize", update)
    window.visualViewport?.addEventListener("resize", update)
    return () => {
      resize.disconnect(); mutation.disconnect()
      window.removeEventListener("resize", update)
      window.visualViewport?.removeEventListener("resize", update)
    }
  }, [root, enabled, routing, simple, mapVisible])
  return layout
}
