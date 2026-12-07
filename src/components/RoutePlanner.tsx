import { useEffect, useRef, useState, type RefObject, type ReactNode } from "react"
import {
  Bike,
  BusFront,
  CarFront,
  Footprints,
  MapPin,
  Motorbike,
} from "lucide-react"
import {
  findRecifeOrigins,
  type SearchLocation,
  type centers,
} from "../lib/recife"
import {
  calculateTransportRoute,
  formatRouteDistance,
  formatRouteDuration,
  googleMapsRouteUrl,
  isInAppMode,
  isInRoutingArea,
  travelModes,
  type DrivingRoute,
  type TravelMode,
} from "../lib/routing"
import { locationMessages, requestCurrentLocation } from "../lib/geolocation"
import LocationDiagnostics from "./LocationDiagnostics"
import type { LocationStatus } from "../lib/geolocation"
import AddressAutocomplete from "./AddressAutocomplete"
import DraggableSheet from "./DraggableSheet"
import DestinationPicker from "./DestinationPicker"
import { recifeTransitSources } from "../lib/transit-sources"

type Props = {
  destination: typeof centers[number]
  initialOrigin: SearchLocation | null
  route: DrivingRoute | null
  panelRef: RefObject<HTMLElement | null>
  onPreview: (route: DrivingRoute | null, origin: SearchLocation | null) => void
  onClose: () => void
  onRefit: () => void
  onDestinationChange?: () => void
  fontScale?: number
  topInset?: number
  audioControl?: ReactNode
  audioError?: string
  mapControl?: ReactNode
}
type Busy = "location" | "search" | "route" | null
const icons = {
  car: CarFront,
  transit: BusFront,
  walking: Footprints,
  cycling: Bike,
  motorcycle: Motorbike,
}

export default function RoutePlanner({
  destination: initialDestination,
  initialOrigin,
  route,
  panelRef,
  onPreview,
  onClose,
  onRefit,
  onDestinationChange,
  fontScale = 1,
  topInset = 110,
  audioControl,
  audioError,
  mapControl,
}: Props) {
  const [destination, setDestination] = useState<SearchLocation>(initialDestination)
  const [stage, setStage] = useState<"origin" | "travel">("origin")
  const [panelExpanded, setPanelExpanded] = useState(true)
  const [origin, setOrigin] = useState<SearchLocation | null>(initialOrigin)
  const [query, setQuery] = useState(initialOrigin?.name ?? "")
  const [results, setResults] = useState<SearchLocation[]>([])
  const [mode, setMode] = useState<TravelMode>("car")
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState("")
  const [errorKind, setErrorKind] = useState<"origin" | "route">("origin")
  const [locationStatus, setLocationStatus] = useState<LocationStatus>("idle")
  const sequence = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const cancelLocation = useRef<(() => void) | undefined>(undefined)
  const originInput = useRef<HTMLInputElement>(null)
  const fallbackLink = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    if (error) fallbackLink.current?.scrollIntoView({ block: "nearest" })
  }, [error])
  const cancel = () => {
    sequence.current++
    controller.current?.abort()
    window.clearTimeout(timer.current)
    cancelLocation.current?.()
  }
  useEffect(
    () => () => {
      sequence.current++
      controller.current?.abort()
      window.clearTimeout(timer.current)
      cancelLocation.current?.()
    },
    [],
  )
  const chooseOrigin = (location: SearchLocation) => {
    cancel()
    setBusy(null)
    setError("")
    setOrigin(location)
    setQuery(location.name)
    setResults([])
    onPreview(null, location)
    originInput.current?.blur()
  }
  const findOrigin = async () => {
    if (busy) return
    setErrorKind("origin")
    if (query.trim().length < 3) {
      setError("Digite pelo menos 3 letras do endereço de origem.")
      return
    }
    cancel()
    const current = sequence.current
    const abort = new AbortController()
    controller.current = abort
    setBusy("search")
    setError("")
    setResults([])
    let timedOut = false
    const timeout = window.setTimeout(() => {
      timedOut = true
      abort.abort()
    }, 15000)
    timer.current = timeout
    try {
      const locations = await findRecifeOrigins(query, abort.signal)
      if (current !== sequence.current) return
      if (!locations.length)
        setError(
          "Nenhum endereço encontrado em Recife. Confira a rua, o número ou o bairro. A busca não inclui outras cidades.",
        )
      else setResults(locations)
    } catch (error) {
      if (current !== sequence.current || (abort.signal.aborted && !timedOut))
        return
      setError(
        timedOut
          ? "A busca demorou mais que o esperado. Tente novamente ou use o Google Maps."
          : error instanceof Error
            ? error.message
            : "Não foi possível localizar esse endereço.",
      )
    } finally {
      window.clearTimeout(timeout)
      if (current === sequence.current) setBusy(null)
    }
  }
  const locate = () => {
    cancel()
    setBusy(null)
    setError("")
    setErrorKind("origin")
    setOrigin(null)
    setQuery("")
    setResults([])
    onPreview(null, null)
    setBusy("location")
    setLocationStatus("requesting")
    const current = sequence.current
    cancelLocation.current = requestCurrentLocation(
      (location) => {
        if (current !== sequence.current) return
        setLocationStatus("ready")
        if (!isInRoutingArea(location.position)) {
          setBusy(null)
          setError(
            "Sua localização está fora da área disponível neste protótipo. Escolha um endereço de Recife.",
          )
          return
        }
        chooseOrigin(location)
      },
      (failure) => {
        if (current !== sequence.current) return
        setLocationStatus(failure)
        setBusy(null)
        setError(`${locationMessages[failure]} Você pode digitar um endereço ou usar o Google Maps.`)
      },
    )
  }
  const calculate = async (nextMode: TravelMode) => {
    if (!origin || !isInAppMode(nextMode)) return
    cancel()
    const current = sequence.current
    const abort = new AbortController()
    controller.current = abort
    setBusy("route")
    setError("")
    setErrorKind("route")
    onPreview(null, origin)
    let timedOut = false
    const timeout = window.setTimeout(() => {
      timedOut = true
      abort.abort()
    }, 15000)
    timer.current = timeout
    try {
      const preview = await calculateTransportRoute(
        origin.position,
        destination.position,
        nextMode,
        abort.signal,
      )
      if (current !== sequence.current) return
      onPreview(preview, origin)
      setPanelExpanded(false)
    } catch (error) {
      if (current !== sequence.current || (abort.signal.aborted && !timedOut))
        return
      setError(
        timedOut
          ? "O cálculo demorou mais que o esperado. Você pode continuar no Google Maps."
          : error instanceof Error
            ? error.message
            : "Não foi possível calcular a rota.",
      )
      setPanelExpanded(true)
    } finally {
      window.clearTimeout(timeout)
      if (current === sequence.current) setBusy(null)
    }
  }
  const advance = () => {
    if (!origin || busy) return
    setStage("travel")
    setPanelExpanded(false)
    setError("")
    originInput.current?.blur()
    if (isInAppMode(mode)) void calculate(mode)
  }
  const selectMode = (nextMode: TravelMode) => {
    if (mode === nextMode && (route || busy === "route")) return
    cancel()
    setBusy(null)
    setError("")
    setMode(nextMode)
    onPreview(null, origin)
    if (isInAppMode(nextMode)) void calculate(nextMode)
  }
  const editOrigin = () => {
    cancel()
    setBusy(null)
    setError("")
    setStage("origin")
    setPanelExpanded(true)
    onPreview(null, origin)
  }
  const selectedMode = travelModes.find((item) => item.id === mode)!
  const googleUrl = googleMapsRouteUrl(
    destination.position,
    origin?.position,
    mode,
  )
  const externalMode = stage === "travel" && mode === "transit"
  const estimate =
    mode === "walking"
      ? "Estimativa a pé, sem navegação em tempo real."
      : mode === "cycling"
        ? "Estimativa de bicicleta, sem navegação em tempo real."
        : mode === "motorcycle"
          ? "Rota específica de moto pelo Valhalla (beta), sem trânsito em tempo real. Confira sinalização, acessos e condições da via antes de seguir."
          : "Estimativa de carro, sem trânsito ou navegação em tempo real."

  return (
    <>
      <div className="route-map-header">
        <button className="route-map-back" onClick={onClose}>
          <img src={`${import.meta.env.BASE_URL}assets/9130c.svg`} alt="" />
          Voltar ao mapa
        </button>
        <span className="route-mode">
          {stage === "origin" ? "Escolher origem" : selectedMode.shortLabel}
        </span>
        {audioControl}
      </div>
      <DraggableSheet
        className="route-panel"
        panelRef={panelRef}
        label="Planejar rota no app"
        collapsedLabel={route && stage === "travel"
          ? `rota: ${formatRouteDuration(route.durationSeconds)} · ${formatRouteDistance(route.distanceMeters)}`
          : "origem e destino"}
        busy={!!busy}
        expanded={panelExpanded}
        onExpandedChange={setPanelExpanded}
        peekHeight={238}
        fontScale={fontScale}
        topInset={topInset}
      >
        {mapControl}
        {audioError && <p className="audio-inline-error" role="status">{audioError}</p>}
        {stage === "origin" ? (
          <>
            <h1 className="route-stage-title">De onde você vai sair?</h1>
            <p className="route-stage-subtitle">
              Informe seu endereço de origem em Recife.
            </p>
            <div className="route-origin-editor">
              <label className="route-origin-label" htmlFor="route-origin">
                Endereço de origem
              </label>
              <AddressAutocomplete
                  inputId="route-origin"
                  inputRef={originInput}
                  label="Rua, endereço ou bairro de origem em Recife"
                  placeholder="Rua, número ou bairro em Recife"
                  query={query}
                  active={!origin}
                  externalResults={results}
                  onSelect={chooseOrigin}
                  onSubmit={() => { if (origin) advance(); else void findOrigin() }}
                  busy={!!busy}
                  onChange={(value) => {
                    cancel()
                    setBusy(null)
                    setError("")
                    setOrigin(null)
                    setResults([])
                    setQuery(value)
                    onPreview(null, null)
                  }}
              />
              <div className="route-origin-options">
                <button disabled={!!busy} onClick={locate}>
                  {busy === "location"
                    ? "Obtendo localização..."
                    : "Usar minha localização atual"}
                </button>
                {busy === "location" && (
                  <button onClick={() => {
                    cancel()
                    setBusy(null)
                    originInput.current?.focus()
                  }}>
                    Cancelar e digitar endereço
                  </button>
                )}
              </div>
              {origin && (
                <div className="route-address-selected">
                  <MapPin size={18} aria-hidden="true" />
                  <span>
                    <small>Origem selecionada</small>
                    <strong>{origin.name}</strong>
                    {origin.address && <small>{origin.address}</small>}
                    {(origin.precision === "street" ||
                      origin.precision === "neighborhood") && (
                      <small>
                        Ponto aproximado; confirme a posição antes de sair.
                      </small>
                    )}
                  </span>
                </div>
              )}
              <div className="route-destination route-destination-compact">
                <span>Destino</span>
                <h2>{destination.name}</h2>
                <p>{destination.address}</p>
                <DestinationPicker onChoose={(location) => {
                  cancel(); setBusy(null); setError(""); setDestination(location)
                  onPreview(null, origin); onDestinationChange?.()
                }} />
              </div>
              <p className="route-privacy">
                As sugestões usam a base local e Photon. Buscar um endereço completo envia a consulta ao Nominatim. Ao tocar em Ir, a origem
                e o destino seguem para o serviço de rotas. Não há rastreamento
                contínuo.
              </p>
              <button
                className="primary route-calculate"
                disabled={!origin || !!busy}
                onClick={advance}
              >
                Ir
              </button>
            </div>
          </>
        ) : (
          <>
            {route && isInAppMode(mode) ? (
              <div key={mode} className="route-metrics" aria-label="Resumo da rota no app">
                <strong>{formatRouteDuration(route.durationSeconds)}</strong>
                <span>{formatRouteDistance(route.distanceMeters)} pelas ruas</span>
              </div>
            ) : <h1 key="travel" className="route-stage-title">
              Como você quer ir?
            </h1>}
            <div
              className="route-transport-modes"
              role="group"
              aria-label="Meio de locomoção"
            >
              {travelModes.map((item) => {
                const Icon = icons[item.id]
                return (
                  <button
                    key={item.id}
                    className={mode === item.id ? "is-active" : ""}
                    aria-label={item.label}
                    aria-pressed={mode === item.id}
                    onClick={() => selectMode(item.id)}
                  >
                    <Icon size={23} strokeWidth={1.7} aria-hidden="true" />
                    <span>{item.shortLabel}</span>
                    {item.id === "transit" && <small>Externo</small>}
                  </button>
                )
              })}
            </div>
            {!panelExpanded && route && isInAppMode(mode) && (
              <button className="route-details-toggle" onClick={() => setPanelExpanded(true)}>
                Ver instruções do trajeto
              </button>
            )}
            {panelExpanded && <>
            <div className="route-origin-summary">
              <span>
                <small>Saindo de</small>
                {origin?.name}
              </span>
              <button onClick={editOrigin}>Alterar origem</button>
            </div>
            <div className="route-destination route-destination-compact">
              <span>Destino</span>
              <h2>{destination.name}</h2>
            </div>
            {route && isInAppMode(mode) && (
              <>
                <p className="route-estimate">{estimate}</p>
                <button className="secondary route-refit" onClick={() => {
                  setPanelExpanded(false)
                  onRefit()
                }}>
                  Ver trajeto completo no mapa
                </button>
                {route.steps.length > 0 && (
                  <details className="route-directions" open>
                    <summary>Ver instruções do trajeto</summary>
                    <ol>
                      {route.steps.map((step, index) => (
                        <li key={index}>
                          <span>{step.instruction}</span>
                          <small>
                            {formatRouteDistance(step.distanceMeters)}
                          </small>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </>
            )}
            </>}
            {externalMode && (
              <div className="route-external-mode">
                <strong>Ônibus e metrô · cálculo externo</strong>
                <p>
                  Consulte linhas, embarque, desembarque, baldeações e duração no Google Maps,
                  conforme a cobertura e os horários disponíveis em Recife.
                  O Doa+ não tem uma fonte de itinerários de transporte público conectada e não inventa horários ou trajetos.
                </p>
                <p>Você continuará com a origem e o destino selecionados.</p>
                <p>
                  O Grande Recife disponibiliza dados oficiais GTFS de linhas e paradas.
                  Esse arquivo não é um calculador de viagens; a integração de horários e
                  transferências ainda não está ativa no Doa+.
                </p>
                <a href={recifeTransitSources.catalogUrl} target="_blank" rel="noreferrer">
                  Consultar dados oficiais GTFS do Grande Recife
                </a>
              </div>
            )}
          </>
        )}
        {busy && (
          <p className="route-status" role="status">
            {busy === "route"
              ? `Calculando rota ${
                  mode === "walking"
                    ? "a pé"
                    : mode === "motorcycle"
                      ? "de moto"
                      : mode === "cycling"
                      ? "de bicicleta"
                      : "de carro"
                }...`
              : busy === "location"
                ? "Aguardando permissão e localização do dispositivo..."
                : "Buscando endereços em Recife..."}
          </p>
        )}
        {error && (
          <div className="route-error" role="alert">
            <button className="route-error-dismiss" aria-label="Dispensar erro da rota" onClick={() => setError("")}>×</button>
            <strong>
              {errorKind === "route"
                ? "Não foi possível mostrar a rota no app"
                : "Confira a origem"}
            </strong>
            <p>{error}</p>
            {errorKind === "origin" && locationStatus !== "idle" && locationStatus !== "ready" && (
              <LocationDiagnostics status={locationStatus} />
            )}
          </div>
        )}
        {stage === "travel" && error && isInAppMode(mode) && (
          <button
            className="secondary route-refit"
            disabled={!!busy}
            onClick={() => void calculate(mode)}
          >
            Tentar rota novamente
          </button>
        )}
        <details className="route-map-alternative" open={!!error || externalMode}>
        <summary>{externalMode ? "Consultar transporte público fora do app" : "Alternativa: Google Maps"}</summary>
        <a
          ref={fallbackLink}
          className={
            error || externalMode
              ? "primary route-fallback"
              : "secondary route-fallback"
          }
          href={googleUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {mode === "transit" && stage === "travel"
            ? "Consultar ônibus e metrô no Google Maps"
            : "Abrir rota no Google Maps"}
        </a>
        </details>
        {stage === "travel" && isInAppMode(mode) && (
          <p className="route-provider">
            Rotas:{" "}
            <a
              href={
                mode === "motorcycle"
                  ? "https://valhalla.openstreetmap.de/"
                  : mode === "car"
                  ? "https://project-osrm.org/"
                  : "https://routing.openstreetmap.de/about.html"
              }
              target="_blank"
              rel="noreferrer"
            >
              {mode === "motorcycle" ? "Valhalla / FOSSGIS · perfil motorcycle" : mode === "car" ? "OSRM" : "OSRM / FOSSGIS"}
            </a>{" "}
            · dados ©{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap
            </a>{" "}
            ·{" "}
            <a
              href={`https://www.openstreetmap.org/?mlat=${destination.position[0]}&mlon=${destination.position[1]}#map=17/${destination.position[0]}/${destination.position[1]}`}
              target="_blank"
              rel="noreferrer"
            >
              Corrigir mapa
            </a>
            . Serviço público de demonstração, sujeito a indisponibilidade.
          </p>
        )}
      </DraggableSheet>
    </>
  )
}
