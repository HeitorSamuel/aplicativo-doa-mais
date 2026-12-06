import { useState, type ReactNode } from "react"
import {
  bloodTypes, localIsoDate, parseDonorProfile,
  type DonationExperience, type SessionProfile,
} from "../lib/profiles"
import { AvatarPicker } from "./ProfileAvatar"

export type ProfilePatch = Partial<SessionProfile>

const experienceOptions: { value: DonationExperience; label: string }[] = [
  { value: "donated", label: "Sim, já doei" },
  { value: "never", label: "Ainda não doei" },
  { value: "unknown", label: "Prefiro não informar" },
]

export default function ProfileEditor({
  profile, variant, className = "", submitLabel, intro, footer,
  onSave, onAvatarFile, onAvatarRemove,
}: {
  profile: SessionProfile
  variant: "signup" | "full"
  className?: string
  submitLabel: string
  intro?: ReactNode
  footer?: ReactNode
  onSave: (patch: ProfilePatch) => void
  onAvatarFile: (file: File) => string | null
  onAvatarRemove: () => void
}) {
  const full = variant === "full"
  const [experience, setExperience] = useState<DonationExperience>(profile.donationExperience)
  const [error, setError] = useState("")
  const field = (data: FormData, name: string, fallback = "") => String(data.get(name) ?? fallback)
  return (
    <form
      className={`profile-editor profile-editor-${variant} ${className}`}
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const name = field(data, "profile-name").replace(/\s+/g, " ").trim()
        if (!name) {
          setError("Informe seu nome.")
          return
        }
        try {
          const donor = parseDonorProfile({
            age: field(data, "donor-age"),
            status: field(data, "donor-status", profile.activeDonor === null ? "unknown" : profile.activeDonor ? "active" : "inactive"),
            donationCount: field(data, "donation-count"),
            experience,
            lastDonation: field(data, "last-donation"),
            bloodType: field(data, "blood-type"),
            boneMarrow: field(data, "bone-marrow", profile.boneMarrowRegistry === null ? "unknown" : profile.boneMarrowRegistry ? "yes" : "no"),
            neighborhood: field(data, "neighborhood", profile.neighborhood),
            bio: field(data, "bio", profile.bio),
          })
          const patch: ProfilePatch = { ...donor, name }
          if (full) patch.email = field(data, "profile-email").trim()
          setError("")
          onSave(patch)
        } catch (problem) {
          setError(problem instanceof Error ? problem.message : "Revise os dados do perfil.")
        }
      }}
    >
      {intro}
      <fieldset className="profile-editor-section">
        <legend>Foto de perfil</legend>
        <AvatarPicker src={profile.avatarUrl} name={profile.name} onFile={onAvatarFile} onRemove={onAvatarRemove} />
      </fieldset>

      <fieldset className="profile-editor-section">
        <legend>Dados pessoais</legend>
        <label htmlFor="profile-name">Nome</label>
        <input id="profile-name" name="profile-name" required maxLength={80} autoComplete="name"
          defaultValue={full ? profile.name : ""} placeholder="Como você quer ser chamado(a)" />
        {full && (
          <>
            <label htmlFor="profile-email">E-mail (privado)</label>
            <input id="profile-email" name="profile-email" type="email" required autoComplete="email" defaultValue={profile.email} />
          </>
        )}
        <label htmlFor="donor-age">Idade (anos)</label>
        <input id="donor-age" name="donor-age" type="number" inputMode="numeric" min={0} max={120} step={1}
          defaultValue={profile.age ?? ""} placeholder="Não informada" />
        {full && (
          <>
            <label htmlFor="neighborhood">Bairro ou cidade</label>
            <input id="neighborhood" name="neighborhood" maxLength={60} autoComplete="address-level2"
              defaultValue={profile.neighborhood} placeholder="Ex.: Boa Vista, Recife" />
            <label htmlFor="bio">Sobre mim</label>
            <textarea id="bio" name="bio" rows={3} maxLength={160} defaultValue={profile.bio}
              placeholder="Ex.: Doo a cada seis meses e gosto de chamar amigos para campanhas." />
          </>
        )}
      </fieldset>

      <fieldset className="profile-editor-section">
        <legend>Doação de sangue</legend>
        <label htmlFor="blood-type">Tipo sanguíneo</label>
        <select id="blood-type" name="blood-type" defaultValue={profile.bloodType ?? ""}>
          <option value="">Não informado</option>
          {bloodTypes.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <fieldset className="choice-group">
          <legend>Você já doou sangue?</legend>
          <div>
            {experienceOptions.map((option) => (
              <label key={option.value}>
                <input type="radio" name="donation-experience" value={option.value}
                  checked={experience === option.value} onChange={() => setExperience(option.value)} />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {experience !== "never" && (
          <>
            <label htmlFor="donation-count">Quantidade de doações informadas</label>
            <input id="donation-count" name="donation-count" type="number" inputMode="numeric" min={0} max={9999} step={1}
              defaultValue={profile.donationCount || ""} placeholder="Não informada" />
            <label htmlFor="last-donation">Data da última doação</label>
            <input id="last-donation" name="last-donation" type="date" min="1900-01-01" max={localIsoDate(new Date())}
              defaultValue={profile.lastDonation ?? ""} />
          </>
        )}
        {full && (
          <>
            <label htmlFor="donor-status">Status de doador ativo</label>
            <select id="donor-status" name="donor-status" defaultValue={profile.activeDonor === null ? "unknown" : profile.activeDonor ? "active" : "inactive"}>
              <option value="unknown">Não informado</option>
              <option value="active">Ativo</option>
              <option value="inactive">Inativo</option>
            </select>
            <label htmlFor="bone-marrow">Cadastro de doador de medula óssea (REDOME)</label>
            <select id="bone-marrow" name="bone-marrow" defaultValue={profile.boneMarrowRegistry === null ? "unknown" : profile.boneMarrowRegistry ? "yes" : "no"}>
              <option value="unknown">Não informado</option>
              <option value="yes">Sou cadastrado(a)</option>
              <option value="no">Não sou cadastrado(a)</option>
            </select>
          </>
        )}
        <p className="profile-editor-note">
          Informações declaradas por você, sem verificação clínica. Deixe em branco o que não quiser informar.
          {full ? " Escolha o que aparece no perfil público em Preferências." : " Você pode completar ou mudar tudo depois em Perfil."}
        </p>
      </fieldset>
      {error && <p role="alert" className="profile-form-error">{error}</p>}
      <button className="primary" type="submit">{submitLabel}</button>
      {footer}
    </form>
  )
}
