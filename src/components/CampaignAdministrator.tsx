import { Users } from "lucide-react"
import { organizerProfile, type SessionProfile } from "../lib/profiles"
import type { Campaign } from "../lib/campaigns"
import { ProfileAvatar } from "./ProfileAvatar"

export default function CampaignAdministrator({
  campaign, profile, joined, onConversation, onReturn,
}: {
  campaign: Campaign
  profile: Pick<SessionProfile, "name" | "avatarUrl">
  joined: boolean
  onConversation: () => void
  onReturn: () => void
}) {
  const own = campaign.createdBy === "self"
  return (
    <section className="public-profile campaign-admin-profile">
      {own ? (
        <ProfileAvatar src={profile.avatarUrl} name={profile.name} className="profile-avatar" />
      ) : (
        <span className="profile-avatar organizer-avatar" role="img" aria-label="Organização sem foto cadastrada"><Users size={38} aria-hidden="true" /></span>
      )}
      <h3>{own ? profile.name : organizerProfile.name}</h3>
      <p className="muted">{own ? "Você administra esta campanha nesta sessão." : "Organizador demonstrativo · sem identidade ou foto verificadas."}</p>
      <dl className="campaign-admin-information">
        <div><dt>Campanha</dt><dd>{campaign.name}</dd></div>
        <div><dt>Função</dt><dd>{own ? "Criador(a) e administrador(a) do grupo" : "Administração da campanha demonstrativa"}</dd></div>
        <div><dt>Sobre a organização</dt><dd>Mobilização para reunir pessoas interessadas em doar. O grupo ajuda a combinar a participação; não confirma atendimento nem agenda uma doação.</dd></div>
        <div><dt>Local informado</dt><dd>{campaign.address}</dd></div>
        <div><dt>Contato</dt><dd>Pelo chat desta campanha. A conversa é demonstrativa e não envia mensagens a uma organização real.</dd></div>
      </dl>
      <details className="campaign-admin-responsibilities">
        <summary>Papel da administração</summary>
        <ul>
          <li>Manter os dados da campanha claros e orientar a confirmação com o hemocentro.</li>
          <li>Incentivar conversas respeitosas e evitar exposição de documentos ou dados de saúde.</li>
          <li>Não representar a equipe médica nem declarar a aptidão de doadores.</li>
        </ul>
        <p className="muted">Responsabilidades previstas para o grupo; não há moderação multiusuário real neste protótipo.</p>
      </details>
      <button className="primary" onClick={onConversation}>{joined ? "Conversar no grupo" : "Participar diretamente e abrir chat"}</button>
      <button className="secondary" onClick={onReturn}>Voltar à campanha</button>
    </section>
  )
}
