import { useId, useState } from "react"
import { Camera, Trash2, UserRound } from "lucide-react"
import { avatarFileTypes } from "../lib/profiles"

export function ProfileAvatar({ src, name, className = "" }: {
  src: string | null
  name: string
  className?: string
}) {
  const [failed, setFailed] = useState<string | null>(null)
  if (src && failed !== src) {
    return <img src={src} alt={name.trim() ? `Foto de ${name.trim()}` : "Sua foto de perfil"} className={className} onError={() => setFailed(src)} />
  }
  return (
    <span className={`${className} avatar-empty`} role="img" aria-label="Sem foto de perfil">
      <UserRound aria-hidden="true" />
    </span>
  )
}

// Choosing a photo applies it immediately; nothing is uploaded or stored after the session.
export function AvatarPicker({ src, name, preview = true, onFile, onRemove }: {
  src: string | null
  name: string
  preview?: boolean
  onFile: (file: File) => string | null
  onRemove: () => void
}) {
  const [status, setStatus] = useState("")
  const [error, setError] = useState(false)
  const statusId = useId()
  return (
    <div className={`avatar-picker ${preview ? "" : "is-compact"}`}>
      {preview && <ProfileAvatar src={src} name={name} className="profile-avatar" />}
      <div className="avatar-picker-actions">
        <label className="secondary avatar-upload">
          <Camera size={18} aria-hidden="true" />
          <span>{src ? "Trocar foto" : "Adicionar foto"}</span>
          <input
            type="file"
            accept={avatarFileTypes.join(",")}
            className="sr-only"
            aria-describedby={status ? statusId : undefined}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ""
              if (!file) return
              const problem = onFile(file)
              setError(Boolean(problem))
              setStatus(problem ?? "Foto aplicada ao seu perfil nesta sessão.")
            }}
          />
        </label>
        {src && (
          <button type="button" className="secondary avatar-remove" onClick={() => {
            onRemove()
            setError(false)
            setStatus("Foto removida. Seu perfil está sem imagem.")
          }}>
            <Trash2 size={18} aria-hidden="true" />
            <span>Remover foto</span>
          </button>
        )}
      </div>
      <p id={statusId} className={`avatar-picker-status ${error ? "has-error" : ""}`} role={error ? "alert" : "status"}>
        {status || (preview ? "Opcional. JPG, PNG, WebP ou GIF de até 8 MB, mantida só nesta sessão." : "")}
      </p>
    </div>
  )
}
