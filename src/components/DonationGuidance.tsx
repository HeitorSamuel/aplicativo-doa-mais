import {
  ClipboardCheck,
  HeartPulse,
  IdCard,
  GlassWater,
  Info,
  ChevronDown,
} from "lucide-react"
import { useId, useState } from "react"
import { donationGuidance } from "../lib/donation"
import { hemopeRecifeInformation, officialDonationGuidance } from "../lib/donation-sources"

const icons = [IdCard, ClipboardCheck, GlassWater, HeartPulse]

export default function DonationGuidance({
  centerId,
  topics,
  onTopicsChange,
}: {
  centerId?: string
  topics?: string[]
  onTopicsChange?: (topics: string[]) => void
}) {
  const id = useId()
  const [localTopics, setLocalTopics] = useState<string[]>([])
  const selected = topics ?? localTopics
  const update = onTopicsChange ?? setLocalTopics
  return (
    <section
      className="donation-guidance"
      aria-label="Como se preparar para doar sangue"
    >
      {centerId === "hemope" && (
        <div className="donation-unit-information">
          <h3>{hemopeRecifeInformation.name}</h3>
          <p>{hemopeRecifeInformation.address}</p>
          <a href={hemopeRecifeInformation.phoneUrl}>Confirmar atendimento: {hemopeRecifeInformation.phone}</a>
          <a href={hemopeRecifeInformation.sourceUrl} target="_blank" rel="noreferrer">{hemopeRecifeInformation.sourceLabel}</a>
          <small>{hemopeRecifeInformation.sourceNote}</small>
        </div>
      )}
      <div className="donation-guidance-heading">
        <h3>Prepare-se para doar</h3>
        <p>Escolha o que deseja consultar. Sua escolha vale nesta sessão.</p>
        <button type="button" onClick={() => update(selected.length === donationGuidance.length ? [] : donationGuidance.map((topic) => topic.id))}>
          {selected.length === donationGuidance.length ? "Recolher orientações" : "Ver todas as orientações"}
        </button>
      </div>
      {donationGuidance.map((section, index) => {
        const Icon = icons[index]
        const expanded = selected.includes(section.id)
        return (
          <details
            key={section.id}
            className="donation-guidance-section"
            data-topic={section.id}
            open={expanded}
            onToggle={(event) => {
              const open = event.currentTarget.open
              if (open !== expanded) update(open ? [...selected, section.id] : selected.filter((topic) => topic !== section.id))
            }}
          >
            <summary aria-controls={`${id}-${section.id}`}>
            <h4>
              <Icon size={19} aria-hidden="true" />
              {section.title}
            </h4>
            <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <ul id={`${id}-${section.id}`}>
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </details>
        )
      })}
      <div className="donation-guidance-note">
        <Info size={19} aria-hidden="true" />
        <p>
          Orientações gerais, não uma avaliação de aptidão. Confirme os
          critérios e horários com o hemocentro; a decisão final é da triagem
          clínica.{" "}
          <a
            href={officialDonationGuidance.url}
            target="_blank"
            rel="noreferrer"
          >
            {officialDonationGuidance.label}
          </a>
          .
        </p>
      </div>
    </section>
  )
}
