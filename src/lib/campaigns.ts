import { normalizeLocation } from "./recife.ts"

export type Campaign = {
  id: number
  name: string
  count: number
  address: string
  description: string
  galleryId?: string
  createdBy?: "self"
}

export type JoinStatus = "not-joined" | "joined"
export type JoinAction = "join" | "leave"
export type CampaignFilter = "all" | "saved" | "joined"
export type GroupMessage = {
  id: string
  author: string
  role: "organizer" | "participant" | "self"
  text: string
  time: string
}

const address = "R. Joaquim Nabuco, 171 - Graças, Recife - PE, 52011-000"
export const campaigns: Campaign[] = [
  {
    id: 1,
    name: "Salve o Miguel",
    count: 100,
    address,
    galleryId: "hemope",
    description:
      "Uma campanha para reunir doadores de sangue. Converse com os organizadores para confirmar os dados da doação e os requisitos do hemocentro.",
  },
  {
    id: 2,
    name: "Doa Cin",
    count: 85,
    address,
    galleryId: "hemope",
    description:
      "Participe desta mobilização de doação de sangue. Confirme os detalhes com os organizadores antes de doar.",
  },
]

export function changeJoinStatus(
  status: JoinStatus,
  action: JoinAction,
): JoinStatus {
  if (action === "join") return "joined"
  if (action === "leave") return "not-joined"
  return status
}

export function participantCount(campaign: Campaign, status: JoinStatus) {
  return campaign.count + (status === "joined" ? 1 : 0)
}

export function createSampleMessages(campaign: Campaign): GroupMessage[] {
  // A newly published group must not invent other participants or their messages.
  if (campaign.createdBy === "self") return []
  return [
    {
      id: `${campaign.id}-welcome`,
      author: "Organização",
      role: "organizer",
      text: `Bem-vindos ao grupo ${campaign.name}! Os dados da campanha ficam fixados acima. Este espaço é para conversar e tirar dúvidas sobre a participação.`,
      time: "09:00",
    },
    {
      id: `${campaign.id}-participant`,
      author: "Participante",
      role: "participant",
      text: "Posso combinar minha ida ao hemocentro com o pessoal daqui?",
      time: "09:02",
    },
    {
      id: `${campaign.id}-organizer`,
      author: "Organização",
      role: "organizer",
      text: "Sim! Usem o grupo para se organizar. Confirmem os horários com o hemocentro antes de ir. A participação na campanha não agenda uma doação.",
      time: "09:04",
    },
  ]
}

export function appendGroupMessage(
  messages: GroupMessage[],
  status: JoinStatus,
  message: GroupMessage,
) {
  const text = message.text.trim()
  if (status !== "joined" || !text || text.length > 2000) return messages
  return [...messages, { ...message, text }]
}

export function createSessionCampaign(
  id: number,
  input: { name: string; address: string; description: string },
): Campaign {
  const name = input.name.trim()
  const address = input.address.trim()
  const description = input.description.trim()
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Identificador de campanha inválido.")
  if (!name || !address || !description) throw new Error("Preencha nome, local de coleta e descrição.")
  if (name.length > 100 || address.length > 200 || description.length > 2000) throw new Error("Revise o tamanho dos campos da campanha.")
  return { id, name, address, description, count: 0, createdBy: "self" }
}

export function toggleSavedCampaign(savedIds: number[], id: number, all: Campaign[]) {
  if (!all.some((campaign) => campaign.id === id)) return savedIds
  return savedIds.includes(id) ? savedIds.filter((value) => value !== id) : [...savedIds, id]
}

export function filterCampaigns(
  all: Campaign[],
  query: string,
  filter: CampaignFilter,
  savedIds: number[],
  memberships: Record<number, JoinStatus>,
) {
  const key = normalizeLocation(query)
  return all.filter((campaign) =>
    normalizeLocation(`${campaign.name} ${campaign.address} ${campaign.description}`).includes(key) &&
    (filter !== "saved" || savedIds.includes(campaign.id)) &&
    (filter !== "joined" || memberships[campaign.id] === "joined"))
}
