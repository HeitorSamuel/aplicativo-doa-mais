export type PlacePhoto = {
  src: string
  alt: string
  caption: string
  credit: string
  sourceUrl?: string
  licenseUrl?: string
}

const cinVisit: PlacePhoto[] = [1, 2].map((number) => ({
  src: `${import.meta.env.BASE_URL}assets/places/cin-visit-${number}.webp`,
  alt:
    number === 1
      ? "Visita institucional ao Centro de Informática da UFPE"
      : "Apresentação de pesquisa durante visita ao CIn da UFPE",
  caption:
    "CIn · UFPE, visita institucional de 20/07/2023. Registro do local, não de uma campanha de sangue.",
  credit: "MCTI · Wikimedia Commons · CC BY 2.0 · imagem redimensionada",
  sourceUrl: `https://commons.wikimedia.org/wiki/File:20_07_2023_-_Visita_ao_Centro_de_Inform%C3%A1tica_da_Universidade_Federal_de_Pernambuco_%E2%80%93_UFPE_(${
    number === 1 ? "53060796340" : "53060796510"
  }).jpg`,
  licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
}))

const imported = (file: string, name: string): PlacePhoto => ({
  src: `${import.meta.env.BASE_URL}assets/${file}`,
  alt: `Fachada de ${name}`,
  caption:
    "Foto já presente no protótipo original. Data e autoria não informadas no arquivo importado.",
  credit:
    "Acervo importado do projeto · procedência original pendente de confirmação",
})

export const placePhotos: Record<string, PlacePhoto[]> = {
  hemope: [imported("f33da.png", "Hemope")],
  hemato: [imported("2f6f7.png", "Banco de Sangue Hemato")],
  ihene: [
    imported("aa379.png", "Ihene"),
    {
      src: `${import.meta.env.BASE_URL}assets/places/ihene-unidade_central.webp`,
      alt: "Fachada verde da unidade central do Ihene, apresentada no site da instituição",
      caption:
        "Unidade central apresentada pelo Ihene. Fotografia institucional; não informa horários de atendimento.",
      credit: "Site institucional do Ihene · direitos da instituição",
      sourceUrl: "https://ihene.com.br/",
    },
  ],
  "cin-ufpe": cinVisit,
  "ufpe-campus": [
    {
      src: `${import.meta.env.BASE_URL}assets/places/ufpe-cac.webp`,
      alt: "Entrada do Centro de Artes e Comunicação no campus Recife da UFPE",
      caption:
        "Centro de Artes e Comunicação · campus Recife. Referência visual do campus, não o ponto de uma coleta.",
      credit:
        "Rolejarg · Wikimedia Commons · CC BY-SA 4.0 · imagem redimensionada",
      sourceUrl:
        "https://commons.wikimedia.org/wiki/File:Centro_de_Artes_e_Comunica%C3%A7%C3%A3o_da_Universidade_Federal_de_Pernambuco.jpg",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    },
    cinVisit[0],
  ],
  unicap: [1, 2, 3].map((number) => ({
    // Unicap
    src: `${import.meta.env.BASE_URL}assets/places/unicap-${number}.webp`,
    alt:
      number === 1
        ? "Salão da Unicap durante campanha de coleta do Hemope em 2022"
        : `Participação na campanha de doação na Unicap em 2022, fotografia ${number}`,
    caption:
      "Campanha de coleta na Unicap · agosto de 2022. Registro histórico, sem nova data confirmada.",
    credit:
      "Portal da Unicap · registro institucional · direitos da instituição",
    sourceUrl: "https://portal.unicap.br/-/doacao-sangue-unicap-2022-hemope",
  })),
  "alepe-anexo-ii": [1, 2].map((number) => ({
    // Alepe
    src: `${import.meta.env.BASE_URL}assets/places/alepe-${number}.webp`,
    alt:
      number === 1
        ? "Atendimento na campanha Doar para Salvar da Alepe"
        : "Equipe da campanha de doação da Alepe em agosto de 2025",
    caption:
      "Doar para Salvar · Alepe, 12/08/2025. Registro histórico, não uma agenda de atendimento atual.",
    credit: "Alepe · registro institucional · direitos da instituição",
    sourceUrl:
      "https://www.alepe.pe.gov.br/2025/08/12/campanha-para-doacao-de-sangue-ajudara-a-salvar-ate-368-vidas/",
  })),
}

export function galleryIndex(current: number, delta: number, total: number) {
  return total > 0 ? (((current + delta) % total) + total) % total : 0
}
