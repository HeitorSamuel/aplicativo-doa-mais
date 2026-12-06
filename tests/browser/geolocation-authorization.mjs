// Controlled preview and native error fixtures; no real GPS or HTTP 401 checks.
import assert from "node:assert/strict"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--ignore-certificate-errors", "--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests"],
})
const button = (scope, name) => scope.getByRole("button", { name, exact: true })
const errors = []
let passed = 0
const pass = (label) => { passed++; console.log("PASS", label) }
async function enter(page, url = base) {
  const owner = typeof page.page === "function" ? page.page() : page
  owner.setDefaultTimeout(20000)
  await page.goto(url)
  if (await page.locator(".splash").count()) await page.locator(".splash").click()
  await button(page, "Ou entre em sua conta").click()
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("teste@example.com")
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
  await button(page, "Próximo").click()
  await page.locator(".floating-search-sheet").waitFor()
}
try {
  for (const technical of [
    "https://geo-review.makeproxy-c.figma.site",
    "https://geo-review-figmacachedpreview.figma.site",
  ]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })
    await context.route(`${technical}/**`, async (route) => {
      const url = new URL(route.request().url())
      const response = await context.request.get(new URL(url.pathname + url.search, base).href)
      await route.fulfill({ response })
    })
    await context.addInitScript(() => {
      window.__geoCalls = 0
      const native = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation)
      navigator.geolocation.getCurrentPosition = (...args) => { window.__geoCalls++; return native(...args) }
    })
    const host = await context.newPage()
    host.on("pageerror", (error) => errors.push(error.message))
    const hostUrl = new URL("/__geolocation-policy-test", base).href
    await context.route(hostUrl, (route) => route.fulfill({
      contentType: "text/html",
      headers: { "Permissions-Policy": "geolocation=()" },
      body: `<!doctype html><iframe src="${technical}/" style="width:100vw;height:100vh;border:0"></iframe>`,
    }))
    await host.goto(hostUrl)
    const frame = host.frames().find((candidate) => candidate.parentFrame())
    await enter(frame, `${technical}/`)
    assert.equal(await frame.evaluate(() => (document.permissionsPolicy ?? document.featurePolicy).allowsFeature("geolocation")), false)
    const pageCount = context.pages().length
    await button(frame, "Centralizar na minha localização").click()
    const help = frame.getByRole("dialog", { name: "Ative sua localização", exact: true })
    await help.waitFor()
    await help.getByText(/Esta é uma URL técnica/).waitFor()
    assert.equal(await frame.evaluate(() => window.__geoCalls), 0)
    assert.equal(context.pages().length, pageCount)
    assert.equal(await help.locator('a[href*="doa=localizar"]').count(), 0)
    assert.equal(await help.getByRole("button", { name: "Abrir em nova aba e usar localização", exact: true }).count(), 0)
    assert.equal(await frame.locator(".app").getAttribute("class"), "app page-map")
    pass(`Prévia técnica (${new URL(technical).hostname}) permanece no mapa sem popup, link técnico ou pedido de posição bloqueado`)
    await context.unrouteAll({ behavior: "wait" })
    await context.close()
  }

  for (const [code, state] of [[1, "denied"], [2, "unavailable"], [3, "timeout"]]) {
    const failure = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })
    await failure.addInitScript((code) => {
      window.__geoCalls = 0
      navigator.geolocation.getCurrentPosition = (_success, reject) => {
        window.__geoCalls++
        reject({ code, message: code === 1 ? "Unauthorized" : "Controlled test error" })
      }
    }, code)
    const page = await failure.newPage()
    page.on("pageerror", (error) => errors.push(error.message))
    const applicationRequests = []
    page.on("request", (request) => {
      if (new URL(request.url()).origin === new URL(base).origin) applicationRequests.push(new URL(request.url()).pathname)
    })
    await enter(page)
    applicationRequests.length = 0
    const count = failure.pages().length
    await button(page, "Centralizar na minha localização").click()
    await page.locator(`.map-location-summary.location-${state}`).waitFor()
    assert.equal(await page.evaluate(() => window.__geoCalls), 1)
    assert.equal(failure.pages().length, count)
    assert.equal(await page.locator(".current-location-marker").count(), 0)
    assert(applicationRequests.every((path) => !/geolocat|\/login|\/auth/.test(path)))
    pass(`Erro nativo ${state} tratado pela API nativa, sem endpoint de autenticação/localização, navegação ou posição fictícia`)
    await failure.close()
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ passed, errors }))
} finally {
  await browser.close()
}
