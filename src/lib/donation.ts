import type { Coordinates } from "./recife"

type CampaignVenue = {
  id: string
  name: string
  address: string
  position: Coordinates
  status: string
  description: string
  evidence: "historical" | "illustrative"
  sourceUrl: string
  sourceLabel: string
  galleryId: string
}

// Historical records are not a live collection schedule. Map coordinates are
// approximate venue references, not confirmed entrances to temporary collections.
export const campaignVenues: CampaignVenue[] = [
  {
    id: "cin-ufpe",
    galleryId: "cin-ufpe",
    name: "CIn · UFPE",
    address: "Centro de Informática · Campus Recife, Cidade Universitária",
    position: [-8.0555, -34.9513] as Coordinates,
    status: "Sem data confirmada",
    description:
      "Local indicado para campanhas universitárias no protótipo. Não é um hemocentro nem um ponto de coleta permanente.",
    evidence: "illustrative",
    sourceUrl: "https://www.ufpe.br/",
    sourceLabel: "Consultar canais oficiais da UFPE",
  },
  {
    id: "ufpe-campus",
    galleryId: "ufpe-campus",
    name: "UFPE · Campus Recife",
    address: "Campus Recife · Cidade Universitária",
    position: [-8.0512, -34.9508] as Coordinates,
    status: "Agenda a confirmar",
    description:
      "Referência ilustrativa de campanha no campus. O prédio e o ponto exato de uma futura coleta precisam ser confirmados pela organização.",
    evidence: "illustrative",
    sourceUrl: "https://www.ufpe.br/",
    sourceLabel: "Consultar canais oficiais da UFPE",
  },
  {
    id: "unicap",
    galleryId: "unicap",
    name: "Unicap · Universidade Católica de Pernambuco",
    address: "Rua do Príncipe, 526 · Boa Vista, Recife",
    position: [-8.0543, -34.8892],
    status: "Próxima campanha não confirmada",
    description:
      "A Unicap registra uma campanha de coleta do Hemope em seu Salão Receptivo em 2022, com participação da comunidade acadêmica. É um registro histórico, não um serviço permanente ou uma confirmação de nova campanha.",
    evidence: "historical",
    sourceUrl: "https://portal.unicap.br/-/doacao-sangue-unicap-2022-hemope",
    sourceLabel: "Ver registro oficial da campanha na Unicap",
  },
  {
    id: "alepe-anexo-ii",
    galleryId: "alepe-anexo-ii",
    name: "Alepe · Anexo II",
    address: "Rua da União, 383 · Boa Vista, Recife · referência do Anexo II",
    position: [-8.058, -34.8812],
    status: "Próxima campanha não confirmada",
    description:
      "A Alepe registra a campanha Doar para Salvar realizada em 12/08/2025, com coleta do Hemope no hall da Biblioteca do Anexo II. Trata-se de coleta eventual; não há confirmação de atendimento atual ou de uma nova data.",
    evidence: "historical",
    sourceUrl:
      "https://www.alepe.pe.gov.br/2025/08/12/campanha-para-doacao-de-sangue-ajudara-a-salvar-ate-368-vidas/",
    sourceLabel: "Ver registro oficial da campanha na Alepe",
  },
]

export const donationGuidance = [
  {
    id: "documents",
    title: "O que levar",
    items: [
      "Documento oficial com foto, em bom estado, que permita sua identificação. Confirme com a unidade os documentos digitais aceitos.",
      "Se tiver 16 ou 17 anos, confirme previamente a autorização, os documentos e a presença do responsável legal exigidos pela unidade.",
    ],
  },
  {
    id: "requirements",
    title: "Requisitos gerais",
    items: [
      "Estar em boas condições de saúde e pesar pelo menos 50 kg.",
      "Ter de 16 a 69 anos. A primeira doação deve ocorrer antes dos 60 anos; menores de 18 precisam da autorização exigida.",
      "Ter dormido pelo menos 6 horas nas últimas 24 horas. A aptidão é definida pela equipe na triagem, não pelo app.",
    ],
  },
  {
    id: "before",
    title: "Antes de doar",
    items: [
      "Não vá em jejum. Faça uma refeição leve, evite alimentos gordurosos nas 3 horas anteriores e hidrate-se.",
      "Não consuma bebida alcoólica nas 12 horas anteriores à doação.",
      "Informe medicamentos, vacinas, doenças recentes, gestação, amamentação, cirurgias, tatuagens e piercings à triagem. Não suspenda medicamentos por conta própria.",
      "Se estiver com febre ou sintomas de infecção, adie a visita e peça orientação à unidade. Os prazos de impedimento variam conforme a situação.",
    ],
  },
  {
    id: "after",
    title: "Depois de doar",
    items: [
      "Descanse, faça o lanche oferecido e beba líquidos. Siga as orientações da equipe.",
      "Evite esforço físico intenso e carregar peso com o braço da punção nas primeiras horas, conforme orientação da unidade.",
      "Se sentir mal-estar, avise a equipe e não dirija até se recuperar.",
    ],
  },
]
