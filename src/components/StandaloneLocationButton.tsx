import { useState } from "react"
import { Copy, ExternalLink } from "lucide-react"
import { canOpenStandaloneForLocation, openStandaloneForLocation, standaloneLocationUrl } from "../lib/geolocation"

export default function StandaloneLocationButton({ className = "primary" }: { className?: string }) {
  const [blocked, setBlocked] = useState(false)
  const [copied, setCopied] = useState(false)
  if (!canOpenStandaloneForLocation()) return (
    <p className="muted" role="status">
      Esta é uma URL técnica da prévia do Figma Make, não um endereço público garantido.
      Use a opção de abrir a prévia em nova aba do próprio Make ou o endereço publicado
      em HTTPS. Se a nova página mostrar Unauthorized/401, esse endereço precisa de
      autorização do serviço que o hospeda; o app não pode concedê-la.
    </p>
  )
  const url = standaloneLocationUrl()
  return (
    <div className="standalone-location">
      <button className={className} onClick={() => setBlocked(!openStandaloneForLocation())}>
        <ExternalLink size={18} aria-hidden="true" /> Abrir em nova aba e usar localização
      </button>
      {blocked && (
        <div className="standalone-location-fallback" role="status">
          <p>O navegador bloqueou a nova aba. Copie o endereço abaixo e abra-o diretamente no navegador:</p>
          <input readOnly value={url} aria-label="Endereço do Doa+ para abrir em nova aba" onFocus={(event) => event.currentTarget.select()} />
          <button
            className="secondary"
            onClick={() => {
              navigator.clipboard?.writeText(url).then(() => setCopied(true), () => setCopied(false))
            }}
          >
            <Copy size={16} aria-hidden="true" /> {copied ? "Endereço copiado" : "Copiar endereço"}
          </button>
        </div>
      )}
    </div>
  )
}
