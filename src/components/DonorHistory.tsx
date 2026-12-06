import type { ReactNode } from "react"
import { CalendarCheck, CalendarDays, Droplet, Droplets, HandHeart, HeartPulse, Sprout } from "lucide-react"
import { formatDonationDate, type SessionProfile } from "../lib/profiles"

type HistoryProfile = Pick<SessionProfile,
  "age" | "activeDonor" | "donationCount" | "donationExperience" | "lastDonation" | "boneMarrowRegistry" | "bloodType" | "publicFields">

export default function DonorHistory({ profile, publicView = false }: {
  profile: HistoryProfile
  // Public previews show only what the user chose to share.
  publicView?: boolean
}) {
  const shows = (field: HistoryProfile["publicFields"][number]) => !publicView || profile.publicFields.includes(field)
  const items: { key: string; icon: ReactNode; label: string; value: ReactNode }[] = []
  if (publicView && shows("bloodType")) {
    items.push({ key: "blood", icon: <Droplets size={18} aria-hidden="true" />, label: "Tipo sanguíneo", value: profile.bloodType ?? "Não informado" })
  }
  if (shows("age")) {
    items.push({ key: "age", icon: <CalendarDays size={18} aria-hidden="true" />, label: "Idade", value: profile.age === null ? "Não informada" : `${profile.age} ${profile.age === 1 ? "ano" : "anos"}` })
  }
  if (shows("donations")) {
    items.push(
      { key: "experience", icon: <HandHeart size={18} aria-hidden="true" />, label: "Já doou sangue", value: { unknown: "Não informado", never: "Ainda não", donated: "Sim" }[profile.donationExperience] },
      { key: "status", icon: <HeartPulse size={18} aria-hidden="true" />, label: "Status de doador", value: (
        <span className="donor-status" data-active={profile.activeDonor === null ? "unknown" : String(profile.activeDonor)}>
          {profile.activeDonor === null ? "Não informado" : profile.activeDonor ? "Doador ativo" : "Não se declara ativo"}
        </span>
      ) },
      { key: "count", icon: <Droplet size={18} aria-hidden="true" />, label: "Doações informadas", value: profile.donationCount === null ? "Não informadas" : profile.donationCount.toLocaleString("pt-BR") },
      { key: "last", icon: <CalendarCheck size={18} aria-hidden="true" />, label: "Última doação", value: profile.lastDonation ? formatDonationDate(profile.lastDonation) : "Não informada" },
      { key: "marrow", icon: <Sprout size={18} aria-hidden="true" />, label: "Medula óssea (REDOME)", value: profile.boneMarrowRegistry === null ? "Não informado" : profile.boneMarrowRegistry ? "Cadastrado(a)" : "Não cadastrado(a)" },
    )
  }
  if (!items.length) return null
  return (
    <section className="donor-history" aria-label="Histórico autodeclarado do doador">
      <dl>
        {items.map((item) => (
          <div key={item.key}>
            <dt>{item.icon} {item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
      <p>Dados autodeclarados nesta sessão, sem validação do hemocentro. O status não define aptidão para doar.</p>
    </section>
  )
}
