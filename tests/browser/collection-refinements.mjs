// Device positions and intentional failure responses are controlled only here.
// The four successful route calculations use the real public providers.
import assert from "node:assert/strict"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--ignore-certificate-errors"],
})
let passed = 0
const pass = (name) => { passed++; console.log("PASS", name) }
async function enter(page) {
  await page.goto(base)
  if (await page.locator(".splash").count()) await page.locator(".splash").click()
  await page.getByRole("button", { name: "Ou entre em sua conta", exact: true }).click()
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("teste@example.com")
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
  await page.getByRole("button", { name: "Próximo", exact: true }).click()
  await page.locator(".floating-search-sheet").waitFor()
}
async function openCenter(page, name) {
  const panel = page.locator(".floating-search-sheet")
  await panel.locator(".map-sheet-handle").focus()
  await page.keyboard.press("ArrowUp")
  if (await page.getByRole("button", { name: "Voltar à busca", exact: true }).count()) {
    await page.getByRole("button", { name: "Voltar à busca", exact: true }).click()
  }
  await page.locator(".center-list .center-row").filter({ hasText: name }).click()
  return page.locator("dialog[open]")
}
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    permissions: ["geolocation"], geolocation: { latitude: -8.057, longitude: -34.892, accuracy: 35 },
    reducedMotion: "reduce",
  })
  // Delay the real browser callback, allowing dismissal during a pending request.
  await context.addInitScript(() => {
    const native = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation)
    navigator.geolocation.getCurrentPosition = (success, failure, options) =>
      native((position) => setTimeout(() => success(position), 600), failure, options)
  })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  await enter(page)
  const sheet = page.locator(".floating-search-sheet")
  assert((await sheet.boundingBox()).height <= 150)
  assert.equal(await page.locator(".map-point-legend").count(), 0)
  const locate = await page.getByRole("button", { name: "Centralizar na minha localização", exact: true }).boundingBox()
  const zoom = await page.locator(".leaflet-control-zoom").boundingBox()
  assert(locate.x + locate.width < zoom.x)
  const nav = await page.locator(".map-nav").boundingBox()
  assert(locate.y >= nav.y + nav.height)
  pass("Mapa inicial tem painel compacto e controles essenciais sem sobreposição")
  await page.getByRole("button", { name: "Legenda do mapa", exact: true }).click()
  await page.getByRole("group", { name: "Símbolos do mapa" }).waitFor()
  await page.getByRole("button", { name: "Fechar legenda", exact: true }).click()
  assert.equal(await page.locator(".map-point-legend").count(), 0)
  pass("Legenda é acessível sob demanda, sem ocupar permanentemente a cartografia")
  // No stock portrait: every self-profile surface starts with the same empty avatar.
  assert.equal(await page.locator(".nav-avatar.avatar-empty").count(), 1)
  await page.getByRole("button", { name: "Meu perfil", exact: true }).click()
  assert.equal(await page.locator(".profile-summary .profile-avatar.avatar-empty").count(), 1)
  await page.getByRole("button", { name: "Ver meu perfil público", exact: true }).click()
  assert.equal(await page.locator(".public-profile .avatar-empty").count(), 1)
  await page.locator("dialog[open]").getByRole("button", { name: "Fechar", exact: true }).click()
  await page.getByRole("button", { name: "Informações Pessoais", exact: true }).click()
  await page.getByLabel("Nome", { exact: true }).fill("Marina Teste")
  await page.getByLabel("Tipo sanguíneo", { exact: true }).selectOption("B+")
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click()
  await page.getByRole("button", { name: "Ver meu perfil público", exact: true }).click()
  assert.equal(await page.locator(".public-profile h3").textContent(), "Marina Teste")
  assert.equal(await page.locator(".public-profile .avatar-empty").count(), 1)
  await page.locator("dialog[open]").getByRole("button", { name: "Fechar", exact: true }).click()
  await page.getByRole("button", { name: "Voltar", exact: true }).click()
  assert.equal(await page.locator(".nav-avatar.avatar-empty").count(), 1)
  pass("Navegação, perfil e perfil público usam a mesma foto da sessão e preservam edição do nome/tipo sanguíneo")
  await page.getByRole("button", { name: "Comunidade", exact: true }).click()
  await page.locator(".campaign-main").first().click()
  await page.getByRole("button", { name: "Ver perfil do organizador", exact: true }).click()
  assert.equal(await page.locator(".public-profile h3").textContent(), "Organização da campanha")
  assert.equal(await page.locator(".public-profile img").count(), 0)
  await page.getByRole("img", { name: "Organização sem foto cadastrada" }).waitFor()
  await page.locator("dialog[open]").getByRole("button", { name: "Fechar", exact: true }).click()
  await page.getByRole("button", { name: "Voltar", exact: true }).click()
  pass("Organizador não reutiliza foto, nome nem estatísticas do próprio usuário")
  let dialog = await openCenter(page, "Hemope -")
  const unit = dialog.locator(".donation-unit-information")
  assert.match(await unit.textContent(), /Joaquim Nabuco, 171/)
  const source = dialog.getByRole("link", { name: "Ver comunicado oficial sobre o Hemope Recife (SES-PE)", exact: true })
  assert(new URL(await source.getAttribute("href")).pathname.startsWith("/hemope-recife-"))
  assert.match(await unit.textContent(), /não dos horários atuais/)
  assert.equal(await dialog.locator(".donation-guidance-section[open]").count(), 0)
  assert(await dialog.locator(".donation-guidance-note").isVisible())
  await dialog.locator("[data-topic='documents'] summary").click()
  await dialog.getByText(/Documento oficial com foto/).waitFor()
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click()
  dialog = await openCenter(page, "Ihene")
  assert.equal(await dialog.locator(".donation-unit-information").count(), 0)
  assert.equal(await dialog.locator("[data-topic='documents'][open]").count(), 1)
  const general = dialog.getByRole("link", { name: "Critérios oficiais do Ministério da Saúde", exact: true })
  assert.equal(new URL(await general.getAttribute("href")).hostname, "www.gov.br")
  await dialog.getByRole("button", { name: "Ver todas as orientações", exact: true }).click()
  assert.equal(await dialog.locator(".donation-guidance-section[open]").count(), 4)
  await dialog.getByRole("button", { name: "Recolher orientações", exact: true }).click()
  assert.equal(await dialog.locator(".donation-guidance-section[open]").count(), 0)
  assert(await dialog.locator(".donation-guidance-note").isVisible())
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click()
  pass("Orientações são selecionáveis, lembradas entre visitas na sessão e mantêm segurança visível; links correspondem à unidade")
  dialog = await openCenter(page, "Hemope -")
  await dialog.getByRole("button", { name: "Ver rota no app", exact: true }).click()
  const routePanel = page.locator(".route-panel")
  const carResponse = page.waitForResponse((r) => r.url().startsWith("https://router.project-osrm.org/route/v1/driving/"), { timeout: 25000 })
  await page.getByRole("button", { name: "Ir", exact: true }).click()
  assert.equal((await carResponse).status(), 200)
  await page.locator(".route-metrics").waitFor()
  assert((await routePanel.boundingBox()).height <= 250)
  await page.waitForFunction(() => {
    const route = document.querySelector(".route-line")?.getBoundingClientRect()
    const panel = document.querySelector(".route-panel")?.getBoundingClientRect()
    return route && panel && route.bottom < panel.top - 8 && route.top >= 90
  })
  assert.equal(await page.getByRole("link", { name: "Abrir rota no Google Maps", exact: true }).isVisible(), false)
  pass("Rota real de carro fica inteiramente na área livre do mapa, com métricas internas e sem CTA externo obrigatório")
  await page.getByRole("button", { name: "Ver instruções do trajeto", exact: true }).click()
  await page.locator(".route-directions[open] li").first().waitFor()
  const instructions = await page.locator(".route-directions li").allTextContents()
  assert(instructions.length >= 2)
  await page.getByRole("button", { name: "Ver trajeto completo no mapa", exact: true }).click()
  assert((await routePanel.boundingBox()).height <= 250)
  const pathsBefore = await page.locator(".route-line").count()
  await routePanel.locator(".sheet-snap-button").click()
  assert.equal(await page.locator(".route-line").count(), pathsBefore)
  assert((await routePanel.boundingBox()).height <= 70)
  await routePanel.locator(".sheet-snap-button").click()
  pass("Instruções detalhadas abrem no app; recolher painel não oculta nem apaga o traçado")
  for (const [mode, prefix] of [
    ["A pé", "https://routing.openstreetmap.de/routed-foot/"],
    ["Bicicleta", "https://routing.openstreetmap.de/routed-bike/"],
    ["Moto", "https://valhalla1.openstreetmap.de/route?"],
  ]) {
    const promise = page.waitForResponse((r) => r.url().startsWith(prefix), { timeout: 25000 })
    await page.getByRole("button", { name: mode, exact: true }).click()
    const response = await promise
    assert.equal(response.status(), 200)
    const body = await response.json()
    assert.equal(body.code, "Ok")
    if (mode === "Moto") assert.equal(body.routes[0].weight_name, "motorcycle")
    await page.locator(".route-metrics").waitFor()
    assert((await page.locator(".route-line").count()) > 0)
    pass(`${mode}: cálculo real da modalidade, geometria e métricas exibidos internamente`)
  }
  await page.getByRole("button", { name: "Transporte público", exact: true }).click()
  await page.locator(".route-external-mode").waitFor()
  assert.equal(await page.locator(".route-line").count(), 0)
  const external = page.getByRole("link", { name: "Consultar ônibus e metrô no Google Maps", exact: true })
  assert.equal(new URL(await external.getAttribute("href")).searchParams.get("travelmode"), "transit")
  pass("Transporte público informa limitação e não reutiliza falsamente uma rota de outra modalidade")
  await page.getByRole("button", { name: "Voltar ao mapa", exact: true }).click()
  await context.setGeolocation({ latitude: -8.054, longitude: -34.892, accuracy: 85 })
  await page.getByRole("button", { name: "Centralizar na minha localização", exact: true }).click()
  await page.locator(".location-requesting").waitFor()
  await page.getByRole("button", { name: "Dispensar aviso de localização", exact: true }).click()
  assert.equal(await page.locator(".map-location-summary").count(), 0)
  await page.locator(".current-location-marker[title*='85']").waitFor()
  pass("Dispensar aviso durante a solicitação não cancela a posição que chega depois")
  await page.setViewportSize({ width: 1366, height: 900 })
  assert((await sheet.boundingBox()).width < 420)
  assert(await page.getByRole("button", { name: "Meu perfil", exact: true }).isVisible())
  assert.deepEqual(errors, [])
  pass("Layout de notebook e navegação continuam disponíveis, sem exceções de página na jornada")
  await context.close()
  const broken = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })
  await broken.route("https://tiles.openfreemap.org/**", (route) => route.abort("failed"))
  const failurePage = await broken.newPage()
  await enter(failurePage)
  await failurePage.getByRole("button", { name: "Dispensar aviso do mapa", exact: true }).click()
  assert.equal(await failurePage.locator(".map-connection-status").count(), 0)
  await failurePage.getByRole("button", { name: "Meu perfil", exact: true }).click()
  await failurePage.locator(".profile-summary").waitFor()
  pass("Erro de carregamento cartográfico é dispensável e não bloqueia os menus")
  console.log(JSON.stringify({ passed, errors }))
} finally {
  await browser.close()
}
