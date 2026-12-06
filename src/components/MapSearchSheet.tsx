import type { ReactNode, RefObject } from "react"
import DraggableSheet from "./DraggableSheet"

export default function MapSearchSheet({
  expanded, onExpandedChange, panelRef, busy, children, peekHeight = 144, fontScale = 1, topInset = 110,
}: {
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  panelRef: RefObject<HTMLElement | null>
  busy: boolean
  children: ReactNode
  peekHeight?: number
  fontScale?: number
  topInset?: number
}) {
  return (
    <DraggableSheet
      className="map-sheet floating-search-sheet"
      label="Pesquisa de locais no mapa"
      collapsedLabel="pesquisa"
      initialSnap="search"
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      panelRef={panelRef}
      busy={busy}
      peekHeight={peekHeight}
      fontScale={fontScale}
      topInset={topInset}
    >{children}</DraggableSheet>
  )
}
