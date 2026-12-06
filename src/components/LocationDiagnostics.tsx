import { useEffect, useState } from "react"
import { ExternalLink } from "lucide-react"
import { canOpenStandaloneForLocation, locationEnvironment, standaloneLocationUrl, type LocationStatus } from "../lib/geolocation"

export default function LocationDiagnostics({
  status,
}: {
  status: LocationStatus
}) {
  const [permission, setPermission] = useState<PermissionState | "unknown">(
    "unknown",
  )
  const environment = locationEnvironment()
  useEffect(() => {
    let active = true
    try {
      navigator.permissions
        ?.query({ name: "geolocation" })
        .then((result) => {
          if (active) setPermission(result.state)
        })
        .catch(() => {})
    } catch {
      /* The Permissions API is optional, including on Safari. */
    }
    return () => {
      active = false
    }
  }, [status])
  return (
    <details className="location-diagnostics">
      <summary>Diagnóstico de localização</summary>
      <dl>
        <div>
          <dt>Contexto seguro (HTTPS/localhost)</dt>
          <dd>{environment.secure ? "Sim" : "Não"}</dd>
        </div>
        <div>
          <dt>API de geolocalização</dt>
          <dd>{environment.supported ? "Disponível" : "Indisponível"}</dd>
        </div>
        <div>
          <dt>App dentro de um quadro (iframe)</dt>
          <dd>{environment.embedded ? "Sim" : "Não"}</dd>
        </div>
        <div>
          <dt>Política do documento</dt>
          <dd>
            {environment.policyAllowed === null
              ? "Navegador não informa"
              : environment.policyAllowed
                ? "Permite localização"
                : "Bloqueia localização"}
          </dd>
        </div>
        <div>
          <dt>Permissão informada pelo navegador</dt>
          <dd>
            {
              {
                granted: "Concedida",
                denied: "Negada",
                prompt: "A solicitar",
                unknown: "Não informada",
              }[permission]
            }
          </dd>
        </div>
      </dl>
      {environment.policyAllowed === false ? (
        <p>
          Este documento bloqueia a geolocalização por Permissions-Policy.
          Alterar o botão ou a permissão do dispositivo não remove esse
          bloqueio: o site hospedeiro precisa permitir geolocation no cabeçalho
          e no iframe.
        </p>
      ) : (
        <p>
          Permissão negada não identifica, sozinha, a origem do bloqueio: ela
          pode vir do navegador, do sistema ou do ambiente. O app não consegue
          ativar o GPS nem conceder permissão por você.
        </p>
      )}
      {environment.embedded && (
        <>
          <p>
            No Figma Make, teste também pelo Preview em nova aba ou pela URL
            publicada em HTTPS. A nova aba só elimina restrições de iframe se o
            app realmente sair do quadro.
          </p>
          {canOpenStandaloneForLocation() && <a
            className="secondary"
            href={standaloneLocationUrl()}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir este app em nova aba{" "}
            <ExternalLink size={16} aria-hidden="true" />
          </a>}
        </>
      )}
      <p>
        O app pede alta precisão à API nativa. O navegador escolhe o provedor;
        isso não comprova o uso do sensor GPS físico.{" "}
        Em uma página segura e permitida, libere Localização nas configurações
        deste site e do sistema, volte e toque em tentar novamente. Nenhuma
        coordenada é simulada ou substituída por localização de IP.
      </p>
    </details>
  )
}
