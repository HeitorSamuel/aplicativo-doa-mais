import { useCallback, useEffect, useRef, useState } from "react"
import {
  requestCurrentLocation,
  shouldRequestAfterPermissionChange,
  type CurrentLocation,
  type LocationStatus,
} from "../lib/geolocation"

export function useCurrentLocation(enabled: boolean) {
  const [location, setLocation] = useState<CurrentLocation | null>(null)
  const [status, setStatus] = useState<LocationStatus>("idle")
  const [focusKey, setFocusKey] = useState(0)
  const started = useRef(false)
  const cancelPending = useRef<(() => void) | undefined>(undefined)
  const requesting = useRef(false)
  const hasLocation = useRef(false)
  const request = useCallback(() => {
    // Permission changes can fire during getCurrentPosition. Never start a second request.
    if (requesting.current) return
    cancelPending.current?.()
    requesting.current = true
    setStatus("requesting")
    cancelPending.current = requestCurrentLocation(
      (next) => {
        requesting.current = false
        hasLocation.current = true
        setLocation(next)
        setStatus("ready")
        setFocusKey((key) => key + 1)
      },
      (failure) => {
        requesting.current = false
        hasLocation.current = false
        setLocation(null)
        setStatus(failure)
      },
    )
  }, [])
  const cancel = useCallback(() => {
    cancelPending.current?.()
    if (requesting.current) {
      requesting.current = false
      setStatus(hasLocation.current ? "ready" : "idle")
    }
  }, [])

  useEffect(() => {
    if (!enabled) {
      cancel()
      return
    }
    if (started.current) return
    started.current = true
    // A prompt must originate from the user's click, not a background effect.
    // Automatic centering is only attempted if permission already exists.
    let disposed = false
    try {
      navigator.permissions?.query({ name: "geolocation" }).then((permission) => {
        if (!disposed && permission.state === "granted") request()
      }).catch(() => {})
    } catch { /* Browsers without Permissions API wait for the location button. */ }
    return () => { disposed = true }
  }, [enabled, request, cancel])

  useEffect(() => {
    if (!enabled || !navigator.permissions) return
    let permission: PermissionStatus | undefined
    let disposed = false
    let previous: PermissionState | undefined
    const changed = () => {
      const next = permission?.state
      if (!next || next === previous) return
      const shouldRequest = shouldRequestAfterPermissionChange(
        previous,
        next,
        requesting.current,
        hasLocation.current,
      )
      previous = next
      if (shouldRequest) request()
      if (next !== "granted") {
        cancelPending.current?.()
        requesting.current = false
        hasLocation.current = false
        setLocation(null)
        setStatus(next === "denied" ? "denied" : "idle")
      }
    }
    try {
      navigator.permissions
      .query({ name: "geolocation" })
      .then((result) => {
        if (disposed) return
        permission = result
        previous = result.state
        permission.addEventListener("change", changed)
      })
      .catch(() => {
        /* Geolocation itself is the fallback on browsers without this permission query. */
      })
    } catch {
      /* Some browsers expose permissions.query but throw synchronously. */
    }
    return () => {
      disposed = true
      permission?.removeEventListener("change", changed)
    }
  }, [enabled, request])

  useEffect(
    () => () => {
      cancelPending.current?.()
      requesting.current = false
      started.current = false
    },
    [],
  )

  return { location, status, focusKey, request, cancel }
}
