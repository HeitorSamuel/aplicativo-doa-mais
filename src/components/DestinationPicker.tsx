import { useEffect, useRef, useState } from "react"
import AddressAutocomplete from "./AddressAutocomplete"
import { findRecifeOrigins, type SearchLocation } from "../lib/recife"

export default function DestinationPicker({ onChoose }: { onChoose: (location: SearchLocation) => void }) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchLocation[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const request = useRef<AbortController | null>(null)
  const sequence = useRef(0)
  const details = useRef<HTMLDetailsElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => () => { sequence.current++; request.current?.abort() }, [])
  const search = async () => {
    if (query.trim().length < 3 || busy) return
    request.current?.abort()
    const current = ++sequence.current
    const controller = new AbortController()
    request.current = controller
    setBusy(true); setError(""); setResults([])
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    try {
      const locations = await findRecifeOrigins(query, controller.signal)
      if (current !== sequence.current) return
      setResults(locations)
      if (!locations.length) setError("Nenhum endereço encontrado em Recife.")
    } catch {
      if (current === sequence.current) setError("Não foi possível consultar o endereço completo. Use uma sugestão local ou tente novamente.")
    } finally {
      window.clearTimeout(timeout)
      if (current === sequence.current) setBusy(false)
    }
  }
  return (
    <details className="destination-editor" ref={details}>
      <summary>Alterar destino</summary>
      <AddressAutocomplete
        inputRef={input}
        label="Destino da rota em Recife"
        query={query}
        onChange={(value) => { sequence.current++; request.current?.abort(); setBusy(false); setResults([]); setError(""); setQuery(value) }}
        onSelect={(location) => {
          sequence.current++; request.current?.abort(); setBusy(false); setResults([]); setQuery("")
          if (details.current) details.current.open = false
          onChoose(location)
        }}
        onSubmit={() => void search()}
        externalResults={results}
        busy={busy}
      />
      {error && <p className="geographic-search-status has-error" role="status">{error}</p>}
      <p className="geographic-attribution">Escolher um destino no mapa não o transforma em local de doação. Endereços completos só são enviados ao Nominatim ao buscar.</p>
    </details>
  )
}
