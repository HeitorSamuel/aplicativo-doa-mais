import type { SearchLocation } from "./recife"

export type LocationStatus = "idle" | "requesting" | "ready" | "denied" | "unavailable" | "timeout" | "unsupported" | "insecure" | "policy-blocked"
export type CurrentLocation = SearchLocation & { accuracy: number }
export type LocationFailureStatus = Exclude<LocationStatus, "idle" | "requesting" | "ready">

type PolicyDocument = Document & {
  permissionsPolicy?: { allowsFeature: (feature: string) => boolean }
  featurePolicy?: { allowsFeature: (feature: string) => boolean }
}
export function locationEnvironment() {
  let policyAllowed: boolean | null = null
  if (typeof document !== "undefined") {
    const policy = (document as PolicyDocument).permissionsPolicy ?? (document as PolicyDocument).featurePolicy
    try { if (policy) policyAllowed = policy.allowsFeature("geolocation") } catch { /* Not exposed by every browser. */ }
  }
  return {
    secure: !!globalThis.isSecureContext,
    supported: !!globalThis.navigator?.geolocation,
    embedded: typeof window !== "undefined" && window.self !== window.top,
    policyAllowed,
  }
}

// An embedded preview may need geolocation delegated by every ancestor.
// An app cannot relax a host policy; a direct tab can remove iframe restrictions,
// but not an origin-level policy, OS denial or insecure transport.
export const STANDALONE_LOCATION_PARAM = "doa"
/** Make's internal preview hosts are not the official fullscreen share link. */
export function canOpenStandaloneForLocation(href = window.location.href) {
  const hostname = new URL(href).hostname.replace(/\.$/, "")
  return !/(^|\.)makeproxy(?:-[a-z0-9]+)?\.figma\.site$/i.test(hostname) &&
    !/(^|[.-])figmacachedpreview\.figma\.site$/i.test(hostname)
}
export function standaloneLocationUrl(href = window.location.href) {
  const url = new URL(href)
  url.searchParams.set(STANDALONE_LOCATION_PARAM, "localizar")
  return url.toString()
}
export function wantsStandaloneLocation(href = window.location.href) {
  return new URL(href).searchParams.get(STANDALONE_LOCATION_PARAM) === "localizar"
}
export function clearStandaloneLocationFlag() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(STANDALONE_LOCATION_PARAM)) return
  url.searchParams.delete(STANDALONE_LOCATION_PARAM)
  window.history.replaceState(window.history.state, "", url)
}
/** Opens the app top-level; returns false if a sandbox or popup blocker refused it. */
export function openStandaloneForLocation() {
  if (!canOpenStandaloneForLocation()) return false
  try {
    const opened = window.open(standaloneLocationUrl(), "_blank")
    if (!opened) return false
    opened.opener = null
    return true
  } catch {
    return false
  }
}
/** True when the environment, not the person, is the likely reason for no prompt. */
export function embeddedBlocksPrompt(status: LocationStatus) {
  const environment = locationEnvironment()
  return environment.embedded && (status === "policy-blocked" || status === "denied" || status === "unsupported")
}

// One bounded request for both the map and route planner. Cancelling also ignores
// late callbacks: browsers cannot cancel an outstanding native permission prompt.
export function requestCurrentLocation(
  onSuccess: (location: CurrentLocation) => void,
  onFailure: (status: LocationFailureStatus) => void,
): () => void {
  let active = true
  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = () => {
    active = false
    clearTimeout(timer)
  }
  const fail = (status: LocationFailureStatus) => {
    if (!active) return
    cancel()
    onFailure(status)
  }
  const environment = locationEnvironment()
  if (!environment.secure || !environment.supported || environment.policyAllowed === false) {
    fail(!environment.secure ? "insecure" : !environment.supported ? "unsupported" : "policy-blocked")
    return cancel
  }
  timer = setTimeout(() => fail("timeout"), 12000)
  try {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!active) return
        const location = currentLocationFromPosition(position)
        if (!location) return fail("unavailable")
        cancel()
        onSuccess(location)
      },
      (error) => fail(locationFailureStatus(error.code)),
      // Prefer device precision. The browser controls the actual provider;
      // neither this hint nor coords.accuracy proves a physical GPS fix.
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
    )
  } catch (error) {
    fail(error instanceof DOMException && error.name === "SecurityError" ? "denied" : "unavailable")
  }
  return cancel
}

export function currentLocationFromPosition(
  position: GeolocationPosition,
): CurrentLocation | null {
  const { latitude, longitude, accuracy } = position.coords
  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    !Number.isFinite(accuracy) ||
    accuracy < 0
  )
    return null
  return {
    name: accuracy > 200 ? "Minha localização aproximada" : "Minha localização",
    position: [latitude, longitude],
    accuracy,
  }
}

export function locationFailureStatus(code: number): LocationFailureStatus {
  return code === 1 ? "denied" : code === 3 ? "timeout" : "unavailable"
}

export function shouldRequestAfterPermissionChange(
  previous: PermissionState | undefined,
  next: PermissionState,
  requesting: boolean,
  hasLocation: boolean,
) {
  return previous !== next && next === "granted" && !requesting && !hasLocation
}

export const locationMessages: Record<LocationStatus, string> = {
  idle: "Use sua localização para encontrar os centros cadastrados mais próximos.",
  requesting:
    "Obtendo sua localização… Autorize o acesso se o navegador pedir.",
  ready: "Localização atual ativa. O ponto azul indica sua posição aproximada.",
  denied:
    "Localização não conectada: o acesso está bloqueado. Clique no ícone ao lado do endereço do site (cadeado ou ajustes), altere Localização para Permitir nas permissões do site e confira se a localização do celular ou computador está ativada. Permitir notificações não libera a localização. Depois tente novamente.",
  unavailable:
    "Localização não conectada: não foi possível obter sua posição. Tente novamente ou ative a localização nas permissões do celular/computador e do navegador. O navegador não informa se o GPS está desligado.",
  timeout:
    "Localização não conectada: a consulta demorou para responder. Tente novamente ou confira as permissões de localização do celular/computador e do navegador.",
  unsupported:
    "Localização não conectada: este navegador ou contexto não oferece acesso à posição. Confira as permissões do celular/computador, tente em um navegador seguro ou digite um endereço de Recife.",
  insecure:
    "Localização não conectada: esta página não está em um contexto seguro. Abra o app em HTTPS (ou localhost para desenvolvimento). Uma permissão do celular/computador não remove a exigência de segurança do navegador.",
  "policy-blocked":
    "Localização não conectada: a política de segurança deste documento bloqueia a geolocalização. Se estiver em um iframe, o site que hospeda o app precisa autorizar geolocation. Teste uma aba direta ou a URL publicada em HTTPS; apenas mudar as permissões do celular/computador não remove esse bloqueio.",
}
