// Optional integration suite. See docs/technical-review.md for setup.
// Device coordinates are controlled by Playwright; route responses are NOT mocked.
import assert from "node:assert/strict"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--ignore-certificate-errors"],
})
const errors = []
let passed = 0
const pass = (name) => { passed++; console.log("PASS", name) }
async function enter(app, navigate) {
  if (navigate) await app.goto(base)
  if (await app.locator(".splash").count()) await app.locator(".splash").click()
  await app.getByRole("button", { name: "Ou entre em sua conta", exact: true }).click()
  await app.getByRole("textbox", { name: "E-mail", exact: true }).fill("teste@example.com")
  await app.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
  await app.getByRole("button", { name: "Próximo", exact: true }).click()
  await app.locator(".floating-search-sheet").waitFor()
}
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: "pt-BR",
    permissions: ["geolocation"],
    geolocation: { latitude: -8.057, longitude: -34.892, accuracy: 35 },
    reducedMotion: "reduce",
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on("pageerror", (error) => errors.push(error.message))
  await enter(page, true)
  const input = page.getByRole("combobox", { name: "Rua, endereço, bairro ou local em Recife" })
  const sheet = page.locator(".floating-search-sheet")
  await page.getByRole("button", { name: "Recolher pesquisa", exact: true }).click()
  assert.equal(await input.isVisible(), false)
  assert((await sheet.boundingBox()).height <= 70)
  pass("Painel recolhido libera o mapa e oculta o campo")
  async function dragHandle(dy) {
    const handle = await page.locator(".map-sheet-handle").boundingBox()
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
    await page.mouse.down()
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2 + dy, { steps: 8 })
    await page.mouse.up()
  }
  // Runs while the login toast may still be visible, covering the original regression.
  await dragHandle(-400)
  await page.locator(".is-expanded").waitFor()
  await input.fill("Unicap")
  await page.getByRole("listbox", { name: "Sugestões de localidades em Recife" }).waitFor()
  await dragHandle(350)
  await page.locator(".is-collapsed").waitFor()
  await page.getByRole("button", { name: "Expandir pesquisa", exact: true }).click()
  assert.equal(await input.inputValue(), "Unicap")
  pass("Arraste, clique para reabrir e preservação da pesquisa")
  await page.locator(".address-autocomplete .search-clear").click()
  await page.getByText("Localização atual ativa", { exact: true }).waitFor()
  pass("API nativa aceita a posição controlada de teste, sem posição fictícia no app")
  assert.equal(await sheet.evaluate((el) => getComputedStyle(el).transitionDuration), "0s")
  pass("Movimento reduzido remove a transição")
  await page.getByRole("button", { name: "Recolher pesquisa", exact: true }).click()
  await page.getByRole("button", { name: /Ver local de campanha Unicap/ }).click()
  const dialog = page.locator("dialog[open]")
  const gallery = dialog.locator(".place-gallery")
  await page.waitForFunction(() => document.querySelector(".place-gallery .gallery-viewport > img")?.naturalWidth > 0)
  assert((await gallery.locator(".gallery-viewport > img").getAttribute("src")).includes("unicap-1"))
  await gallery.getByRole("button", { name: "Próxima imagem", exact: true }).click()
  assert((await gallery.locator(".gallery-viewport > img").getAttribute("src")).includes("unicap-2"))
  await gallery.locator(".gallery-viewport").focus()
  await page.keyboard.press("ArrowLeft")
  assert((await gallery.locator(".gallery-viewport > img").getAttribute("src")).includes("unicap-1"))
  const box = await gallery.locator(".gallery-viewport").boundingBox()
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.4)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.4, { steps: 8 })
  await page.mouse.up()
  assert((await gallery.locator(".gallery-viewport > img").getAttribute("src")).includes("unicap-2"))
  assert((await gallery.textContent()).includes("2022"))
  pass("Marcador de campanha abre galeria real com setas, teclado, gesto e legenda histórica")
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click()
  await page.getByRole("button", { name: "Expandir pesquisa", exact: true }).click()
  await page.locator(".center-list .center-row").filter({ hasText: "Ihene" }).click()
  await page.locator("dialog[open] .gallery-count").filter({ hasText: "1 / 2" }).waitFor()
  await page.locator("dialog[open]").getByRole("button", { name: "Próxima imagem", exact: true }).click()
  await page.waitForFunction(() => document.querySelector(".place-gallery .gallery-viewport > img")?.naturalWidth > 0)
  pass("Hemocentro reutiliza galeria e carrega segunda foto")
  await page.locator("dialog[open]").getByRole("button", { name: "Fechar", exact: true }).click()
  await context.setGeolocation({ latitude: -8.1235027, longitude: -34.9033955, accuracy: 25 })
  await page.getByRole("button", { name: "Centralizar na minha localização", exact: true }).click()
  await page.locator(".location-ready small").filter({ hasText: "25 m" }).waitFor()
  await page.locator(".center-list .center-row").filter({ hasText: "Hemope -" }).click()
  await page.locator("dialog[open]").getByRole("button", { name: "Ver rota no app", exact: true }).click()
  await page.getByRole("button", { name: "Ir", exact: true }).click()
  const responsePromise = page.waitForResponse((r) => r.url().startsWith("https://valhalla1.openstreetmap.de/route?"), { timeout: 25000 })
  await page.getByRole("button", { name: "Moto", exact: true }).click()
  const response = await responsePromise
  assert.equal(response.status(), 200)
  const body = await response.json()
  const request = JSON.parse(new URL(response.url()).searchParams.get("json"))
  assert.deepEqual(request.locations[0], { lat: -8.1235027, lon: -34.9033955 })
  assert.equal(body.routes[0].weight_name, "motorcycle")
  await page.locator(".route-metrics").waitFor({ timeout: 20000 })
  assert((await page.locator(".route-line").count()) > 0)
  console.log("LIVE_MOTORCYCLE", { profile: body.routes[0].weight_name, meters: body.routes[0].distance, seconds: body.routes[0].duration })
  pass("Nova posição substitui o cache; moto usa serviço real e exibe geometria/métricas")
  await page.getByRole("button", { name: "Transporte público", exact: true }).click()
  await page.locator(".route-external-mode").waitFor()
  assert.equal(await page.locator(".route-line").count(), 0)
  const link = page.getByRole("link", { name: "Consultar ônibus e metrô no Google Maps", exact: true })
  assert.equal(new URL(await link.getAttribute("href")).searchParams.get("travelmode"), "transit")
  pass("Transporte público externo não reutiliza rota de outra modalidade")
  const desktop = await context.newPage()
  await desktop.setViewportSize({ width: 1366, height: 900 })
  await enter(desktop, true)
  await desktop.getByRole("button", { name: "Recolher pesquisa", exact: true }).click()
  assert((await desktop.locator(".floating-search-sheet").boundingBox()).height <= 70)
  pass("Painel funciona em viewport de notebook")
  await context.close()
  const blocked = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["geolocation"],
    geolocation: { latitude: -8.057, longitude: -34.892 },
    reducedMotion: "reduce",
  })
  const hostUrl = new URL("/__permission-test", base).href
  await blocked.route(hostUrl, (route) => route.fulfill({
    status: 200,
    contentType: "text/html",
    headers: { "Permissions-Policy": "geolocation=()" },
    body: '<!doctype html><iframe src="/" style="width:100vw;height:100vh;border:0"></iframe>',
  }))
  const host = await blocked.newPage()
  await host.goto(hostUrl)
  const frame = host.frames().find((f) => f.parentFrame())
  await enter(frame, false)
  await frame.getByRole("button", { name: "Centralizar na minha localização", exact: true }).click()
  await frame.getByText("Localização bloqueada pelo ambiente", { exact: true }).waitFor()
  await frame.getByRole("button", { name: "Ver permissões", exact: true }).click()
  await frame.getByText("Diagnóstico de localização", { exact: true }).click()
  assert.equal(await frame.evaluate(() => (document.permissionsPolicy ?? document.featurePolicy).allowsFeature("geolocation")), false)
  await frame.getByText("Bloqueia localização", { exact: true }).waitFor()
  pass("Bloqueio real de Permissions-Policy em iframe identificado pelo diagnóstico")
  assert.deepEqual(errors, [])
  pass("Nenhuma exceção de página na jornada principal")
  console.log(JSON.stringify({ passed, errors }))
} finally {
  await browser.close()
}
