import { memo, useEffect, useRef, useState } from "react"
import L from "leaflet"
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet"
import { setWorkerUrl } from "maplibre-gl"
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
import {
  centers,
  INITIAL_MAP_CENTER,
  nearestCenters,
  RECIFE_BOUNDS,
  type SearchLocation,
} from "../lib/recife"
import type { DrivingRoute } from "../lib/routing"
import { mapPresentation } from "../lib/app-settings"
import type { CurrentLocation } from "../lib/geolocation"
import { campaignVenues } from "../lib/donation"
import { loadGeographicShape } from "../lib/geographic-search"
import { mapPaintUpdates } from "../lib/map-theme"
import { readSafeAreaInsets } from "../lib/safe-area"

// OpenFreeMap's public instance does not require registration or an API key.
setWorkerUrl(workerUrl)

type Props = {
  onSelect: (index: number) => void
  onDismiss: () => void
  location: SearchLocation | null
  currentLocation: CurrentLocation | null
  locationFocusKey: number
  onSelectVenue: (id: string) => void
  selected: number | null
  panelHeight: number
  resetKey: number
  routing?: boolean
  route?: DrivingRoute | null
  routeOrigin?: SearchLocation | null
  routeFitKey?: number
  darkMode?: boolean
  highContrast?: boolean
  reducedMotion?: boolean
  lightMode?: boolean
  simpleMode?: boolean
  topInset?: number
  compactSide?: boolean
}

function RecifeMap({
  onSelect,
  onDismiss,
  location,
  currentLocation,
  locationFocusKey,
  onSelectVenue,
  selected,
  panelHeight,
  resetKey,
  routing = false,
  route = null,
  routeOrigin = null,
  routeFitKey = 0,
  darkMode = false,
  highContrast = false,
  reducedMotion = false,
  lightMode = false,
  simpleMode = false,
  topInset,
  compactSide = false,
}: Props) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const markers = useRef<L.Marker[]>([])
  const locationMarker = useRef<L.Marker | null>(null)
  const callbacks = useRef({ onSelect, onDismiss, onSelectVenue })
  const sheetHeight = useRef(panelHeight)
  const [tileError, setTileError] = useState(false)
  const [mapLoading, setMapLoading] = useState(true)
  const tileErrorDismissed = useRef(false)
  const tileLayer = useRef<L.MaplibreGL | null>(null)
  const presentation = mapPresentation(darkMode, lightMode)
  const baseLayers = useRef<Parameters<typeof mapPaintUpdates>[0] | null>(null)
  const motion = useRef(reducedMotion || lightMode)
  const topPadding = useRef(topInset ?? (simpleMode ? 195 : 110))
  useEffect(() => {
    callbacks.current = { onSelect, onDismiss, onSelectVenue }
    sheetHeight.current = panelHeight
    motion.current = reducedMotion || lightMode
    topPadding.current = topInset ?? (simpleMode ? 195 : 110)
    if (motion.current) map.current?.stop()
    if (map.current) map.current.options.inertia = !motion.current
    if (map.current) {
      map.current.options.zoomAnimation = !motion.current
      map.current.options.fadeAnimation = !motion.current
      map.current.options.markerZoomAnimation = !motion.current
    }
  }, [
    onSelect,
    onDismiss,
    onSelectVenue,
    panelHeight,
    reducedMotion,
    lightMode,
    simpleMode,
    topInset,
  ])

  useEffect(() => {
    const instance = L.map(container.current!, {
      center: [...INITIAL_MAP_CENTER],
      zoom: 13,
      minZoom: 11,
      maxZoom: 18,
      maxBounds: L.latLngBounds([...RECIFE_BOUNDS[0]], [...RECIFE_BOUNDS[1]]),
      maxBoundsViscosity: 1,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: true,
      touchZoom: true,
      bounceAtZoomLimits: false,
      inertia: !motion.current,
      zoomAnimation: !motion.current,
      fadeAnimation: !motion.current,
      markerZoomAnimation: !motion.current,
    })
    map.current = instance
    tileLayer.current = maplibreGL({
      ...presentation,
      pixelRatio: lightMode ? 1 : Math.min(window.devicePixelRatio || 1, 2),
      attributionControl: false,
      interactive: false,
    }).addTo(instance)
    const renderer = tileLayer.current.getMaplibreMap()
    const onMapError = () => {
      setMapLoading(false)
      if (!tileErrorDismissed.current) setTileError(true)
    }
    const onReady = () => setMapLoading(false)
    renderer.on("error", onMapError)
    renderer.on("idle", onReady)
    L.control
      .attribution({ prefix: false, position: "bottomleft" })
      .addAttribution(
        '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
      )
      .addTo(instance)
    L.control
      .zoom({
        position: "topright",
        zoomInTitle: "Aproximar mapa",
        zoomOutTitle: "Afastar mapa",
      })
      .addTo(instance)
    markers.current = centers.map((center, index) => {
      const marker = L.marker([...center.position], {
        icon: L.divIcon({
          className: "collection-marker",
          html: '<span class="collection-marker-dot" aria-hidden="true"></span>',
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        }),
        title: `Ver ${center.name}`,
        keyboard: true,
      }).addTo(instance)
      marker.getElement()?.setAttribute("role", "button")
      marker.getElement()?.setAttribute("aria-label", `Ver ${center.name}`)
      marker.on("click", () => callbacks.current.onSelect(index))
      return marker
    })
    campaignVenues.forEach((venue) => {
      const marker = L.marker([...venue.position], {
        icon: L.divIcon({
          className: "campaign-venue-marker",
          html: '<span aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3C9 7 5.5 10.5 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.5 15 7 12 3Z"/><path d="M9 14.5a3 3 0 0 0 3 3" fill="none" stroke="#a3263e"/></svg></span>',
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        }),
        title: `${venue.name} · campanha eventual · ${venue.status}`,
        keyboard: true,
        bubblingMouseEvents: false,
      }).addTo(instance)
      marker.getElement()?.setAttribute("role", "button")
      marker
        .getElement()
        ?.setAttribute(
          "aria-label",
          `Ver local de campanha ${venue.name}: ${venue.status}`,
        )
      marker.on("click", () => callbacks.current.onSelectVenue(venue.id))
    })
    const dismiss = () => {
      if (document.activeElement instanceof HTMLInputElement)
        document.activeElement.blur()
      callbacks.current.onDismiss()
    }
    instance.on("dragstart click", dismiss)
    const observer = new ResizeObserver(() =>
      instance.invalidateSize({ pan: false }),
    )
    observer.observe(container.current!)
    return () => {
      observer.disconnect()
      renderer.off("error", onMapError)
      renderer.off("idle", onReady)
      instance.remove()
      tileLayer.current = null
      map.current = null
      markers.current = []
      locationMarker.current = null
    }
  }, [])

  useEffect(() => {
    const renderer = tileLayer.current?.getMaplibreMap()
    if (!renderer) return
    renderer.setPixelRatio(lightMode ? 1 : Math.min(window.devicePixelRatio || 1, 2))
    const apply = () => {
      if (!baseLayers.current) {
        const style = renderer.getStyle()
        if (!style?.layers?.length) return
        baseLayers.current = structuredClone(style.layers)
      }
      for (const update of mapPaintUpdates(baseLayers.current, darkMode, highContrast)) {
        if (!renderer.getLayer(update.id)) continue
        for (const [property, value] of Object.entries(update.paint)) {
          renderer.setPaintProperty(update.id, property as Parameters<typeof renderer.setPaintProperty>[1], value as Parameters<typeof renderer.setPaintProperty>[2])
        }
      }
      if (renderer.getLayer("building-3d")) renderer.setLayoutProperty("building-3d", "visibility", lightMode ? "none" : "visible")
    }
    if (baseLayers.current || renderer.isStyleLoaded()) apply()
    renderer.on("style.load", apply)
    return () => { renderer.off("style.load", apply) }
  }, [darkMode, highContrast, lightMode])

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const focused = routing || !!location || !!currentLocation
    instance.setMinZoom(focused ? 3 : 11)
    // Keep a chosen origin and its nearest center above the panel; search is Recife-only.
    instance.setMaxBounds(
      focused
        ? []
        : L.latLngBounds([...RECIFE_BOUNDS[0]], [...RECIFE_BOUNDS[1]]),
    )
  }, [routing, location, currentLocation])

  useEffect(() => {
    const instance = map.current
    if (!instance || !currentLocation) return
    const marker = L.marker([...currentLocation.position], {
      icon: L.divIcon({
        className: "current-location-marker",
        html: '<span aria-hidden="true"></span>',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
      title: `${currentLocation.name} · precisão de ${Math.round(currentLocation.accuracy)} m`,
      interactive: false,
      zIndexOffset: 500,
    }).addTo(instance)
    const accuracy = L.circle([...currentLocation.position], {
      radius: currentLocation.accuracy,
      color: "#2678c8",
      fillColor: "#2678c8",
      fillOpacity: 0.07,
      weight: 1,
      interactive: false,
    }).addTo(instance)
    return () => {
      marker.remove()
      accuracy.remove()
    }
  }, [currentLocation])

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    locationMarker.current?.remove()
    locationMarker.current = null
    const origin = routing ? routeOrigin : location
    if (!origin) return
    locationMarker.current = L.marker([...origin.position], {
      icon: L.divIcon({
        className: "searched-location-marker",
        html: '<span aria-hidden="true"></span>',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      }),
      title: origin.name,
    }).addTo(instance)
    if (routing) return
    const nearest = nearestCenters(origin.position)[0]
    const reducedMotion =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      motion.current
    const safe = readSafeAreaInsets()
    instance.fitBounds(
      L.latLngBounds([...origin.position], [...nearest.position]),
      {
        paddingTopLeft: [44 + safe.left, topPadding.current],
        paddingBottomRight: [
          44 + safe.right,
          Math.min(sheetHeight.current + 24 + safe.bottom, instance.getSize().y * 0.55),
        ],
        maxZoom: 14,
        animate: !reducedMotion,
      },
    )
  }, [location, routing, routeOrigin])

  useEffect(() => {
    const instance = map.current
    if (!instance || routing || location?.geometryId === undefined || location.precision !== "street") return
    let disposed = false
    let layer: L.GeoJSON | undefined
    loadGeographicShape(location.geometryId).then((geometry) => {
      if (!geometry || disposed) return
      const feature: GeoJSON.Feature = { type: "Feature", properties: {}, geometry }
      layer = L.geoJSON(feature, {
        interactive: false,
        style: { color: highContrast ? (darkMode ? "#ffe66d" : "#111") : "#a3263e", weight: 6, opacity: 0.75 },
      }).addTo(instance)
    }).catch(() => { /* The validated reference point still works if optional geometry cannot load. */ })
    return () => { disposed = true; layer?.remove() }
  }, [location, routing, highContrast, darkMode])

  useEffect(() => {
    const instance = map.current
    if (!instance || !route) return
    const points = route.coordinates.map((point) =>
      L.latLng(point[0], point[1]),
    )
    const layer = L.layerGroup([
      L.polyline(points, {
        color: highContrast && darkMode ? "#000000" : "#ffffff",
        weight: 9,
        opacity: 0.95,
        interactive: false,
        className: "route-halo",
      }),
      L.polyline(points, {
        color: highContrast ? (darkMode ? "#ffe66d" : "#111111") : "#cc1114",
        weight: 5,
        opacity: 1,
        interactive: false,
        className: "route-line",
      }),
      L.circleMarker(points[points.length - 1], {
        radius: 7, color: "#ffffff", weight: 3, fillColor: "#cc1114",
        fillOpacity: 1, interactive: false,
      }),
    ]).addTo(instance)
    return () => {
      layer.remove()
    }
  }, [route, routeFitKey, highContrast, darkMode])

  useEffect(() => {
    const instance = map.current
    if (!instance || !route) return
    // Wait for panel resizing to settle, so the route fits the actually free map
    // area instead of being centered under the expanded sheet.
    const timer = window.setTimeout(() => {
      const size = instance.getSize()
      const sidePanel = size.x >= 720 || compactSide
      const safe = readSafeAreaInsets()
      const panel = sidePanel ? container.current?.closest(".app")?.querySelector<HTMLElement>(".route-panel") : null
      const panelSpace = panel ? size.x - panel.offsetLeft + 24 : Math.min(450, size.x * 0.5) + safe.right
      instance.fitBounds(L.latLngBounds(route.coordinates.map(([lat, lng]) => L.latLng(lat, lng))), {
        paddingTopLeft: [40 + safe.left, topPadding.current],
        paddingBottomRight: sidePanel
          ? [panelSpace, 40 + safe.bottom]
          : [40 + safe.right, Math.min(panelHeight + 40 + safe.bottom, Math.max(40, size.y - topPadding.current - 100))],
        maxZoom: 16,
        animate: !motion.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      })
    }, 160)
    return () => window.clearTimeout(timer)
  }, [route, routeFitKey, panelHeight, topInset, compactSide])

  useEffect(() => {
    markers.current.forEach((marker, index) => {
      const active = index === selected
      marker.getElement()?.classList.toggle("is-selected", active)
      marker.getElement()?.setAttribute("aria-pressed", String(active))
      marker.setZIndexOffset(active ? 1000 : 0)
    })
  }, [selected])

  useEffect(() => {
    if (currentLocation || location || routing) return
    map.current?.setView([...INITIAL_MAP_CENTER], 13, { animate: false })
  }, [resetKey, currentLocation, location, routing])

  useEffect(() => {
    const instance = map.current
    if (!instance || !currentLocation || location || routing) return
    // Center the visible area above the sheet on the person, not a distant center.
    instance.setView(
      [...currentLocation.position],
      currentLocation.accuracy > 1500 ? 13 : 15,
      { animate: false },
    )
    instance.panBy(
      [0, Math.min(sheetHeight.current / 2, instance.getSize().y * 0.22)],
      { animate: false },
    )
  }, [currentLocation, locationFocusKey, location, routing, resetKey])

  return (
    <div
      className="map-background"
      style={
        { "--map-panel-height": `${panelHeight}px` } as React.CSSProperties
      }
    >
      <div
        className="recife-map"
        ref={container}
        role="region"
        aria-label="Mapa interativo: sua localização, hemocentros e locais de campanhas de Recife"
        aria-busy={mapLoading}
      />
      {tileError && (
        <div className="map-connection-status" role="status">
          <button className="map-error-dismiss" aria-label="Dispensar aviso do mapa" onClick={() => {
            tileErrorDismissed.current = true
            setTileError(false)
          }}>×</button>
          Não foi possível carregar o mapa agora. Verifique sua conexão e tente
          novamente.
          <button
            onClick={() => {
              setTileError(false)
              setMapLoading(true)
              tileErrorDismissed.current = false
              tileLayer.current
                ?.getMaplibreMap()
                .setStyle(presentation.style, { diff: false })
            }}
          >
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  )
}

export default memo(RecifeMap)
