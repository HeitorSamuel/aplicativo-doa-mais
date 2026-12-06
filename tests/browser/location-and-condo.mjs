// Device coordinates are controlled by Playwright. The host page reproduces an
// iframe preview from another origin; it is not the actual Figma host page.
import assert from "node:assert/strict"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const app = process.env.DOA_TEST_URL || "http://localhost:3000"
const hostOrigin = process.env.DOA_HOST_URL || "http://127.0.0.1:3000"
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", headless: true, args: ["--no-sandbox", "--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests"] })
let passed = 0
const pass = (name) => { passed++; console.log("PASS", name) }
async function enter(target) {
  if (await target.locator(".splash").count()) await target.locator(".splash").click()
  await target.getByRole("button", { name: "Ou entre em sua conta", exact: true }).click()
  await target.getByRole("textbox", { name: "E-mail", exact: true }).fill("teste@example.com")
  await target.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
  await target.getByRole("button", { name: "Próximo", exact: true }).click()
  await target.locator(".draggable-sheet").waitFor()
}
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: -8.0395, longitude: -34.9468, accuracy: 40 }, reducedMotion: "reduce" })
  await context.addInitScript(() => {
    window.__geoCalls = 0
    const native = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation)
    navigator.geolocation.getCurrentPosition = (...args) => { window.__geoCalls++; return native(...args) }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(25000)
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(app)
  await enter(page)
  const search = page.getByRole("combobox", { name: "Rua, endereço, bairro ou local em Recife", exact: true })
  for (const query of ["reserva polid", "condominio reserva polidoro"]) {
    await search.fill(query)
    const option = page.getByRole("option").filter({ hasText: /^Reserva Polidoro/ }).first()
    await option.waitFor()
    assert.match(await option.textContent(), /Várzea/)
  }
  await page.getByRole("option").filter({ hasText: /^Reserva Polidoro/ }).first().click()
  await page.locator(".map-origin-summary strong").filter({ hasText: "Reserva Polidoro" }).waitFor()
  pass("“reserva polid” e “condominio reserva polidoro” sugerem Reserva Polidoro (Várzea) e a seleção centraliza o mapa")

  await context.route(`${hostOrigin}/__preview-host`, (route) => route.fulfill({
    status: 200, contentType: "text/html",
    body: `<!doctype html><iframe src="${app}/" style="width:100vw;height:100vh;border:0"></iframe>`,
  }))
  const host = await context.newPage()
  host.on("pageerror", (error) => errors.push(error.message))
  await host.goto(`${hostOrigin}/__preview-host`)
  const frame = host.frames().find((f) => f.parentFrame())
  await enter(frame)
  assert.equal(await frame.evaluate(() => document.featurePolicy?.allowsFeature("geolocation")), false)
  const pageCount = context.pages().length
  await frame.getByRole("button", { name: "Centralizar na minha localização", exact: true }).click()
  const help = frame.getByRole("dialog", { name: "Ative sua localização", exact: true })
  await help.waitFor()
  assert.equal(await frame.evaluate(() => window.__geoCalls), 0)
  assert.equal(context.pages().length, pageCount)
  pass("No iframe sem delegação, o botão mostra o bloqueio real no app sem abrir outra página nem chamar a API proibida")

  const popup = context.waitForEvent("page")
  await help.getByRole("button", { name: "Abrir em nova aba e usar localização", exact: true }).click()
  const standalone = await popup
  standalone.on("pageerror", (error) => errors.push(error.message))
  await standalone.waitForLoadState()
  assert.equal(new URL(standalone.url()).origin, new URL(app).origin)
  await standalone.locator(".draggable-sheet").waitFor()
  await standalone.waitForFunction(() => window.__geoCalls > 0)
  assert.equal(await standalone.evaluate(() => (document.featurePolicy?.allowsFeature("geolocation"))), true)
  pass("A nova aba entra direto no mapa e chama a API nativa de geolocalização (o navegador pode exibir o pedido)")
  await context.grantPermissions(["geolocation"], { origin: app })
  await standalone.getByRole("button", { name: "Centralizar na minha localização", exact: true }).click()
  await standalone.getByText("Localização atual ativa", { exact: true }).waitFor()
  assert.doesNotMatch(standalone.url(), /doa=localizar/)
  pass("Após permitir, a posição controlada pelo teste fica ativa e a marcação temporária sai da URL (não é GPS físico)")

  await context.clearPermissions()
  const denied = await context.newPage()
  await denied.goto(app)
  await enter(denied)
  await denied.getByRole("button", { name: "Centralizar na minha localização", exact: true }).click()
  await denied.getByText("Localização bloqueada neste navegador", { exact: true }).waitFor()
  await denied.getByText(/Você pode liberar Localização nas permissões do site/).first().waitFor()
  await denied.locator(".location-status-options > summary").click()
  await denied.getByRole("button", { name: "Ver permissões", exact: true }).click()
  await denied.getByText(/altere Localização para Permitir/).first().waitFor()
  pass("Em aba própria com permissão recusada, o app explica como liberar Localização (e não notificações)")

  await context.route(`${hostOrigin}/__delegating-host`, (route) => route.fulfill({
    status: 200, contentType: "text/html",
    body: `<!doctype html><iframe allow="geolocation" src="${app}/" style="width:100vw;height:100vh;border:0"></iframe>`,
  }))
  // Chrome attributes a delegated iframe permission to the top-level origin.
  await context.grantPermissions(["geolocation"], { origin: hostOrigin })
  const delegating = await context.newPage()
  await delegating.goto(`${hostOrigin}/__delegating-host`)
  const delegated = delegating.frames().find((f) => f.parentFrame())
  await enter(delegated)
  await delegated.getByRole("button", { name: "Centralizar na minha localização", exact: true }).click()
  await delegated.getByText("Localização atual ativa", { exact: true }).waitFor()
  pass("Quando o hospedeiro delega allow=\"geolocation\", o iframe aceita a posição controlada pelo teste")
  assert.deepEqual(errors, [])
  pass("Nenhuma exceção de página")
  console.log(JSON.stringify({ passed }))
} finally {
  await browser.close()
}
