import { useEffect, useId, useState, type RefObject } from "react"
import { MapPin, X } from "lucide-react"
import { searchLocalRecife, preloadGeographicSearch } from "../lib/geographic-client"
import { mergeSuggestions, remoteAutocompleteRecife } from "../lib/remote-autocomplete"
import type { SearchLocation } from "../lib/recife"

export default function AddressAutocomplete({
  query, onChange, onSelect, onSubmit, inputRef, label, placeholder, onFocus,
  busy = false, externalResults = [], active = true, onClear, inputId,
}: {
  query: string
  onChange: (query: string) => void
  onSelect: (location: SearchLocation) => void
  onSubmit: () => void
  inputRef?: RefObject<HTMLInputElement | null>
  label: string
  placeholder?: string
  onFocus?: () => void
  busy?: boolean
  externalResults?: SearchLocation[]
  active?: boolean
  onClear?: () => void
  inputId?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [suggestions, setSuggestions] = useState<SearchLocation[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [remoteState, setRemoteState] = useState<"idle" | "loading" | "failed">("idle")
  const [highlight, setHighlight] = useState(-1)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (highlight >= 0) document.getElementById(`${id}-option-${highlight}`)?.scrollIntoView({ block: "nearest" })
  }, [highlight, id])
  useEffect(() => {
    setSuggestions([])
    setHighlight(-1)
    setError("")
    setRemoteState("idle")
    if (!active || !open || query.trim().length < 2) { setLoading(false); return }
    let current = true
    let local: SearchLocation[] = []
    let remote: SearchLocation[] = []
    const controller = new AbortController()
    setLoading(true)
    const timer = window.setTimeout(() => {
      searchLocalRecife(query).then((locations) => {
        local = locations
        if (current) setSuggestions(mergeSuggestions(local, remote))
      }).catch(() => {
        if (current) setError("Base local indisponível.")
      }).finally(() => { if (current) setLoading(false) })
    }, 180)
    // Remote lookup waits for a short pause in typing: no request per keystroke.
    const remoteTimer = query.trim().length >= 3 ? window.setTimeout(() => {
      setRemoteState("loading")
      remoteAutocompleteRecife(query, controller.signal).then((locations) => {
        remote = locations
        if (!current) return
        setSuggestions(mergeSuggestions(local, remote))
        setRemoteState("idle")
        setError("")
      }).catch(() => { if (current && !controller.signal.aborted) setRemoteState("failed") })
    }, 450) : undefined
    return () => {
      current = false
      window.clearTimeout(timer)
      window.clearTimeout(remoteTimer)
      controller.abort()
    }
  }, [query, active, open, retry])
  const results = externalResults.length ? externalResults : suggestions
  const visible = open && active && query.trim().length >= 2
  const choose = (location: SearchLocation) => { setOpen(false); setHighlight(-1); onSelect(location); inputRef?.current?.blur() }
  const pending = (loading || remoteState === "loading") && !externalResults.length
  const statusText = !visible
    ? "Sugestões aparecem ao digitar · endereço completo pelo botão Buscar"
    : busy ? "Consultando endereço completo no Nominatim…"
      : results.length
        ? `${results.length} sugestões${pending ? " · buscando mais…" : ""}. Use as setas e Enter ou toque para selecionar.`
        : pending ? "Buscando em Recife…"
          : error && remoteState === "failed" ? "Não foi possível buscar sugestões agora. Verifique a conexão e tente novamente."
            : remoteState === "failed" ? "Nenhuma sugestão na base local e o serviço de sugestões não respondeu. Envie Buscar para consultar o endereço completo."
              : "Nenhuma sugestão encontrada. Envie Buscar para consultar o endereço completo."
  const failed = error && remoteState === "failed"
  return (
    <div className="address-autocomplete">
      <form className="search" role="search" onSubmit={(event) => { event.preventDefault(); setOpen(true); onSubmit() }}>
        <input
          id={inputId || id}
          ref={inputRef}
          role="combobox"
          type="search"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={visible && results.length > 0}
          aria-controls={`${id}-options`}
          aria-activedescendant={visible && highlight >= 0 && results[highlight] ? `${id}-option-${highlight}` : undefined}
          aria-describedby={`${id}-status`}
          placeholder={placeholder || "Rua, bairro, praça ou estabelecimento"}
          autoComplete="off"
          maxLength={180}
          enterKeyHint="search"
          value={query}
          onFocus={() => { setOpen(true); onFocus?.(); void preloadGeographicSearch().catch(() => {}) }}
          onBlur={() => setOpen(false)}
          onChange={(event) => { setOpen(true); onChange(event.target.value) }}
          onKeyDown={(event) => {
            if (event.key === "Escape") { setOpen(false); setHighlight(-1) }
            if (["ArrowDown", "ArrowUp"].includes(event.key) && results.length) {
              event.preventDefault()
              setOpen(true)
              setHighlight((current) => current < 0 ? (event.key === "ArrowDown" ? 0 : results.length - 1) : (current + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length)
            }
            if (event.key === "Enter" && visible && highlight >= 0 && results[highlight]) { event.preventDefault(); choose(results[highlight]) }
          }}
        />
        {query && <button className="search-clear" type="button" aria-label={`Limpar ${label}`} onClick={() => { onChange(""); onClear?.(); inputRef?.current?.focus() }}><X size={17} aria-hidden="true" /></button>}
        <button className="search-submit" type="submit" disabled={busy} aria-label={`Buscar ${label}`}><span>{busy ? "Buscando…" : "Buscar"}</span></button>
      </form>
      <p id={`${id}-status`} role="status" className={`geographic-search-status ${failed ? "has-error" : ""}`}>{statusText}</p>
      {visible && (error || remoteState === "failed") && !results.length && <button className="text-link" type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => setRetry((value) => value + 1)}>Tentar novamente</button>}
      {visible && results.length > 0 && !busy && (
        <div id={`${id}-options`} role="listbox" aria-label="Sugestões de localidades em Recife" className="geographic-suggestions">
          {results.map((location, index) => (
            <button
              id={`${id}-option-${index}`}
              type="button"
              role="option"
              key={`${location.geometryId ?? location.name}-${index}`}
              aria-selected={highlight === index}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(location)}
            >
              <MapPin size={18} aria-hidden="true" />
              <span>
                <strong>{location.name}</strong><small>{location.address}</small>
                {location.precision === "street" && <small>Trecho aproximado · número do imóvel não verificado</small>}
                {location.precision === "neighborhood" && <small>Referência de bairro · não é delimitação cadastral</small>}
              </span>
            </button>
          ))}
        </div>
      )}
      {visible && <p className="geographic-attribution">Sugestões: base local OpenStreetMap, pontos cadastrados e <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a> (o texto digitado é enviado após uma pausa). <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OSM · ODbL</a>.</p>}
    </div>
  )
}
