type StyleLayer = { id: string; type: string; "source-layer"?: string; paint?: object }
export type MapPaintUpdate = { id: string; paint: Record<string, unknown> }

export function mapPalette(dark: boolean, highContrast = false) {
  return dark ? {
    background: "#283642", residential: "#303f4c", water: "#294f65",
    park: "#375744", wood: "#304c3c", building: "#465766", buildingOutline: "#708390",
    road: "#d1d7d4", majorRoad: "#e6bd82", casing: highContrast ? "#111d28" : "#1d2b36",
    rail: "#9cabb5", label: "#f3f5f7", waterLabel: "#c2e4f4", parkLabel: "#d1e7c9",
    halo: "#283642", hospital: "#64444f", school: "#505440", sand: "#5b5848",
  } : {
    background: "#f7f5ef", residential: "#eee8dc", water: "#add4e6",
    park: "#cde3c5", wood: "#b2d2a5", building: "#d6d2c9", buildingOutline: "#a6aaa7",
    road: "#fffaf4", majorRoad: "#f5d28d", casing: highContrast ? "#51636e" : "#7b898d",
    rail: "#707e85", label: "#23323a", waterLabel: "#1f536c", parkLabel: "#255d35",
    halo: "#fffaf4", hospital: "#efd5dc", school: "#e4e5bd", sand: "#f1e3b9",
  }
}

// Preserve top-level zoom expressions; nesting one in "*" is invalid in MapLibre.
function scaleWidth(value: unknown, factor: number): unknown {
  if (typeof value === "number") return value * factor
  if (!Array.isArray(value)) return value
  const copy = [...value]
  if (copy[0] === "interpolate") {
    for (let index = 4; index < copy.length; index += 2) if (typeof copy[index] === "number") copy[index] *= factor
  } else if (copy[0] === "step") {
    for (let index = 2; index < copy.length; index += 2) if (typeof copy[index] === "number") copy[index] *= factor
  }
  return copy
}

// Paint only: preserve sources, filters, symbols and the identity of each feature.
export function mapPaintUpdates(layers: readonly StyleLayer[], dark: boolean, highContrast: boolean): MapPaintUpdate[] {
  const colors = mapPalette(dark, highContrast)
  const updates: MapPaintUpdate[] = []
  for (const layer of layers) {
    const source = layer["source-layer"] || ""
    const original = (layer.paint ?? {}) as Record<string, unknown>
    const paint: Record<string, unknown> = {}
    if (layer.type === "background") paint["background-color"] = colors.background
    if (layer.type === "fill") {
      if (source === "water") paint["fill-color"] = colors.water
      else if (source === "building") {
        paint["fill-color"] = colors.building
        paint["fill-outline-color"] = colors.buildingOutline
      } else if (source === "park" || /landcover_(grass|wood)|landuse_(pitch|cemetery|track)/.test(layer.id)) {
        paint["fill-color"] = layer.id.includes("wood") ? colors.wood : colors.park
        if (original["fill-outline-color"]) paint["fill-outline-color"] = colors.park
      } else if (layer.id === "landuse_residential") paint["fill-color"] = colors.residential
      else if (layer.id === "landuse_hospital") paint["fill-color"] = colors.hospital
      else if (layer.id === "landuse_school") paint["fill-color"] = colors.school
      else if (source === "aeroway") paint["fill-color"] = colors.building
      else if (layer.id === "landcover_sand") paint["fill-color"] = colors.sand
    }
    if (layer.type === "fill-extrusion" && source === "building") paint["fill-extrusion-color"] = colors.building
    if (layer.type === "line") {
      if (source === "waterway") paint["line-color"] = colors.water
      else if (source === "aeroway") paint["line-color"] = colors.road
      else if (source === "boundary") paint["line-color"] = colors.rail
      else if (source === "park") paint["line-color"] = colors.wood
      else if (source === "transportation") {
        paint["line-color"] = /rail/.test(layer.id) ? colors.rail
          : /casing/.test(layer.id) ? colors.casing
            : /motorway|trunk|primary|secondary|tertiary|_link/.test(layer.id) ? colors.majorRoad : colors.road
        if (original["line-width"] !== undefined) paint["line-width"] = scaleWidth(original["line-width"], highContrast ? 1.3 : 1.08)
      }
    }
    if (layer.type === "symbol" && original["text-color"] !== undefined) {
      paint["text-color"] = /water/.test(source) ? colors.waterLabel : source === "park" ? colors.parkLabel : colors.label
      paint["text-halo-color"] = colors.halo
      paint["text-halo-width"] = highContrast ? 2 : 1.25
    }
    if (Object.keys(paint).length) updates.push({ id: layer.id, paint })
  }
  return updates
}
