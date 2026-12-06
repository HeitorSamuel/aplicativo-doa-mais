import { Bookmark, BookmarkCheck, Building2, MessageCircle, Users } from "lucide-react"
import { participantCount, type Campaign, type JoinStatus } from "../lib/campaigns"
import { placePhotos } from "../lib/place-photos"

export default function CampaignCard({
  campaign, membership, saved, lightMode, onDetails, onParticipate, onOpenChat, onSave,
}: {
  campaign: Campaign
  membership: JoinStatus
  saved: boolean
  lightMode: boolean
  onDetails: () => void
  onParticipate: () => void
  onOpenChat: () => void
  onSave: () => void
}) {
  const photo = campaign.galleryId ? placePhotos[campaign.galleryId]?.[0] : undefined
  const joined = membership === "joined"
  return (
    <article className="campaign-card" aria-label={`Campanha ${campaign.name}`}>
      <button className="campaign-main" onClick={onDetails} aria-label={`Ver detalhes de ${campaign.name}`}>
        <div className="campaign-banner">
          {photo && !lightMode ? (
            <img src={photo.src} alt={`Referência visual do local informado em ${campaign.name}`} loading="lazy" />
          ) : (
            <span className="campaign-cover-placeholder"><Building2 size={28} aria-hidden="true" />Local informado pela organização</span>
          )}
          <div className="participants">
            <Users size={17} aria-hidden="true" />
            <span>{participantCount(campaign, membership)} {participantCount(campaign, membership) === 1 ? "participante" : "participantes"}</span>
          </div>
        </div>
        <h3>{campaign.name}</h3>
        <p className="campaign-card-description">{campaign.description}</p>
        <p className="campaign-card-address">{campaign.address}</p>
        {joined && <span className="campaign-membership-status is-member">Você participa desta campanha</span>}
        {campaign.createdBy === "self" && <span className="campaign-created-label">Criada por você nesta sessão</span>}
      </button>
      <div className="campaign-card-actions">
        <button className="primary" onClick={joined ? onOpenChat : onParticipate}>
          {joined && <MessageCircle size={17} aria-hidden="true" />}
          {joined ? "Abrir chat" : "Participar diretamente"}
        </button>
        <button className="campaign-save" aria-label={`${saved ? "Remover" : "Salvar"} ${campaign.name}`} aria-pressed={saved} onClick={onSave}>
          {saved ? <BookmarkCheck size={20} aria-hidden="true" /> : <Bookmark size={20} aria-hidden="true" />}
          <span>{saved ? "Salva" : "Salvar"}</span>
        </button>
      </div>
    </article>
  )
}
