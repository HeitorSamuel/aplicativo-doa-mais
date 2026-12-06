import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react"
import { ChevronDown, ChevronUp } from "lucide-react"
import { sheetHeights, snapSheetHeight, type SheetState } from "../lib/map-sheet"
import { readSafeAreaInsets } from "../lib/safe-area"

export default function DraggableSheet({
  children, label, collapsedLabel, className = "", panelRef, expanded,
  onExpandedChange, initialSnap = "expanded", peekHeight = 154, busy = false, fontScale = 1, topInset = 110,
}: {
  children: ReactNode
  label: string
  collapsedLabel: string
  className?: string
  panelRef?: RefObject<HTMLElement | null>
  expanded?: boolean
  onExpandedChange?: (expanded: boolean) => void
  initialSnap?: SheetState
  peekHeight?: number
  busy?: boolean
  fontScale?: number
  topInset?: number
}) {
  const contentId = useId()
  const measureFont = () => fontScale * (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1)
  const [fontFactor, setFontFactor] = useState(measureFont)
  const [bottomInset, setBottomInset] = useState(() => readSafeAreaInsets().bottom)
  const viewport = () => sheetHeights(window.innerWidth, window.visualViewport?.height ?? window.innerHeight, peekHeight, fontFactor, topInset, bottomInset)
  const [snap, setSnap] = useState<SheetState>(expanded === undefined ? initialSnap : expanded ? "expanded" : "search")
  const [height, setHeight] = useState(() => viewport()[snap])
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{
    y: number
    height: number
    lastY: number
    lastTime: number
    velocity: number
    currentHeight: number
    moved: boolean
  } | null>(null)
  const suppressClick = useRef(false)
  const settle = (next: SheetState) => {
    setSnap(next)
    setHeight(viewport()[next])
    setDragging(false)
    onExpandedChange?.(next === "expanded")
  }
  useEffect(() => {
    if (!drag.current && expanded !== undefined) {
      const next = expanded ? "expanded" : "search"
      setSnap((current) => !expanded && current === "collapsed" ? current : next)
      setHeight((current) => !expanded && current <= viewport().collapsed + 1 ? current : viewport()[next])
    }
  }, [expanded])
  useEffect(() => {
    const resize = () => {
      if (drag.current) return
      setFontFactor(measureFont())
      setBottomInset(readSafeAreaInsets().bottom)
      setHeight(viewport()[snap])
    }
    resize()
    window.addEventListener("resize", resize)
    window.visualViewport?.addEventListener("resize", resize)
    return () => {
      window.removeEventListener("resize", resize)
      window.visualViewport?.removeEventListener("resize", resize)
    }
  }, [snap, peekHeight, fontScale, fontFactor, topInset, bottomInset])
  const collapsed = snap === "collapsed" && !dragging
  return (
    <section
      ref={panelRef}
      className={`draggable-sheet ${className} is-${snap}`}
      style={{ height, maxHeight: "none" }}
      data-dragging={dragging}
      aria-label={label}
      aria-busy={busy}
    >
      <div className="sheet-header">
        <button
          className="map-sheet-handle"
          aria-label={`Arrastar painel: ${label}`}
          aria-expanded={!collapsed}
          aria-controls={contentId}
          onClick={() => {
            if (!suppressClick.current && collapsed) settle(initialSnap === "expanded" ? "expanded" : "search")
            suppressClick.current = false
          }}
          onKeyDown={(event) => {
            if (["ArrowUp", "ArrowDown", "Home", "End", "Escape"].includes(event.key)) {
              event.preventDefault()
              settle(["ArrowUp", "End"].includes(event.key) ? "expanded" : "collapsed")
            }
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return
            event.preventDefault()
            drag.current = { y: event.clientY, height, lastY: event.clientY, lastTime: event.timeStamp, velocity: 0, currentHeight: height, moved: false }
            suppressClick.current = false
            setDragging(true)
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            const state = drag.current
            if (!state) return
            const limits = viewport()
            const next = Math.max(limits.collapsed, Math.min(limits.expanded, state.height + state.y - event.clientY))
            if (Math.abs(event.clientY - state.y) > 4) state.moved = true
            const elapsed = event.timeStamp - state.lastTime
            if (elapsed > 0) state.velocity = (event.clientY - state.lastY) / elapsed
            state.lastTime = event.timeStamp
            state.lastY = event.clientY
            state.currentHeight = next
            setHeight(next)
          }}
          onPointerUp={(event) => {
            const state = drag.current
            if (!state) return
            drag.current = null
            suppressClick.current = state.moved
            if (state.moved) {
              const velocity = event.timeStamp - state.lastTime > 120 ? 0 : state.velocity
              settle(snapSheetHeight(state.currentHeight, velocity, viewport()))
            } else {
              setDragging(false)
              setHeight(viewport()[snap])
            }
          }}
          onPointerCancel={() => {
            drag.current = null
            suppressClick.current = true
            setDragging(false)
            setHeight(viewport()[snap])
          }}
        >
          <span className="map-sheet-grip" aria-hidden="true" />
          <span className="map-sheet-handle-label">{collapsed ? collapsedLabel : "Arraste para ajustar"}</span>
        </button>
        <button
          className="sheet-snap-button"
          aria-label={collapsed ? `Expandir ${collapsedLabel}` : `Recolher ${collapsedLabel}`}
          onClick={() => settle(collapsed ? "expanded" : "collapsed")}
        >
          {collapsed ? <ChevronUp size={19} aria-hidden="true" /> : <ChevronDown size={19} aria-hidden="true" />}
        </button>
      </div>
      <div id={contentId} className="map-sheet-body sheet-content" hidden={collapsed}>{children}</div>
    </section>
  )
}
