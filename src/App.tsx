import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useCallback,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type CSSProperties,
} from "react"
import {
  Building2,
  Map as MapIcon,
  MapPin,
  Droplet,
  Droplets,
  Minus,
  Plus,
  CalendarClock,
  LocateFixed,
  Settings,
  Square,
  Volume2,
  X,
  Users,
  MessageCircle,
} from "lucide-react"
import {
  defaultPreferences,
  settingsAttributes,
  type AppPreferences,
  type UpdatePreference,
} from "./lib/app-settings"
import { screenText, useScreenReader } from "./hooks/useScreenReader"
import {
  centers,
  DEFAULT_ORIGIN,
  findRecifeOrigins,
  nearestCenters,
  normalizeLocation,
  type SearchLocation,
} from "./lib/recife"
import CampaignCard from "./components/CampaignCard"
import CampaignAdministrator from "./components/CampaignAdministrator"
import { googleMapsRouteUrl, type DrivingRoute } from "./lib/routing"
import { useCurrentLocation } from "./hooks/useCurrentLocation"
import {
  clearStandaloneLocationFlag,
  embeddedBlocksPrompt,
  locationEnvironment,
  locationMessages,
  wantsStandaloneLocation,
} from "./lib/geolocation"
import StandaloneLocationButton from "./components/StandaloneLocationButton"
import { campaignVenues } from "./lib/donation"
import DonationGuidance from "./components/DonationGuidance"
import MapSearchSheet from "./components/MapSearchSheet"
import AddressAutocomplete from "./components/AddressAutocomplete"
import LocationDiagnostics from "./components/LocationDiagnostics"
import PlaceGallery from "./components/PlaceGallery"
import { placePhotos } from "./lib/place-photos"
import {
  adjustDonationCount,
  avatarFileError,
  initialSessionProfile,
  publicProfileFields,
  type SessionProfile,
} from "./lib/profiles"
import DonorHistory from "./components/DonorHistory"
import ProfileEditor from "./components/ProfileEditor"
import { AvatarPicker, ProfileAvatar } from "./components/ProfileAvatar"
import { useMapClearance } from "./hooks/useMapClearance"
import {
  appendGroupMessage,
  campaigns,
  changeJoinStatus,
  createSampleMessages,
  createSessionCampaign,
  filterCampaigns,
  participantCount,
  toggleSavedCampaign,
  type CampaignFilter,
  type Campaign,
  type GroupMessage,
  type JoinAction,
  type JoinStatus,
} from "./lib/campaigns"

const assets = `${import.meta.env.BASE_URL}assets`
const RecifeMap = lazy(() => import("./components/RecifeMap"))
const AppSettings = lazy(() => import("./components/AppSettings"))
const CampaignGroup = lazy(() => import("./components/CampaignGroup"))
const RoutePlanner = lazy(() => import("./components/RoutePlanner"))
const questions = [
  "Eu consigo marcar uma visita pelo app?",
  "O Doa+ faz parte do Hemope?",
  "O Doa+ é uma iniciativa da prefeitura de Recife?",
  "Eu consigo marcar uma visita pelo app?",
  "O Doa+ faz parte do Hemope?",
  "O Doa+ é uma iniciativa da prefeitura de Recife?",
]
const answers = [
  "Neste protótipo não é possível agendar uma visita. Consulte o hemocentro antes de ir doar.",
  "Este é um protótipo do Doa+. Não há vínculo institucional confirmado com o Hemope.",
  "Este é um protótipo. Não há vínculo confirmado com a Prefeitura do Recife.",
]
type Page = "splash" | "welcome" | "signup" | "login" | "map" | "faq" | "profile" | "community" | "campaign-group"
function Image({
  file,
  alt = "",
  className = "",
}: {
  file: string
  alt?: string
  className?: string
}) {
  return <img src={`${assets}/${file}`} alt={alt} className={className} />
}
function Logo({
  variant = "header",
}: {
  variant?: "splash" | "welcome" | "map" | "header"
}) {
  const config = {
    splash: ["f31db.svg", "1cfc6.svg", "62cbf.svg", "82788.svg", "19d79.svg"],
    welcome: ["c093f.svg", "74641.svg", "0fbb3.svg", "6a49d.svg", "75b6d.svg"],
    map: ["f6e55.svg", "d4bad.svg", "28ff1.svg", "a2d85.svg", "c31ed.svg"],
    header: ["7419b.svg", "104ef.svg", "84b64.svg", "93a44.svg", "8f9d3.svg"],
  }[variant]
  return (
    <span className={`logo logo-${variant}`} role="img" aria-label="Doa+">
      <Image file={config[0]} className="logo-cross" />
      <Image file={config[1]} className="logo-d" />
      <Image file={config[2]} className="logo-a" />
      <Image file={config[3]} className="logo-plus" />
      <Image file={config[4]} className="logo-o" />
      <span className="logo-text">doa+</span>
    </span>
  )
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current!
    const root = document.documentElement
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // Keep the background from shifting when locking a classic scrollbar.
    if (window.innerWidth > root.clientWidth) root.setAttribute("data-modal-scrollbar", "")
    dialog.showModal()
    return () => {
      dialog.close()
      root.removeAttribute("data-modal-scrollbar")
      // React removes the dialog before this cleanup; native restoration alone
      // therefore loses the opener. Do not focus a removed/hidden page control.
      if (opener?.isConnected && !opener.matches(":disabled") &&
        !opener.closest("[hidden], [inert]") && opener.getClientRects().length &&
        getComputedStyle(opener).visibility !== "hidden") {
        opener.focus({ preventScroll: true })
      }
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-heading">
        <h2 id={titleId}>{title}</h2>
        <button onClick={onClose} aria-label="Fechar">
          ×
        </button>
      </div>
      {children}
    </dialog>
  )
}
function Search({
  value,
  onChange,
  onFocus,
  onSubmit,
  onClear,
  busy = false,
  inputRef,
  simple = false,
  label,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  onFocus?: () => void
  onSubmit?: () => void
  onClear?: () => void
  busy?: boolean
  inputRef?: RefObject<HTMLInputElement | null>
  simple?: boolean
  label?: string
  placeholder?: string
}) {
  return (
    <form
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit?.()
      }}
    >
      {!onSubmit && <Image file="d337b.svg" />}
      <input
        ref={inputRef}
        aria-label={label ?? (onSubmit ? "Rua, endereço, bairro ou local em Recife" : "Pesquisar local")}
        placeholder={
          placeholder ?? (onSubmit
            ? simple
              ? "Sua rua ou um lugar de Recife"
              : "Rua, número, bairro ou lugar"
            : "Encontre pontos por perto...")
        }
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        maxLength={180}
        aria-describedby={onSubmit ? "recife-search-status" : undefined}
      />
      {onClear && value && (
        <button
          className="search-clear"
          type="button"
          onClick={onClear}
          aria-label="Limpar pesquisa"
        >
          ×
        </button>
      )}
      {onSubmit && (
        <button
          type="submit"
          className="search-submit"
          aria-label="Buscar local em Recife"
          disabled={busy}
        >
          <span>{busy ? "Buscando…" : "Buscar"}</span>
        </button>
      )}
    </form>
  )
}
export default function App() {
  const [preferences, setPreferences] = useState<AppPreferences>({
    ...defaultPreferences,
  })
  const [lightMapRequested, setLightMapRequested] = useState(false)
  const appRoot = useRef<HTMLElement>(null)
  const speech = useScreenReader(preferences.readAloud, preferences.simpleMode)
  // A tab opened from the preview to obtain location starts directly on the map.
  const [page, setPage] = useState<Page>(() =>
    wantsStandaloneLocation() ? "map" : "splash",
  )
  const [locationNoticeDismissed, setLocationNoticeDismissed] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)
  const [guidanceTopics, setGuidanceTopics] = useState<string[]>([])
  const [selectedVenue, setSelectedVenue] = useState<string | null>(null)
  const [history, setHistory] = useState<Page[]>([])
  const [expanded, setExpanded] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [routeTarget, setRouteTarget] = useState<number | null>(null)
  const mapLayout = useMapClearance(appRoot, page === "map", routeTarget !== null, preferences.simpleMode, !preferences.lightMode || lightMapRequested)
  const mapClearance = mapLayout.clearance
  const currentPosition = useCurrentLocation(page === "map" && routeTarget === null)
  const environmentBlocked = embeddedBlocksPrompt(currentPosition.status)
  const standaloneRequested = useRef(false)
  useEffect(() => {
    if (page !== "map" || standaloneRequested.current || !wantsStandaloneLocation()) return
    standaloneRequested.current = true
    clearStandaloneLocationFlag()
    setExpanded(true)
    currentPosition.request()
  }, [page, currentPosition.request])
  const [routePreview, setRoutePreview] = useState<DrivingRoute | null>(null)
  const [routeOrigin, setRouteOrigin] = useState<SearchLocation | null>(null)
  const [routeFitKey, setRouteFitKey] = useState(0)
  const [query, setQuery] = useState("")
  const [searchLocation, setSearchLocation] = useState<SearchLocation | null>(
    null,
  )
  const [searchResults, setSearchResults] = useState<SearchLocation[]>([])
  const mainSearchInput = useRef<HTMLInputElement>(null)
  const [searchError, setSearchError] = useState("")
  const [searching, setSearching] = useState(false)
  const [mapResetKey, setMapResetKey] = useState(0)
  const [panelHeight, setPanelHeight] = useState(110)
  const panel = useRef<HTMLElement>(null)
  const searchController = useRef<AbortController | null>(null)
  const searchSequence = useRef(0)
  const [profile, setProfile] = useState<SessionProfile>({ ...initialSessionProfile })
  const { name, email } = profile
  const setName = (name: string) => setProfile((current) => ({ ...current, name }))
  const setEmail = (email: string) => setProfile((current) => ({ ...current, email }))
  const avatarUrl = useRef<string | null>(null)
  // Photos stay local as object URLs; replace/remove releases the previous one.
  const changeAvatar = (file: File | null) => {
    const problem = file ? avatarFileError(file) : null
    if (problem) return problem
    const next = file ? URL.createObjectURL(file) : null
    if (avatarUrl.current) URL.revokeObjectURL(avatarUrl.current)
    avatarUrl.current = next
    setProfile((current) => ({ ...current, avatarUrl: next }))
    return null
  }
  const [signupStep, setSignupStep] = useState<1 | 2>(1)
  useEffect(() => {
    if (signupStep === 2) document.querySelector<HTMLElement>(".signup-profile h1")?.focus()
  }, [signupStep])
  const [publicProfile, setPublicProfile] = useState(true)
  const [saved, setSaved] = useState<number[]>([])
  const [savedCampaigns, setSavedCampaigns] = useState<number[]>([])
  const [campaignList, setCampaignList] = useState<Campaign[]>(() => [...campaigns])
  const nextCampaignId = useRef(Math.max(...campaigns.map((campaign) => campaign.id)) + 1)
  const [campaignFilter, setCampaignFilter] = useState<CampaignFilter>("all")
  const [memberships, setMemberships] = useState<Record<number, JoinStatus>>({})
  const [groupDrafts, setGroupDrafts] = useState<Record<number, string>>({})
  const [minimizedChatId, setMinimizedChatId] = useState<number | null>(null)
  const [campaignFormError, setCampaignFormError] = useState("")
  const [groupMessages, setGroupMessages] =
    useState<Record<number, GroupMessage[]>>(() =>
      Object.fromEntries(
        campaigns.map((campaign) => [
          campaign.id,
          createSampleMessages(campaign),
        ]),
      ),
    )
  const [openQuestion, setOpenQuestion] = useState<number | null>(null)
  const [modal, setModal] = useState<string | null>(null)
  const [activeCampaign, setActiveCampaign] = useState<Campaign | null>(null)
  const [daoMessages, setDaoMessages] = useState<string[]>([])
  const [message, setMessage] = useState("")
  const [notice, setNotice] = useState("")
  useEffect(() => {
    // Keep diagnostic help open on failure; only a real position dismisses it.
    if (currentPosition.status === "ready") {
      setModal((current) => (current === "location" ? null : current))
    }
  }, [currentPosition.status])
  useEffect(() => {
    document.documentElement.dataset.appTheme = preferences.darkMode
      ? "dark"
      : "light"
    return () => {
      delete document.documentElement.dataset.appTheme
    }
  }, [preferences.darkMode])
  useEffect(() => {
    speech.stop()
  }, [page, modal])
  const updatePreference: UpdatePreference = (key, value) => {
    setPreferences((current) => ({ ...current, [key]: value }))
    if (key === "lightMode") {
      setLightMapRequested(false)
      if (value) setExpanded(true)
    }
  }
  useEffect(() => {
    searchSequence.current++
    searchController.current?.abort()
    setSearching(false)
    setSearchError("")
    setSearchLocation(null)
    setSearchResults([])
    return () => searchController.current?.abort()
  }, [query, page])
  useEffect(() => {
    if (page !== "map" || !panel.current) return
    const observer = new ResizeObserver(([entry]) =>
      setPanelHeight(Math.round(entry.target.getBoundingClientRect().height)),
    )
    observer.observe(panel.current)
    return () => observer.disconnect()
  }, [page, routeTarget])
  useEffect(() => {
    if (page === "map") return
    setRouteTarget(null)
    setRoutePreview(null)
    setRouteOrigin(null)
  }, [page])
  const go = (next: Page) => {
    setHistory((h) => [...h, page])
    setPage(next)
    setQuery("")
    window.scrollTo(0, 0)
  }
  const back = () => {
    setPage(history.at(-1) ?? "map")
    setHistory((h) => h.slice(0, -1))
    setQuery("")
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (page !== "splash") return
    const timer = window.setTimeout(() => setPage("welcome"), 1800)
    return () => window.clearTimeout(timer)
  }, [page])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(
      () => setNotice(""),
      preferences.visualAlerts ? 8000 : 4000,
    )
    return () => window.clearTimeout(timer)
  }, [notice, preferences.visualAlerts])
  const toggle = (values: number[], value: number) =>
    values.includes(value)
      ? values.filter((v) => v !== value)
      : [...values, value]
  const selectCenter = useCallback((index: number) => {
    setLegendOpen(false)
    setSelected(index)
    setExpanded(true)
    setSelectedVenue(null)
    setModal("center-info")
    panel.current?.querySelector<HTMLElement>(".sheet-content")?.scrollTo({ top: 0 })
  }, [])
  const closeModal = useCallback(() => {
    setModal(null)
    setMessage("")
  }, [])
  const openRoute = useCallback((index: number) => {
    setLegendOpen(false)
    setRouteOrigin(
      routeTarget === null
        ? (searchLocation ?? currentPosition.location)
        : routeOrigin,
    )
    setRoutePreview(null)
    setRouteTarget(index)
    setSelected(index)
    setExpanded(false)
    closeModal()
  }, [routeTarget, routeOrigin, searchLocation, currentPosition.location, closeModal])
  const handleMapSelect = useCallback((index: number) => {
    if (routeTarget !== null) {
      if (index !== routeTarget) openRoute(index)
    } else selectCenter(index)
  }, [routeTarget, openRoute, selectCenter])
  const handleMapDismiss = useCallback(() => {
    if (routeTarget !== null) return
    setLegendOpen(false)
    setSelected(null)
    setExpanded(false)
  }, [routeTarget])
  const handleMapVenue = useCallback((id: string) => {
    if (routeTarget !== null) return
    setSelected(null)
    setSelectedVenue(id)
    setModal("venue")
  }, [routeTarget])
  const closeRoute = () => {
    setRouteTarget(null)
    setRoutePreview(null)
    setRouteOrigin(null)
    setExpanded(true)
    if (!searchLocation) setMapResetKey((key) => key + 1)
  }
  const updateMembership = (campaignId: number, action: JoinAction) => {
    setMemberships((current) => ({
      ...current,
      [campaignId]: changeJoinStatus(
        current[campaignId] ?? "not-joined",
        action,
      ),
    }))
  }
  const openCampaignGroup = (campaign: Campaign) => {
    if (memberships[campaign.id] !== "joined") return
    setActiveCampaign(campaign)
    setMinimizedChatId(null)
    setNotice("")
    closeModal()
    if (page !== "campaign-group") go("campaign-group")
  }
  const participateDirectly = (campaign: Campaign) => {
    updateMembership(campaign.id, "join")
    setActiveCampaign(campaign)
    setMinimizedChatId(null)
    setNotice("")
    closeModal()
    if (page !== "campaign-group") go("campaign-group")
  }
  const saveCampaign = (id: number) => {
    setSavedCampaigns((current) => toggleSavedCampaign(current, id, campaignList))
    if (page !== "campaign-group") setNotice(savedCampaigns.includes(id) ? "Campanha removida das salvas." : "Campanha salva. Acesse pela aba Salvas ou em Favoritos.")
  }
  const minimizeCampaignChat = () => {
    if (!activeCampaign) return
    setMinimizedChatId(activeCampaign.id)
    closeModal()
    if (history.at(-1) === "community") back()
    else {
      setPage("community")
      setQuery("")
      window.scrollTo(0, 0)
    }
  }
  const rankedCenters = nearestCenters(
    (searchLocation ?? currentPosition.location ?? DEFAULT_ORIGIN).position,
  )
  const normalizedQuery = normalizeLocation(query)
  const filteredCenters =
    searchLocation || !normalizedQuery ? rankedCenters : []
  const chooseSearchLocation = (location: SearchLocation) => {
    currentPosition.cancel()
    searchSequence.current++
    searchController.current?.abort()
    setSearching(false)
    setSearchError("")
    setSearchResults([])
    setSearchLocation(location)
    setSelected(null)
    setExpanded(true)
    mainSearchInput.current?.blur()
  }
  const submitLocationSearch = async () => {
    if (searching) return
    setExpanded(true)
    setSelected(null)
    setSearchError("")
    if (!normalizedQuery) {
      setSearchLocation(null)
      setSearchResults([])
      setMapResetKey((key) => key + 1)
      return
    }
    if (searchLocation) return
    if (normalizedQuery.length < 3) {
      setSearchError(
        "Digite pelo menos 3 letras da rua, endereço ou local de Recife.",
      )
      return
    }
    searchController.current?.abort()
    const controller = new AbortController()
    searchController.current = controller
    const sequence = ++searchSequence.current
    setSearching(true)
    setSearchResults([])
    let timedOut = false
    const timeout = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, 15000)
    try {
      const locations = await findRecifeOrigins(query, controller.signal)
      if (sequence !== searchSequence.current) return
      if (!locations.length) {
        setSearchError(
          "Local não encontrado em Recife. Confira a rua, o número ou o nome do local. A busca não inclui outras cidades.",
        )
      } else {
        setSearchResults(locations)
      }
    } catch (error) {
      if (
        sequence !== searchSequence.current ||
        (controller.signal.aborted && !timedOut)
      )
        return
      setSearchError(
        timedOut
          ? "A pesquisa demorou mais que o esperado. Verifique sua conexão e tente novamente."
          : error instanceof Error && !error.message.includes("fetch")
            ? error.message
            : "Não foi possível pesquisar. Verifique sua conexão e tente novamente.",
      )
    } finally {
      window.clearTimeout(timeout)
      if (sequence === searchSequence.current) setSearching(false)
    }
  }
  const header = (title: string) => (
    <header className="page-header">
      <button className="back" onClick={back}>
        <Image file="9130c.svg" />
        <span>Voltar</span>
      </button>
      <h1>{title}</h1>
      <button aria-label="Ir para o mapa" onClick={() => go("map")}>
        <Logo />
      </button>
    </header>
  )
  const centerRows = (items = filteredCenters) => (
    <div className="center-list">
      {items.map((center) => (
        <button
          key={center.index}
          className="center-row"
          onClick={() => {
            selectCenter(center.index)
            if (page !== "map") {
              closeModal()
              go("map")
            }
          }}
        >
          {preferences.lightMode ? (
            <span className="center-photo-placeholder">
              <Building2 size={27} aria-hidden="true" />
            </span>
          ) : (
            <Image file={center.image} alt={center.name} />
          )}
          <span className="center-text">
            <span className="center-name">
              {preferences.simpleMode
                ? ["Hemope", "Banco de Sangue Hemato", "Ihene"][center.index]
                : center.name}
            </span>
            {(searchLocation || currentPosition.location) &&
              center.index === rankedCenters[0].index && (
                <span className="nearest-label">Mais próximo deste local</span>
              )}
            <span className="center-meta">
              {center.distance}
              <Image
                file={center.stars}
                alt={center.index === 0 ? "4 de 5 estrelas" : "3 de 5 estrelas"}
              />
            </span>
          </span>
        </button>
      ))}
      {!items.length && (
        <p className="empty">
          {searching
            ? "Buscando locais em Recife..."
            : searchError ||
              "Digite uma rua, endereço ou local de Recife e toque na lupa."}
        </p>
      )}
    </div>
  )
  const center = selected === null ? null : centers[selected]
  const venue = campaignVenues.find((item) => item.id === selectedVenue)
  const joinStatus = activeCampaign
    ? (memberships[activeCampaign.id] ?? "not-joined")
    : "not-joined"
  const visibleCampaigns = filterCampaigns(campaignList, query, campaignFilter, savedCampaigns, memberships)
  const minimizedCampaign = campaignList.find((campaign) => campaign.id === minimizedChatId && memberships[campaign.id] === "joined")
  const activeParticipantCount = activeCampaign ? participantCount(activeCampaign, joinStatus) : 0
  const readingButton = preferences.readAloud && speech.supported ? (
    <button
      className={page === "map" && routeTarget !== null ? "route-audio-control" : undefined}
      data-audio-ignore
      aria-label={speech.speaking ? "Parar leitura" : "Ouvir tela"}
      title={speech.speaking ? "Parar leitura" : "Ouvir tela"}
      onClick={() => {
        if (speech.speaking) speech.stop()
        else {
          const root = document.querySelector<HTMLElement>("dialog[open]") ?? appRoot.current
          if (root) speech.read(screenText(root))
        }
      }}
    >
      {speech.speaking ? <Square size={19} aria-hidden="true" /> : <Volume2 size={21} aria-hidden="true" />}
      <span className={page === "map" && (!preferences.simpleMode || routeTarget !== null) ? "sr-only" : undefined}>{speech.speaking ? "Parar leitura" : "Ouvir tela"}</span>
    </button>
  ) : null
  const mapDemandControl = preferences.lightMode ? (
    <button className="secondary map-demand-control" onClick={() => setLightMapRequested((requested) => !requested)}>{lightMapRequested ? "Pausar mapa" : "Carregar mapa"}</button>
  ) : null

  return (
    <main
      ref={appRoot}
      className={`app page-${page}`}
      {...settingsAttributes(preferences)}
      data-map-rail-reflow={mapLayout.reflow}
      data-map-horizontal-zoom={mapLayout.horizontalZoom}
      data-map-compact-side={mapLayout.compactSide}
      style={{
        "--font-scale": preferences.fontScale / 100,
        "--map-clearance": `${mapClearance}px`,
        "--map-rail-top": `${mapLayout.railTop}px`,
        "--map-header-bottom": `${mapLayout.headerBottom}px`,
        "--map-panel-height": `${panelHeight}px`,
        "--map-credit-space": `${mapLayout.creditSpace}px`,
      } as CSSProperties}
    >
      {page !== "map" && readingButton && (
        <div className="audio-toolbar" data-audio-ignore>
          {readingButton}
          {speech.error && <p role="status">{speech.error}</p>}
        </div>
      )}
      {page === "splash" && (
        <button
          className="splash"
          aria-label="Entrar no Doa+"
          onClick={() => setPage("welcome")}
        >
          <Logo variant="splash" />
        </button>
      )}
      {(page === "welcome" || page === "signup" || page === "login") && (
        <div
          key={page}
          className={`onboarding ${page === "welcome" ? "" : "auth"}`}
        >
          <div className="onboarding-logo">
            <Logo variant="welcome" />
          </div>
          {!preferences.lightMode && (
            <Image
              file="f116f.png"
              alt="Profissional de saúde acompanhando uma doação de sangue"
              className="donation-illustration"
            />
          )}
          {page === "welcome" ? (
            <section className="welcome-copy">
              <h1>
                Seja bem vindo
                <br />
                ao Doa+
              </h1>
              <p>Encontre pontos de doação de sangue perto de você.</p>
              <button className="primary" onClick={() => go("signup")}>
                Cadastre-se
              </button>
              <button className="text-link" onClick={() => go("login")}>
                Ou entre em sua conta
              </button>
            </section>
          ) : page === "signup" && signupStep === 2 ? (
            <ProfileEditor
              variant="signup"
              className="auth-form signup-profile"
              profile={profile}
              submitLabel="Concluir cadastro"
              intro={
                <header className="signup-profile-intro">
                  <p className="signup-step">Etapa 2 de 2</p>
                  <h1 tabIndex={-1}>Complete seu perfil de doador</h1>
                  <p>Só o nome é obrigatório. O restante ajuda a acompanhar suas doações e pode ser editado depois.</p>
                </header>
              }
              footer={
                <div className="signup-profile-footer">
                  <button className="text-link" type="button" onClick={() => setSignupStep(1)}>Voltar</button>
                  <button className="text-link" type="button" onClick={() => {
                    setSignupStep(1)
                    go("map")
                    setNotice("Cadastro concluído na demonstração. Complete seu perfil quando quiser.")
                  }}>Pular por enquanto</button>
                </div>
              }
              onAvatarFile={changeAvatar}
              onAvatarRemove={() => changeAvatar(null)}
              onSave={(patch) => {
                setProfile((current) => ({ ...current, ...patch }))
                setSignupStep(1)
                go("map")
                setNotice("Cadastro concluído na demonstração. Nenhuma conta real foi criada.")
              }}
            />
          ) : (
            <form
              className="auth-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (page === "signup") {
                  setSignupStep(2)
                  return
                }
                go("map")
                setNotice(
                  "Você entrou na demonstração. Nenhuma conta real foi criada.",
                )
              }}
            >
              {page === "signup" && <p className="signup-step">Etapa 1 de 2</p>}
              <h1>
                {page === "signup" ? "Cadastre-se" : "Entre em sua conta"}
              </h1>
              <label className="auth-input">
                <Image file="4fffd.svg" />
                <input
                  type="email"
                  aria-label="E-mail"
                  placeholder="Digite seu E-mail"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </label>
              <label className="auth-input">
                <Image file="cc2ab.svg" />
                <input
                  type="password"
                  aria-label="Senha"
                  placeholder="Digite sua senha"
                  required
                  minLength={6}
                  autoComplete={
                    page === "signup" ? "new-password" : "current-password"
                  }
                />
              </label>
              <button className="primary" type="submit">
                Próximo
              </button>
              <button
                className="text-link"
                type="button"
                onClick={() => {
                  setSignupStep(1)
                  go(page === "signup" ? "login" : "signup")
                }}
              >
                {page === "signup" ? "Ou entre em sua conta" : "Ou cadastre-se"}
              </button>
            </form>
          )}
        </div>
      )}
      {page === "map" && (
        <>
          {!preferences.lightMode || lightMapRequested ? (
            <Suspense
              fallback={
                <div className="map-loading" role="status">
                  Carregando mapa de Recife...
                </div>
              }
            >
              <RecifeMap
                onSelect={handleMapSelect}
                onDismiss={handleMapDismiss}
                location={searchLocation}
                currentLocation={currentPosition.location}
                locationFocusKey={currentPosition.focusKey}
                onSelectVenue={handleMapVenue}
                selected={selected}
                panelHeight={panelHeight}
                resetKey={mapResetKey}
                routing={routeTarget !== null}
                route={routePreview}
                routeOrigin={routeOrigin}
                routeFitKey={routeFitKey}
                darkMode={preferences.darkMode}
                highContrast={preferences.highContrast}
                reducedMotion={preferences.reducedMotion}
                lightMode={preferences.lightMode}
                simpleMode={preferences.simpleMode}
                topInset={mapClearance}
                compactSide={mapLayout.compactSide}
              />
            </Suspense>
          ) : (
            <div
              className="light-map"
              role="region"
              aria-label="Mapa sob demanda"
            >
              <div className="light-map-card" tabIndex={0} role="region" aria-labelledby="light-map-title">
                <MapIcon size={30} strokeWidth={1.5} aria-hidden="true" />
                <h2 id="light-map-title">Modo leve ativo</h2>
                <p>
                  {routeTarget !== null
                    ? "As instruções da rota estão abaixo. Use Carregar mapa no painel para ver o caminho."
                    : "A busca e a lista de centros continuam funcionando. Use Carregar mapa no painel de pesquisa quando quiser."}
                </p>
              </div>
            </div>
          )}
          {routeTarget === null && (
            <div className="map-top">
              <button
                aria-label="Voltar ao mapa inicial"
                onClick={() => {
                  setSelected(null)
                  setExpanded(false)
                  setQuery("")
                  setMapResetKey((key) => key + 1)
                }}
              >
                <Logo variant="map" />
              </button>
              <nav className="map-nav" aria-label="Navegação principal">
                <button aria-label="Comunidade" onClick={() => go("community")}>
                  <Image file="03b55.svg" />
                  {preferences.simpleMode && <span>Campanhas</span>}
                </button>
                <button aria-label="Dúvidas" onClick={() => go("faq")}>
                  <Image file="42b72.svg" />
                  {preferences.simpleMode && <span>Ajuda</span>}
                </button>
                <button aria-label="Meu perfil" onClick={() => go("profile")}>
                  <ProfileAvatar src={profile.avatarUrl} name={name} className="nav-avatar" />
                  {preferences.simpleMode && <span>Meu perfil</span>}
                </button>
                <button
                  aria-label="Configurações do app"
                  onClick={() => setModal("settings")}
                >
                  <Settings size={23} strokeWidth={1.8} aria-hidden="true" />
                  {preferences.simpleMode && <span>Ajustes</span>}
                </button>
                {readingButton}
              </nav>
            </div>
          )}
          {routeTarget === null && (
            <div className="map-location-controls">
              <button
                className="locate-me"
                aria-label="Centralizar na minha localização"
                disabled={currentPosition.status === "requesting"}
                onClick={() => {
                  setQuery("")
                  setSearchLocation(null)
                  setSelected(null)
                  setLocationNoticeDismissed(false)
                  setExpanded(true)
                  const environment = locationEnvironment()
                  // Report a host policy block in-app. Opening the technical
                  // preview URL automatically may navigate to an auth error.
                  currentPosition.request()
                  if (environment.embedded && environment.policyAllowed === false) {
                    setModal("location")
                  }
                }}
              >
                <LocateFixed size={22} aria-hidden="true" />
              </button>
              <button
                className="map-legend-toggle"
                aria-label="Legenda do mapa"
                aria-expanded={legendOpen}
                aria-controls="map-symbol-legend"
                onClick={() => {
                  if (!legendOpen) setExpanded(false)
                  setLegendOpen((open) => !open)
                }}
              >
                <MapIcon size={20} aria-hidden="true" />
              </button>
              {legendOpen && <div id="map-symbol-legend" className="map-point-legend" role="group" aria-label="Símbolos do mapa">
                <button className="map-legend-close" aria-label="Fechar legenda" onClick={() => setLegendOpen(false)}><X size={16} aria-hidden="true" /></button>
                <span>
                  <span className="legend-center" />
                  Centro de coleta
                </span>
                <span>
                  <Droplet size={16} aria-hidden="true" />
                  Campanha eventual
                </span>
              </div>}
            </div>
          )}
          {routeTarget !== null ? (
            <Suspense fallback={<div className="route-module-loading" role="status">Carregando o planejador de rotas…</div>}>
            <RoutePlanner
              key={routeTarget}
              destination={centers[routeTarget]}
              initialOrigin={routeOrigin}
              route={routePreview}
              panelRef={panel}
              onPreview={(route, origin) => {
                setRoutePreview(route)
                setRouteOrigin(origin)
              }}
              onClose={closeRoute}
              onRefit={() => setRouteFitKey((key) => key + 1)}
              onDestinationChange={() => setSelected(null)}
              fontScale={preferences.fontScale / 100}
              topInset={mapLayout.panelInset}
              audioControl={readingButton}
              audioError={preferences.readAloud ? speech.error : undefined}
              mapControl={mapDemandControl}
            />
            </Suspense>
          ) : (
            <MapSearchSheet
              panelRef={panel}
              expanded={expanded}
              onExpandedChange={setExpanded}
              busy={searching}
              peekHeight={preferences.simpleMode ? 180 : 144}
              fontScale={preferences.fontScale / 100}
              topInset={mapLayout.panelInset}
            >
              {mapDemandControl}
              {preferences.readAloud && speech.error && <p className="audio-inline-error" role="status">{speech.error}</p>}
              {center ? (
                <div className="simple-center">
                  {!preferences.lightMode && <Image file={center.image} alt={center.name} className="selected-place-photo" />}
                  <h2>
                    {["Hemope", "Banco de Sangue Hemato", "Ihene"][selected!]}
                  </h2>
                  <p>{center.address}</p>
                  <button
                    className="secondary"
                    onClick={() => setModal("center-info")}
                  >
                    O que levar e como se preparar
                  </button>
                  <button
                    className="primary"
                    onClick={() => openRoute(selected!)}
                  >
                    Como chegar
                  </button>
                  <button
                    className="secondary"
                    aria-pressed={saved.includes(selected!)}
                    onClick={() =>
                      setSaved((current) => toggle(current, selected!))
                    }
                  >
                    {saved.includes(selected!)
                      ? "Salvo nos favoritos"
                      : "Salvar este local"}
                  </button>
                  <button
                    className="simple-return"
                    onClick={() => {
                      setSelected(null)
                      if (panel.current) panel.current.scrollTop = 0
                    }}
                  >
                    Voltar à busca
                  </button>
                </div>
              ) : (
                <>
                  <AddressAutocomplete
                    inputRef={mainSearchInput}
                    query={query}
                    label="Rua, endereço, bairro ou local em Recife"
                    placeholder="Rua, bairro, praça ou estabelecimento"
                    active={!searchLocation}
                    externalResults={searchResults}
                    onSelect={chooseSearchLocation}
                    onChange={(value) => {
                      setQuery(value)
                      setSelected(null)
                    }}
                    onFocus={() => {
                      setExpanded(true)
                    }}
                    onSubmit={submitLocationSearch}
                    onClear={() => {
                      setQuery("")
                      setSelected(null)
                      setMapResetKey((key) => key + 1)
                    }}
                    busy={searching}
                  />
                  <p
                    id="recife-search-status"
                    hidden={!searchError && !searching && !searchLocation}
                    className={`location-search-status ${
                      searchError ? "has-error" : ""
                    }`}
                    role="status"
                  >
                    {searching
                      ? "Buscando locais em Recife..."
                      : searchError ||
                        (searchLocation
                          ? "Ponto de partida definido · distâncias em linha reta"
                          : expanded
                            ? "Escolha uma sugestão ou envie um endereço completo. Ex.: Rua do Príncipe, 526."
                            : preferences.simpleMode
                              ? "Digite sua rua ou um lugar. Depois toque em Buscar."
                              : "Informe seu ponto de partida em Recife.")}
                  </p>
                  {expanded && !locationNoticeDismissed && !searchLocation && !normalizedQuery && (
                    <div className={`map-location-summary location-${currentPosition.status}`}>
                      <LocateFixed size={18} aria-hidden="true" />
                      <div>
                        <p role="status">
                          <strong>
                            {currentPosition.location
                              ? "Localização atual ativa"
                              : currentPosition.status === "requesting"
                                ? "Obtendo localização atual…"
                                : currentPosition.status === "idle"
                                  ? "Use um endereço ou sua localização"
                                  : environmentBlocked
                                    ? "Localização indisponível neste quadro"
                                    : currentPosition.status === "insecure"
                                      ? "Localização exige conexão segura"
                                      : currentPosition.status === "denied"
                                        ? "Localização bloqueada neste navegador"
                                        : "Localização não conectada"}
                          </strong>
                          <small>
                            {currentPosition.location
                              ? `Posição aproximada · precisão de cerca de ${Math.round(currentPosition.location.accuracy)} m`
                              : currentPosition.status === "requesting"
                                ? "Você pode digitar um endereço sem esperar."
                                : currentPosition.status === "idle"
                                  ? "A busca funciona sem acesso à localização."
                                  : environmentBlocked
                                    ? "Veja as opções de permissão ou continue pela busca de endereços."
                                    : currentPosition.status === "denied"
                                      ? "Você pode liberar Localização nas permissões do site ou usar a busca."
                                      : "Continue pela busca ou consulte as permissões de localização."}
                          </small>
                        </p>
                        {!currentPosition.location && <details className="location-status-options">
                        <summary>Opções de localização</summary>
                        {environmentBlocked && <StandaloneLocationButton />}
                        <div className="location-status-actions">
                          {!currentPosition.location && currentPosition.status !== "requesting" && !environmentBlocked && (
                            <button onClick={currentPosition.request}>Tentar localização</button>
                          )}
                          {!currentPosition.location && (
                            <button onClick={() => {
                              currentPosition.cancel()
                              setLocationNoticeDismissed(true)
                              setExpanded(true)
                              mainSearchInput.current?.focus()
                            }}>Digitar endereço</button>
                          )}
                          {!currentPosition.location && currentPosition.status !== "requesting" && (
                            <button onClick={() => setModal("location")}>Ver permissões</button>
                          )}
                        </div>
                        </details>}
                      </div>
                      <button className="location-status-dismiss" aria-label="Dispensar aviso de localização" onClick={() => {
                        setLocationNoticeDismissed(true)
                      }}>
                        <X size={18} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {expanded && (
                    <>
                      {searchLocation && (
                        <div className="map-origin-summary">
                          <MapPin size={18} aria-hidden="true" />
                          <div>
                            <small>
                              {preferences.simpleMode
                                ? "Você está aqui"
                                : "Seu ponto de partida"}
                            </small>
                            <strong>{searchLocation.name}</strong>
                            {searchLocation.address && (
                              <p>{searchLocation.address}</p>
                            )}
                            {(searchLocation.precision === "street" ||
                              searchLocation.precision === "neighborhood") && (
                              <p>
                                Localização aproximada; confira o ponto no mapa.
                              </p>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              setSearchLocation(null)
                              setSelected(null)
                              mainSearchInput.current?.focus()
                              mainSearchInput.current?.select()
                            }}
                          >
                            Alterar
                          </button>
                        </div>
                      )}
                      {(searchLocation || !normalizedQuery) && (
                        <h2>
                          {searchLocation
                            ? preferences.simpleMode
                              ? "Onde doar sangue"
                              : "Centros mais próximos"
                            : currentPosition.location
                              ? "Perto de você"
                              : "Centros em Recife"}
                        </h2>
                      )}
                      {searchLocation && (
                        <p className="distance-reference">
                          Entre os centros cadastrados · distância em linha reta
                        </p>
                      )}
                      {!searchLocation && filteredCenters.length > 0 && (
                        <p className="distance-reference">
                          Referência:{" "}
                          {(currentPosition.location ?? DEFAULT_ORIGIN).name} ·
                          distâncias em linha reta até os centros cadastrados de
                          Recife
                        </p>
                      )}
                      {!searching &&
                        !searchError &&
                        !searchResults.length &&
                        centerRows()}
                      {!normalizedQuery && (
                        <section
                          className="campaign-venues-list"
                          aria-label="Locais de campanhas eventuais"
                        >
                          <h3>Campanhas fora dos hemocentros</h3>
                          <p>
                            Registros de campanhas anteriores e pontos
                            ilustrativos. Sem agenda atual confirmada.
                          </p>
                          {campaignVenues.map((item) => (
                            <button
                              key={item.id}
                              onClick={() => {
                                setSelectedVenue(item.id)
                                setModal("venue")
                              }}
                            >
                              {!preferences.lightMode && (
                                <img className="venue-thumbnail" src={placePhotos[item.galleryId]?.[0]?.src} alt={`Referência visual de ${item.name}`} loading="lazy" />
                              )}
                              <Droplet size={20} aria-hidden="true" />
                              <span>
                                <strong>{item.name}</strong>
                                <small>{item.status}</small>
                              </span>
                              <CalendarClock size={18} aria-hidden="true" />
                            </button>
                          ))}
                        </section>
                      )}
                      {searchResults.length > 0 && (
                        <p className="map-search-privacy">
                          Busca restrita a Recife. A consulta é enviada ao
                          Nominatim; nenhum cálculo de rota é iniciado até você
                          confirmar.
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
            </MapSearchSheet>
          )}
        </>
      )}
      {page === "faq" && (
        <>
          {header("Dúvidas")}
          <div className="faq-content">
            <h2>
              Perguntas
              <br />
              frequentes
            </h2>
            <p className="subtitle">
              Encontre as respostas para dúvidas frequentes.
            </p>
            <section className="faq-list">
              {questions.map((question, i) => (
                <div className="faq-item" key={i}>
                  <button
                    aria-expanded={openQuestion === i}
                    onClick={() =>
                      setOpenQuestion(openQuestion === i ? null : i)
                    }
                  >
                    <Image file="3616a.svg" />
                    <span>{question}</span>
                  </button>
                  {openQuestion === i && <p>{answers[i % 3]}</p>}
                </div>
              ))}
            </section>
            <button className="dao-card" onClick={() => setModal("dao")}>
              <Image file="f609a.svg" />
              <span>Não encontrou sua dívida? Fale com o Dao.</span>
            </button>
          </div>
        </>
      )}
      {page === "profile" && (
        <>
          {header("Perfil")}
          <section className="profile-summary">
            <button
              className="profile-avatar-button"
              aria-label="Ver meu perfil público"
              onClick={() => setModal("public-profile")}
            >
              <ProfileAvatar src={profile.avatarUrl} name={name} className="profile-avatar" />
            </button>
            <AvatarPicker src={profile.avatarUrl} name={name} preview={false} onFile={changeAvatar} onRemove={() => changeAvatar(null)} />
            <h2>{name}</h2>
            {profile.neighborhood && <p className="profile-place">{profile.neighborhood}</p>}
            {profile.bio && <p className="profile-bio">{profile.bio}</p>}
            <p className="muted">Perfil de demonstração nesta sessão.</p>
            <div className="profile-highlights">
              <button type="button" className="profile-highlight blood-type-highlight" onClick={() => setModal("personal")}
                aria-label={profile.bloodType ? `Tipo sanguíneo ${profile.bloodType}. Editar` : "Informar tipo sanguíneo"}>
                <span className="profile-highlight-label"><Droplets size={18} aria-hidden="true" /> Tipo sanguíneo</span>
                <strong className={profile.bloodType ? "" : "is-empty"}>{profile.bloodType ?? "Informar"}</strong>
                <small>{publicProfile && profile.publicFields.includes("bloodType") ? "Visível no perfil público" : "Privado"}</small>
              </button>
              <div className="profile-highlight donation-counter" role="group" aria-labelledby="donation-counter-label">
                <span className="profile-highlight-label" id="donation-counter-label"><Droplet size={18} aria-hidden="true" /> Doações</span>
                <div className="donation-counter-controls">
                  <button type="button" aria-label="Diminuir quantidade de doações" disabled={!profile.donationCount}
                    onClick={() => setProfile((current) => adjustDonationCount(current, -1))}>
                    <Minus size={18} aria-hidden="true" />
                  </button>
                  <strong aria-live="polite">{profile.donationCount === null ? "—" : profile.donationCount.toLocaleString("pt-BR")}</strong>
                  <button type="button" aria-label="Aumentar quantidade de doações" disabled={(profile.donationCount ?? 0) >= 9999}
                    onClick={() => setProfile((current) => adjustDonationCount(current, 1))}>
                    <Plus size={18} aria-hidden="true" />
                  </button>
                </div>
                <small>{profile.donationCount === null ? "Não informadas" : "Autodeclaradas"}</small>
              </div>
            </div>
            <DonorHistory profile={profile} />
            <button className="secondary edit-donor-history" onClick={() => setModal("personal")}>Editar histórico do doador</button>
          </section>
          <div className="profile-menu">
            {[
              "Configurações de Conta",
              "Preferências",
              "Favoritos",
              "Informações Pessoais",
            ].map((label, i) => (
              <button
                key={label}
                onClick={() => {
                  setModal(["account", "preferences", "favorites", "personal"][i])
                }}
              >
                <span>{label}</span>
                <Image file="fd121.svg" />
              </button>
            ))}
          </div>
        </>
      )}
      {page === "community" && (
        <>
          {header("Comunidade")}
          <div className="community-content">
            <Search value={query} onChange={setQuery} onClear={() => setQuery("")} label="Pesquisar campanhas" placeholder="Buscar campanhas por nome ou local" />
            <button
              className="community-map"
              aria-label="Explorar pontos de coleta no mapa"
              onClick={() => go("map")}
            >
              {preferences.lightMode ? (
                <span className="light-community-map">
                  <MapIcon size={24} aria-hidden="true" />
                  Ver pontos de coleta no mapa
                </span>
              ) : (
                <Image file="61838.png" alt="Mapa da comunidade em Recife" />
              )}
            </button>
            <div className="community-heading">
              <h2>Campanhas</h2>
              <button
                className="new-campaign"
                onClick={() => {
                  setCampaignFormError("")
                  setModal("new-campaign")
                }}
              >
                Iniciar campanha
              </button>
            </div>
            <p className="campaign-session-note">
              Demonstração nesta sessão. Publicar, participar e conversar não envia dados a outras pessoas.
            </p>
            <nav className="campaign-filters" aria-label="Filtrar campanhas">
              {([
                ["all", "Todas"],
                ["saved", `Salvas (${savedCampaigns.length})`],
                ["joined", `Participando (${campaignList.filter((campaign) => memberships[campaign.id] === "joined").length})`],
              ] as const).map(([filter, label]) => (
                <button key={filter} aria-pressed={campaignFilter === filter} onClick={() => setCampaignFilter(filter)}>{label}</button>
              ))}
            </nav>
            {minimizedCampaign && (
              <aside className="minimized-campaign-chat" aria-label="Chat minimizado">
                <div>
                  <strong>{minimizedCampaign.name}</strong>
                  <p>Mensagens e rascunho mantidos nesta sessão.</p>
                </div>
                <button className="primary" onClick={() => openCampaignGroup(minimizedCampaign)}>
                  <MessageCircle size={18} aria-hidden="true" /> Reabrir chat
                </button>
                <button className="minimized-chat-dismiss" aria-label="Dispensar atalho do chat" onClick={() => setMinimizedChatId(null)}><X size={17} aria-hidden="true" /></button>
              </aside>
            )}
            <div className="campaign-grid">
              {visibleCampaigns.map((campaign) => (
                <CampaignCard
                  key={campaign.id}
                  campaign={campaign}
                  membership={memberships[campaign.id] ?? "not-joined"}
                  saved={savedCampaigns.includes(campaign.id)}
                  lightMode={preferences.lightMode}
                  onDetails={() => { setActiveCampaign(campaign); setModal("campaign") }}
                  onParticipate={() => participateDirectly(campaign)}
                  onOpenChat={() => openCampaignGroup(campaign)}
                  onSave={() => saveCampaign(campaign.id)}
                />
              ))}
            </div>
            {!visibleCampaigns.length && (
              <p className="empty" role="status">
                {query ? "Nenhuma campanha corresponde à busca neste filtro." : campaignFilter === "saved" ? "Nenhuma campanha salva. Use Salvar no cartão ou nos detalhes." : campaignFilter === "joined" ? "Você ainda não participa de uma campanha. Escolha Participar diretamente." : "Nenhuma campanha disponível."}
              </p>
            )}
          </div>
        </>
      )}
      {page === "campaign-group" &&
        activeCampaign &&
        joinStatus === "joined" && (
          <Suspense fallback={<p className="module-loading" role="status">Carregando conversa…</p>}>
          <CampaignGroup
            key={activeCampaign.id}
            lightMode={preferences.lightMode}
            campaign={activeCampaign}
            messages={groupMessages[activeCampaign.id] ?? []}
            draft={groupDrafts[activeCampaign.id] ?? ""}
            onDraftChange={(draft) => setGroupDrafts((current) => ({ ...current, [activeCampaign.id]: draft }))}
            onMinimize={minimizeCampaignChat}
            saved={savedCampaigns.includes(activeCampaign.id)}
            onSave={() => saveCampaign(activeCampaign.id)}
            onBack={back}
            onOrganizerProfile={() => setModal("organizer-profile")}
            onLeave={() => setModal("leave-campaign")}
            onSend={(text) => {
              const campaignId = activeCampaign.id
              setGroupMessages((current) => ({
                ...current,
                [campaignId]: appendGroupMessage(
                  current[campaignId] ?? [],
                  memberships[campaignId] ?? "not-joined",
                  {
                    id: crypto.randomUUID(),
                    author: name,
                    role: "self",
                    text,
                    time: new Date().toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                  },
                ),
              }))
            }}
          />
          </Suspense>
        )}

      {modal && (
        <Modal
          title={
            ({
              "center-info": center?.name,
              venue: venue?.name,
              location: "Ative sua localização",
              dao: "Fale com o Dao",
              account: "Configurações de Conta",
              preferences: "Preferências",
              favorites: "Favoritos",
              personal: "Informações Pessoais",
              "public-profile": "Perfil público",
              campaign: activeCampaign?.name,
              "new-campaign": "Iniciar campanha",
              "leave-campaign": "Sair do grupo?",
              "organizer-profile": "Administração da campanha",
              settings: "Configurações",
            } as Record<string, string | undefined>)[modal] ?? ""
          }
          onClose={closeModal}
        >
          {modal === "location" && (
            <div className="dialog-content location-permission">
              <span className="location-permission-icon">
                <LocateFixed size={30} aria-hidden="true" />
              </span>
              <h3>Encontre pontos perto de você</h3>
              <p role="status">{locationMessages[currentPosition.status]}</p>
              {locationEnvironment().embedded && (
                <>
                  <p>
                    O Doa+ está aberto dentro de um iframe. Se a política deste quadro
                    bloquear geolocalização, o navegador não pode pedir permissão aqui.
                    Para testar fora dele, use uma aba direta em um endereço autorizado.
                  </p>
                  <StandaloneLocationButton />
                </>
              )}
              <LocationDiagnostics status={currentPosition.status} />
              <p className="muted">
                O Doa+ não consegue ativar o GPS nem mudar permissões por você.
                Sua posição é usada somente nesta sessão para o mapa e as
                distâncias, sem rastreamento contínuo. O provedor do mapa recebe
                a área exibida; abrir uma rota em outro serviço compartilha a
                origem com esse serviço.
              </p>
              <button
                className="primary"
                disabled={currentPosition.status === "requesting"}
                onClick={() => {
                  closeModal()
                  currentPosition.request()
                }}
              >
                {currentPosition.status === "requesting"
                  ? "Obtendo localização…"
                  : "Permitir / tentar novamente"}
              </button>
              <button
                className="secondary"
                onClick={() => {
                  closeModal()
                  currentPosition.cancel()
                  setLocationNoticeDismissed(true)
                  setExpanded(true)
                  window.setTimeout(() => mainSearchInput.current?.focus(), 0)
                }}
              >
                Digitar endereço de Recife
              </button>
              <button className="text-link" onClick={closeModal}>
                Continuar sem localização
              </button>
            </div>
          )}
          {modal === "venue" && venue && (
            <div className="dialog-content">
              <PlaceGallery galleryId={venue.galleryId} name={venue.name} light={preferences.lightMode} />
              <div className="venue-intro">
                <Droplet size={30} aria-hidden="true" />
                <span>
                  Campanha eventual ·{" "}
                  {venue.evidence === "historical"
                    ? "registro histórico"
                    : "ponto ilustrativo"}
                </span>
              </div>
              <p>{venue.address}</p>
              <p>{venue.description}</p>
              <div className="venue-schedule">
                <CalendarClock size={22} aria-hidden="true" />
                <div>
                  <strong>{venue.status}</strong>
                  <p>
                    Nenhuma campanha em andamento ou próxima data foi confirmada
                    neste protótipo. Não vá ao local para doar sem confirmação
                    oficial.
                  </p>
                </div>
              </div>
              <p className="muted">
                Posição aproximada do local, não da entrada de uma coleta. Este
                marcador não indica atendimento atual nem parceria com o Doa+.
              </p>
              <a
                className="secondary"
                href={venue.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                {venue.sourceLabel}
              </a>
              <DonationGuidance topics={guidanceTopics} onTopicsChange={setGuidanceTopics} />
              <button
                className="primary"
                onClick={() => {
                  closeModal()
                  setExpanded(true)
                }}
              >
                Ver centros de coleta cadastrados
              </button>
            </div>
          )}
          {modal === "settings" && (
            <Suspense fallback={<p role="status">Carregando configurações…</p>}>
            <AppSettings
              preferences={preferences}
              onChange={updatePreference}
              onReset={() => {
                setPreferences({ ...defaultPreferences })
                setLightMapRequested(false)
                setNotice("Configurações restauradas.")
              }}
              onClose={closeModal}
              voiceSupported={speech.supported}
              speaking={speech.speaking}
              speechError={speech.error}
              onRead={() =>
                speech.read(
                  "Você está no Doa Mais. Aqui você pode encontrar um local para doar sangue, pedir uma rota e participar de campanhas. As opções de acessibilidade são aplicadas na hora.",
                )
              }
              onStop={speech.stop}
            />
            </Suspense>
          )}
          {modal === "center-info" && center && (
            <div className="dialog-content">
              <PlaceGallery galleryId={center.galleryId} name={center.name} light={preferences.lightMode} />
              <h3>{center.name}</h3>
              <p>{center.address}</p>
              <h3>Horários de funcionamento</h3>
              <p>
                Os horários não foram informados neste protótipo. Confirme
                diretamente com o hemocentro antes da visita.
              </p>
              <DonationGuidance centerId={center.galleryId} topics={guidanceTopics} onTopicsChange={setGuidanceTopics} />
              <p className="muted">
                Distâncias aproximadas em linha reta a partir de{" "}
                {
                  (searchLocation ?? currentPosition.location ?? DEFAULT_ORIGIN)
                    .name
                }
                . O trajeto real pode ser maior.
              </p>
              <button className="primary" onClick={() => openRoute(selected!)}>
                Ver rota no app
              </button>
              <a
                className="secondary"
                href={googleMapsRouteUrl(
                  center.position,
                  (searchLocation ?? currentPosition.location)?.position,
                )}
                target="_blank"
                rel="noreferrer"
              >
                Abrir rota no Google Maps
              </a>
            </div>
          )}
          {modal === "personal" && (
            <ProfileEditor
              variant="full"
              className="dialog-form"
              profile={profile}
              submitLabel="Salvar alterações"
              onAvatarFile={changeAvatar}
              onAvatarRemove={() => changeAvatar(null)}
              onSave={(patch) => {
                setProfile((current) => ({ ...current, ...patch }))
                closeModal()
                setNotice("Informações atualizadas nesta demonstração.")
              }}
            />
          )}
          {modal === "account" && (
            <form
              className="dialog-form"
              onSubmit={(e) => {
                e.preventDefault()
                closeModal()
                setNotice("Informações atualizadas nesta demonstração.")
              }}
            >
              <label>
                Nome
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                E-mail (privado)
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <p className="muted">
                Dados de demonstração, mantidos apenas enquanto o app está
                aberto.
              </p>
              <button className="primary">Salvar alterações</button>
            </form>
          )}
          {modal === "preferences" && (
            <div className="dialog-content">
              <label className="toggle">
                <span>Permitir visualização do meu perfil público</span>
                <input
                  type="checkbox"
                  checked={publicProfile}
                  onChange={(e) => setPublicProfile(e.target.checked)}
                />
              </label>
              <fieldset className="public-field-options" disabled={!publicProfile}>
                <legend>O que mostrar no perfil público</legend>
                {publicProfileFields.map((field) => (
                  <label key={field.id} className="toggle">
                    <span>{field.label}</span>
                    <input
                      type="checkbox"
                      checked={profile.publicFields.includes(field.id)}
                      onChange={(e) => {
                        const checked = e.target.checked
                        setProfile((current) => ({
                          ...current,
                          publicFields: checked
                            ? [...new Set([...current.publicFields, field.id])]
                            : current.publicFields.filter((id) => id !== field.id),
                        }))
                      }}
                    />
                  </label>
                ))}
              </fieldset>
              <p>
                Seu nome e a foto, se houver, sempre aparecem na prévia pública quando ela está permitida.
                O e-mail nunca é exibido. O tipo sanguíneo fica privado até você marcá-lo acima.
              </p>
              <button
                className="primary"
                onClick={() => setModal("public-profile")}
              >
                Visualizar perfil público
              </button>
            </div>
          )}
          {modal === "public-profile" && (
            <section className="public-profile">
              <ProfileAvatar src={profile.avatarUrl} name={name} className="profile-avatar" />
              <h3>{name}</h3>
              {!publicProfile ? (
                <p>Seu perfil está privado para outros usuários.</p>
              ) : (
                <>
                  {profile.publicFields.includes("neighborhood") && profile.neighborhood && <p className="profile-place">{profile.neighborhood}</p>}
                  {profile.publicFields.includes("bio") && profile.bio && <p className="profile-bio">{profile.bio}</p>}
                  <DonorHistory profile={profile} publicView />
                  <p>
                    Prévia pública com dados autodeclarados. O e-mail não é exibido
                    {profile.publicFields.includes("bloodType") ? "." : ", e o tipo sanguíneo está privado."}
                  </p>
                </>
              )}
            </section>
          )}
          {modal === "organizer-profile" && activeCampaign && (
            <CampaignAdministrator
              campaign={activeCampaign}
              profile={profile}
              joined={joinStatus === "joined"}
              onConversation={() => joinStatus === "joined" ? openCampaignGroup(activeCampaign) : participateDirectly(activeCampaign)}
              onReturn={() => page === "campaign-group" ? closeModal() : setModal("campaign")}
            />
          )}
          {modal === "favorites" && (
            <div className="dialog-content">
              <h3>Hemocentros</h3>
              {saved.length ? (
                centerRows(rankedCenters.filter((c) => saved.includes(c.index)))
              ) : (
                <p>
                  Nenhum hemocentro salvo. Use “Salvar” nas informações de um
                  ponto de coleta.
                </p>
              )}
              <h3>Campanhas</h3>
              {savedCampaigns.length ? (
                campaignList
                  .filter((c) => savedCampaigns.includes(c.id))
                  .map((c) => (
                    <div className="favorite-campaign-row" key={c.id}>
                    <button
                      className="favorite-campaign"
                      onClick={() => {
                        setActiveCampaign(c)
                        setModal("campaign")
                      }}
                    >
                      {c.name}
                      <Image file="fd121.svg" />
                    </button>
                    <button className="favorite-campaign-remove" aria-label={`Remover ${c.name} das salvas`} onClick={() => saveCampaign(c.id)}>Remover</button>
                    </div>
                  ))
              ) : (
                <p>Nenhuma campanha salva.</p>
              )}
              <button className="secondary" onClick={() => {
                setCampaignFilter("saved")
                closeModal()
                go("community")
              }}>Ver campanhas salvas na comunidade</button>
            </div>
          )}
          {modal === "campaign" && activeCampaign && (
            <div className="dialog-content">
              <p className="campaign-detail-count">{activeParticipantCount} {activeParticipantCount === 1 ? "participante" : "participantes"} · {joinStatus === "joined" ? "Você participa" : "Entrada direta"}</p>
              <div className="campaign-detail-actions">
                <button className="primary" onClick={() => joinStatus === "joined" ? openCampaignGroup(activeCampaign) : participateDirectly(activeCampaign)}>
                  {joinStatus === "joined" ? "Abrir grupo da campanha" : "Participar diretamente"}
                </button>
                <button className="secondary" aria-pressed={savedCampaigns.includes(activeCampaign.id)} onClick={() => saveCampaign(activeCampaign.id)}>
                  {savedCampaigns.includes(activeCampaign.id) ? "Campanha salva" : "Salvar campanha"}
                </button>
              </div>
              <p>{activeCampaign.description}</p>
              <p>{activeCampaign.address}</p>
              <button
                className="organizer"
                onClick={() => setModal("organizer-profile")}
              >
                <span className="organizer-avatar organizer-avatar-small"><Users size={23} aria-hidden="true" /></span>
                <span>Ver perfil do organizador</span>
              </button>
              {joinStatus === "joined" && (
                <div className="campaign-join">
                  <p className="join-approved">
                    Você participa. O chat abre em tela própria e pode ser minimizado sem perder a conversa.
                  </p>
                  <button
                    className="secondary"
                    onClick={() => setModal("leave-campaign")}
                  >
                    Sair do grupo
                  </button>
                </div>
              )}
              {activeCampaign.galleryId ? (
                <>
                  <PlaceGallery galleryId={activeCampaign.galleryId} name="Local de coleta informado pela campanha" light={preferences.lightMode} />
                  <p className="muted">Foto do local de coleta, não de participantes desta campanha demonstrativa.</p>
                </>
              ) : <p className="muted">Local informado pela organização, sem fotografia ou atendimento verificados pelo Doa+.</p>}
              <p className="muted">
                Campanha de demonstração. A participação não agenda uma doação.
              </p>
            </div>
          )}
          {modal === "leave-campaign" && activeCampaign && (
            <div className="dialog-content">
              <p>
                Você deixará de participar de{" "}
                <strong>{activeCampaign.name}</strong>. Para conversar
                novamente, você poderá participar diretamente, sem nova aprovação.
              </p>
              <button
                className="primary"
                onClick={() => {
                  updateMembership(activeCampaign.id, "leave")
                  if (minimizedChatId === activeCampaign.id) setMinimizedChatId(null)
                  closeModal()
                  if (page === "campaign-group") back()
                }}
              >
                Sair do grupo
              </button>
              <button
                className="secondary"
                onClick={() => {
                  if (page === "campaign-group") closeModal()
                  else setModal("campaign")
                }}
              >
                Permanecer no grupo
              </button>
            </div>
          )}
          {modal === "new-campaign" && (
            <form
              className="dialog-form"
              onSubmit={(e) => {
                e.preventDefault()
                setCampaignFormError("")
                const data = new FormData(e.currentTarget)
                for (const key of ["name", "address", "description"]) {
                  const field = e.currentTarget.elements.namedItem(
                    key,
                  ) as HTMLInputElement | HTMLTextAreaElement
                  if (!String(data.get(key)).trim()) {
                    field.setCustomValidity("Preencha este campo.")
                    field.reportValidity()
                    return
                  }
                }
                let created: Campaign
                try {
                  created = createSessionCampaign(nextCampaignId.current, {
                    name: String(data.get("name")),
                    address: String(data.get("address")),
                    description: String(data.get("description")),
                  })
                } catch (error) {
                  setCampaignFormError(error instanceof Error ? error.message : "Revise os dados da campanha.")
                  return
                }
                nextCampaignId.current++
                setCampaignList((current) => [created, ...current])
                setMemberships((current) => ({ ...current, [created.id]: "joined" }))
                setGroupMessages((current) => ({ ...current, [created.id]: [] }))
                setActiveCampaign(created)
                setCampaignFilter("all")
                setQuery("")
                closeModal()
                setNotice(
                  "Campanha publicada nesta sessão. Você já participa do grupo.",
                )
              }}
            >
              <p>
                Publicação imediata nesta demonstração, sem aprovação prévia.
                Você será responsável pelo grupo. A campanha fica disponível apenas nesta sessão, não para outros usuários.
              </p>
              <label>
                Nome da campanha
                <input
                  name="name"
                  required
                  maxLength={100}
                  onInput={(e) => e.currentTarget.setCustomValidity("")}
                />
              </label>
              <label>
                Hemocentro ou local de coleta
                <input
                  name="address"
                  required
                  maxLength={200}
                  onInput={(e) => e.currentTarget.setCustomValidity("")}
                />
              </label>
              <label>
                Sobre a campanha
                <textarea
                  name="description"
                  required
                  rows={4}
                  maxLength={2000}
                  onInput={(e) => e.currentTarget.setCustomValidity("")}
                />
              </label>
              <label className="consent">
                <input type="checkbox" required />
                Confirmo que tenho autorização para compartilhar estas
                informações.
              </label>
              <p className="muted">
                Não inclua documentos, diagnósticos ou outros dados sensíveis.
              </p>
              {campaignFormError && <p className="campaign-form-error" role="alert">{campaignFormError}</p>}
              <button className="primary">Publicar campanha</button>
            </form>
          )}
          {modal === "dao" && (
            <div className="chat">
              <p className="muted">
                Conversa simulada — nenhuma mensagem será enviada a uma pessoa
                real.
              </p>
              <div className="chat-messages" aria-live="polite">
                <p className="chat-incoming">
                  Olá! Sou o Dao. Qual é sua dúvida sobre o Doa+?
                </p>
                {daoMessages.map((text, i) => (
                  <p className="chat-outgoing" key={i}>
                    {text}
                  </p>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!message.trim()) return
                  setDaoMessages((current) => [...current, message.trim()])
                  setMessage("")
                }}
              >
                <input
                  aria-label="Mensagem"
                  placeholder="Digite sua mensagem..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  maxLength={2000}
                />
                <button className="primary">Enviar</button>
              </form>
            </div>
          )}
        </Modal>
      )}
      {notice && (
        <div
          key={notice}
          className="toast"
          role="status"
          style={{ bottom: page === "map"
            ? `clamp(var(--safe-bottom), calc(${panelHeight + 32 + mapLayout.creditSpace}px + var(--safe-bottom)), calc(100% - var(--map-clearance) - 6rem))`
            : "calc(20px + var(--safe-bottom))" }}
        >
          {notice}
        </div>
      )}
    </main>
  )
}
