// One session record for all self-profile surfaces. Authentication is still a demo.
export const bloodTypes = ["A+", "A−", "B+", "B−", "AB+", "AB−", "O+", "O−"] as const
export type BloodType = (typeof bloodTypes)[number]
export type DonationExperience = "unknown" | "never" | "donated"

export const publicProfileFields = [
  { id: "age", label: "Idade" },
  { id: "bloodType", label: "Tipo sanguíneo" },
  { id: "donations", label: "Histórico de doações" },
  { id: "neighborhood", label: "Bairro ou cidade" },
  { id: "bio", label: "Sobre mim" },
] as const
export type PublicField = (typeof publicProfileFields)[number]["id"]

export type SessionProfile = {
  name: string
  email: string
  // Object URL of a photo chosen by the user in this session; null means no photo.
  avatarUrl: string | null
  age: number | null
  bloodType: BloodType | null
  activeDonor: boolean | null
  donationExperience: DonationExperience
  donationCount: number | null
  lastDonation: string | null
  boneMarrowRegistry: boolean | null
  neighborhood: string
  bio: string
  publicFields: PublicField[]
}

export const initialSessionProfile: SessionProfile = {
  name: "Henrique Leite",
  email: "",
  avatarUrl: null,
  age: null,
  bloodType: null,
  activeDonor: null,
  donationExperience: "unknown",
  donationCount: null,
  lastDonation: null,
  boneMarrowRegistry: null,
  neighborhood: "",
  bio: "",
  publicFields: ["age", "donations"],
}

export const avatarFileTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"]
export const maxAvatarBytes = 8 * 1024 * 1024

export function avatarFileError(file: Pick<File, "type" | "size">) {
  if (!avatarFileTypes.includes(file.type)) return "Escolha uma imagem JPG, PNG, WebP ou GIF."
  if (file.size > maxAvatarBytes) return "A imagem deve ter no máximo 8 MB."
  return null
}

// No verified organizer photograph is available. Never borrow the current user's.
export const organizerProfile = {
  name: "Organização da campanha",
}

export function parseDonorHistory(input: { age: string; status: string; donationCount: string }) {
  const number = (value: string, maximum: number, label: string) => {
    if (!value.trim()) return null
    const parsed = Number(value)
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) {
      throw new Error(`${label}: informe um número inteiro entre 0 e ${maximum}.`)
    }
    return parsed
  }
  if (!["unknown", "active", "inactive"].includes(input.status)) throw new Error("Escolha um status de doador válido.")
  return {
    age: number(input.age, 120, "Idade"),
    donationCount: number(input.donationCount, 9999, "Quantidade de doações"),
    activeDonor: input.status === "unknown" ? null : input.status === "active",
  }
}

const pad = (value: number) => String(value).padStart(2, "0")
export const localIsoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export type DonorProfileInput = {
  age: string
  status: string
  donationCount: string
  experience: string
  lastDonation: string
  bloodType: string
  boneMarrow: string
  neighborhood: string
  bio: string
}

export function parseDonorProfile(input: DonorProfileInput, today = new Date()) {
  const history = parseDonorHistory(input)
  if (!["unknown", "never", "donated"].includes(input.experience)) throw new Error("Escolha se você já doou sangue.")
  if (!["unknown", "yes", "no"].includes(input.boneMarrow)) throw new Error("Escolha uma opção válida para o cadastro de medula.")
  const bloodType = input.bloodType ? bloodTypes.find((type) => type === input.bloodType) : null
  if (bloodType === undefined) throw new Error("Escolha um tipo sanguíneo válido.")

  let lastDonation: string | null = input.lastDonation.trim() || null
  if (lastDonation) {
    const parsed = new Date(`${lastDonation}T12:00:00`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lastDonation) || Number.isNaN(parsed.getTime()) || localIsoDate(parsed) !== lastDonation) {
      throw new Error("Última doação: informe uma data válida.")
    }
    if (lastDonation < "1900-01-01" || lastDonation > localIsoDate(today)) {
      throw new Error("Última doação: a data não pode estar no futuro.")
    }
  }

  let experience = input.experience as DonationExperience
  let donationCount = history.donationCount
  if (experience === "never") {
    if (donationCount) throw new Error("Você indicou que ainda não doou; a quantidade de doações deve ser 0.")
    if (history.activeDonor) throw new Error("Quem ainda não doou não pode se declarar doador ativo.")
    donationCount = 0
    lastDonation = null
  } else if (experience === "donated") {
    if (donationCount === 0) throw new Error("Se você já doou, informe pelo menos 1 doação ou deixe a quantidade em branco.")
  } else if ((donationCount ?? 0) > 0 || lastDonation) {
    experience = "donated"
  } else if (donationCount === 0) {
    if (history.activeDonor) throw new Error("Com 0 doações informadas, o status não pode ser doador ativo.")
    experience = "never"
  }

  const text = (value: string, maximum: number, label: string) => {
    const normalized = value.replace(/\s+/g, " ").trim()
    if (normalized.length > maximum) throw new Error(`${label}: use no máximo ${maximum} caracteres.`)
    return normalized
  }
  return {
    ...history,
    donationCount,
    donationExperience: experience,
    lastDonation,
    bloodType,
    boneMarrowRegistry: input.boneMarrow === "unknown" ? null : input.boneMarrow === "yes",
    neighborhood: text(input.neighborhood, 60, "Bairro ou cidade"),
    bio: text(input.bio, 160, "Sobre mim"),
  }
}

// Quick +/− edit from the profile page keeps the self-declared fields coherent.
export function adjustDonationCount(profile: SessionProfile, delta: 1 | -1): SessionProfile {
  const donationCount = Math.min(9999, Math.max(0, (profile.donationCount ?? 0) + delta))
  if (donationCount > 0) return { ...profile, donationCount, donationExperience: "donated" }
  return {
    ...profile,
    donationCount,
    donationExperience: "never",
    lastDonation: null,
    activeDonor: profile.activeDonor ? null : profile.activeDonor,
  }
}

export const formatDonationDate = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR")
