import { useEffect, useRef, useState, type CSSProperties } from "react"
import { Minus, Users } from "lucide-react"
import { placePhotos } from "../lib/place-photos"
import {
  participantCount,
  type Campaign,
  type GroupMessage,
} from "../lib/campaigns"

type Props = {
  campaign: Campaign
  messages: GroupMessage[]
  onBack: () => void
  onSend: (text: string) => void
  onOrganizerProfile: () => void
  onLeave: () => void
  lightMode?: boolean
  draft: string
  onDraftChange: (draft: string) => void
  onMinimize: () => void
  saved: boolean
  onSave: () => void
}

export default function CampaignGroup({
  campaign,
  messages,
  onBack,
  onSend,
  onOrganizerProfile,
  onLeave,
  lightMode = false,
  draft,
  onDraftChange,
  onMinimize,
  saved,
  onSave,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const photo = campaign.galleryId ? placePhotos[campaign.galleryId]?.[0] : undefined
  const participants = participantCount(campaign, "joined")
  const [viewportHeight, setViewportHeight] = useState<number | null>(null)
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const viewport = window.visualViewport
    const toolbar = log.current?.closest(".app")?.querySelector(".audio-toolbar")
    const resize = () => {
      const height = viewport?.scale === 1 ? viewport.height : window.innerHeight
      setViewportHeight(Math.max(0, height - (toolbar?.getBoundingClientRect().height ?? 0)))
    }
    const observer = toolbar ? new ResizeObserver(resize) : null
    if (toolbar) observer?.observe(toolbar)
    resize()
    viewport?.addEventListener("resize", resize)
    window.addEventListener("resize", resize)
    return () => {
      observer?.disconnect()
      viewport?.removeEventListener("resize", resize)
      window.removeEventListener("resize", resize)
    }
  }, [])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages])
  useEffect(() => {
    if (!input.current) return
    input.current.style.height = "auto"
    input.current.style.height = `${Math.min(input.current.scrollHeight, 112)}px`
  }, [draft])

  return (
    <section
      className="campaign-group"
      style={
        viewportHeight
          ? { "--group-height": `${viewportHeight}px` } as CSSProperties
          : undefined
      }
      aria-label={`Grupo da campanha ${campaign.name}`}
    >
      <header className="group-header">
        <button className="group-back" onClick={onBack} aria-label="Voltar">
          <img src={`${import.meta.env.BASE_URL}assets/9130c.svg`} alt="" />
        </button>
        {lightMode || !photo ? (
          <span className="group-avatar group-avatar-light">
            <Users size={23} aria-hidden="true" />
          </span>
        ) : (
          <img src={photo.src} alt="" className="group-avatar" />
        )}
        <div className="group-heading">
          <h1>{campaign.name}</h1>
          <p>
            {participants} {participants === 1 ? "participante" : "participantes"} · grupo da
            campanha
          </p>
        </div>
        <button className="group-minimize" aria-label="Minimizar chat" onClick={onMinimize}><Minus size={22} aria-hidden="true" /></button>
      </header>
      <div className="group-demo-notice" id="group-demo-notice">
        Protótipo · conversa ilustrativa, sem envio a pessoas reais.
      </div>
      <section
        className="group-pinned"
        aria-label="Informações fixadas da campanha"
      >
        <button
          className="group-pinned-toggle"
          aria-expanded={expanded}
          aria-controls="group-pinned-details"
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="group-pinned-label">
            Dados da campanha <span>Fixados</span>
          </span>
          <img
            src="/assets/fd121.svg"
            alt=""
            className={expanded ? "is-expanded" : ""}
          />
        </button>
        <p className="group-pinned-address">
          <span>Local de coleta</span>
          {campaign.address}
        </p>
        {expanded && (
          <div className="group-pinned-details" id="group-pinned-details">
            <p>{campaign.description}</p>
            <p className="muted">
              Confirme horários e requisitos com o hemocentro. A participação
              não é um agendamento.
            </p>
            <div className="group-info-actions">
              <button onClick={onOrganizerProfile}>
                Ver perfil do organizador
              </button>
              <button onClick={onSave} aria-pressed={saved}>{saved ? "Remover das salvas" : "Salvar campanha"}</button>
              <button className="group-leave" onClick={onLeave}>
                Sair do grupo
              </button>
            </div>
          </div>
        )}
      </section>
      <div
        className="group-conversation"
        ref={log}
        role="log"
        aria-label="Mensagens do grupo"
        aria-live="polite"
        aria-relevant="additions text"
        tabIndex={0}
      >
        <p className="group-conversation-label">Conversa de demonstração</p>
        {!messages.length && <p className="group-empty-conversation">O grupo está pronto. Envie a primeira mensagem desta campanha. Nenhuma mensagem será enviada a outras pessoas.</p>}
        {messages.map((message) => (
          <article
            className={`group-bubble ${
              message.role === "self" ? "group-bubble-self" : ""
            }`}
            key={message.id}
            aria-label={`${
              message.role === "self" ? "Você" : message.author
            }, ${message.time}`}
          >
            <div className="group-bubble-author">
              {message.role === "self" ? "Você" : message.author}
              {message.role === "organizer" && <span>Organizador</span>}
            </div>
            <p>{message.text}</p>
            <time className="group-message-time">{message.time}</time>
          </article>
        ))}
      </div>
      <form
        className="group-composer"
        ref={form}
        onSubmit={(event) => {
          event.preventDefault()
          const text = draft.trim()
          if (!text) return
          onSend(text)
          onDraftChange("")
          input.current?.focus()
        }}
      >
        <textarea
          ref={input}
          aria-label="Mensagem para o grupo"
          aria-describedby="group-demo-notice"
          placeholder="Mensagem para o grupo..."
          rows={1}
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          maxLength={2000}
          enterKeyHint="send"
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              form.current?.requestSubmit()
            }
          }}
        />
        <button
          className="primary"
          type="submit"
          disabled={!draft.trim()}
          aria-label="Enviar mensagem"
        >
          Enviar
        </button>
      </form>
    </section>
  )
}
