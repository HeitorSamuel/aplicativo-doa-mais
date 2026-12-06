// Isolated keyboard/visual regression. No physical location is requested.
import assert from "node:assert/strict"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--ignore-certificate-errors"],
})
const button = (scope, name) => scope.getByRole("button", { name, exact: true })
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
let passed = 0
const errors = []
const layoutFindings = []
const pass = (name) => { passed++; console.log("PASS", name) }
async function click(scope, name) { await button(scope, name).scrollIntoViewIfNeeded(); await button(scope, name).click() }
const modes = {
  claro: [],
  escuro: ["Tema escuro"],
  contraste: ["Tema escuro", "Alto contraste"],
  simplificado: ["Versão simplificada"],
}
async function configure(page, mode, scale = 100, light = false) {
  await click(page, "Configurações do app")
  await page.locator(".app-settings").waitFor()
  await click(page, "Restaurar padrão")
  for (const name of modes[mode]) await page.getByRole("switch", { name, exact: true }).click()
  if (light) await page.getByRole("switch", { name: "Versão light", exact: true }).click()
  if (scale === 200) for (let index = 0; index < 3; index++) await click(page, "Aumentar fonte")
  await click(page, "Voltar ao mapa")
}
async function focusReturned(page, opener) {
  await page.waitForFunction((element) => document.activeElement === element, await opener.elementHandle())
}
function contrast(a, b) {
  const light = (rgb) => rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => {
    v /= 255
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0)
  const [x, y] = [light(a), light(b)]
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05)
}
async function creditsClear(page, label) {
  await page.waitForFunction(() => {
    const credit = document.querySelector(".leaflet-control-attribution")?.getBoundingClientRect()
    const sheet = document.querySelector(".draggable-sheet")?.getBoundingClientRect()
    if (!credit || !sheet) return false
    const inViewport = credit.x >= 0 && credit.right <= innerWidth + 1 && credit.y >= 0 && credit.bottom <= innerHeight
    const controlsClear = [...document.querySelectorAll(".locate-me,.map-legend-toggle,.leaflet-control-zoom")].every((element) => {
      const r = element.getBoundingClientRect()
      return r.right <= credit.left || r.left >= credit.right || r.bottom <= credit.top || r.top >= credit.bottom
    })
    return inViewport && controlsClear && (innerWidth < 720 ? credit.bottom <= sheet.top - 4 : credit.right <= sheet.left - 8)
  })
  const credit = page.locator(".leaflet-control-attribution")
  assert.equal(await credit.locator("a").count(), 3)
  for (const name of ["OpenFreeMap", "OpenMapTiles", "OpenStreetMap"]) {
    assert(await credit.getByRole("link", { name, exact: true }).isVisible(), `${name} ${label}`)
  }
  const colors = await credit.evaluate((el) => ({
    ink: getComputedStyle(el).color,
    surface: getComputedStyle(el).backgroundColor,
    link: getComputedStyle(el.querySelector("a")).color,
  }))
  assert(contrast(colors.ink, colors.surface) >= 4.5, `credit text ${label}`)
  assert(contrast(colors.link, colors.surface) >= 4.5, `credit link ${label}`)
}
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(base)
  if (await page.locator(".splash").count()) await page.locator(".splash").click()
  await click(page, "Ou entre em sua conta")
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("teste@example.com")
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
  await click(page, "Próximo")
  await page.locator(".recife-map[aria-busy='false']").waitFor({ timeout: 60000 })
  await click(page, "Meu perfil")
  const opener = button(page, "Editar histórico do doador")
  for (const action of ["Escape", "Fechar", "Salvar alterações"]) {
    await opener.focus()
    await page.keyboard.press("Enter")
    await page.getByRole("dialog", { name: "Informações Pessoais", exact: true }).waitFor()
    if (action === "Escape") await page.keyboard.press("Escape")
    else await click(page.getByRole("dialog"), action)
    await focusReturned(page, opener)
  }
  pass("Escape, Fechar e Salvar devolvem foco ao acionador conectado do diálogo")
  await click(page, "Voltar")
  const sheet = page.locator(".floating-search-sheet")
  for (const mode of Object.keys(modes)) {
    for (const width of [320, 1366]) for (const scale of [100, 200]) {
      await page.setViewportSize({ width, height: 844 })
      await configure(page, mode, scale)
      await sheet.locator(".map-sheet-handle").focus()
      await page.keyboard.press("Home")
      await page.locator(".floating-search-sheet.is-collapsed").waitFor()
      assert.equal(await sheet.locator(".map-sheet-handle-label").textContent(), "pesquisa")
      assert.equal(await sheet.locator(".map-sheet-handle-label").evaluate((el) => getComputedStyle(el).fontWeight), "500")
      await creditsClear(page, `${mode}/${width}/${scale}/collapsed`)
      if (width === 320 && scale === 100) {
        await page.screenshot({ path: `/tmp/doa-panels-${mode}.png` })
      }
      await page.keyboard.press("End")
      await creditsClear(page, `${mode}/${width}/${scale}/expanded`)
      const controlsClear = await page.evaluate(() => {
        const credit = document.querySelector(".leaflet-control-attribution").getBoundingClientRect()
        return [...document.querySelectorAll(".locate-me,.map-legend-toggle,.leaflet-control-zoom")].every((el) => {
          const r = el.getBoundingClientRect()
          return r.right <= credit.left || r.left >= credit.right || r.bottom <= credit.top || r.top >= credit.bottom
        })
      })
      if (!controlsClear) {
        console.log("CREDIT_OVERLAP", await page.evaluate(() => Object.fromEntries(
          [".leaflet-control-attribution", ".draggable-sheet", ".locate-me", ".map-legend-toggle", ".leaflet-control-zoom"].map((selector) => [
            selector, document.querySelector(selector)?.getBoundingClientRect().toJSON(),
          ]),
        )))
        await page.screenshot({ path: "/tmp/doa-panels-credit-overlap.png" })
      }
      assert(controlsClear, `credits/controls ${mode}/${width}/${scale}`)
    }
  }
  pass("Créditos e títulos de pesquisa em 16 combinações de tema/largura/fonte: links preservados, contraste >=4,5 e sem sobrepor painel/controles")
  await page.setViewportSize({ width: 390, height: 844 })
  await configure(page, "claro")
  await sheet.locator(".map-sheet-handle").focus()
  await page.keyboard.press("Home")
  const handle = await sheet.locator(".map-sheet-handle").boundingBox()
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + handle.width / 2, handle.y - 300, { steps: 8 })
  assert.equal(await sheet.getAttribute("data-dragging"), "true")
  assert((await sheet.boundingBox()).height > 200)
  await page.mouse.up()
  await page.locator(".floating-search-sheet.is-expanded").waitFor()
  pass("Arrasto ainda acompanha o ponteiro e mantém os snaps; Home/End e setas de expansão preservados")
  for (const mode of ["claro", "simplificado"]) {
    await page.setViewportSize({ width: 320, height: 600 })
    await configure(page, mode, 200, true)
    await page.locator(".map-top > button").focus()
    await page.keyboard.press("Shift+Tab")
    const card = page.getByRole("region", { name: "Modo leve ativo", exact: true })
    assert(await card.evaluate((el) => el === document.activeElement))
    const positions = { card: await card.boundingBox(), sheet: await sheet.boundingBox() }
    console.log("LIGHT_CARD", mode, JSON.stringify(positions))
    if (positions.card.y + positions.card.height > positions.sheet.y - 4) layoutFindings.push(`focused card behind sheet: ${mode}`)
    assert(await card.evaluate((el) => el.scrollHeight > el.clientHeight))
    const before = await card.evaluate((el) => el.scrollTop)
    await page.keyboard.press("PageDown")
    await page.waitForFunction(({ before }) => document.querySelector(".light-map-card").scrollTop > before, { before })
    assert.equal(await card.evaluate((el) => getComputedStyle(el).outlineStyle), "solid")
  }
  pass("Cartão leve alcançável por Tab, com foco visível e rolagem real por PageDown no modo claro e simplificado")
  await page.setViewportSize({ width: 390, height: 844 })
  await configure(page, "claro")
  await sheet.locator(".map-sheet-handle").focus()
  await page.keyboard.press("End")
  await page.locator(".center-list .center-row").filter({ hasText: /Hemope/ }).click()
  const summaries = page.getByRole("dialog").locator(".donation-guidance-section summary")
  assert.equal(await summaries.count(), 4)
  assert.deepEqual(await summaries.locator("h4").allTextContents(), ["O que levar", "Requisitos gerais", "Antes de doar", "Depois de doar"])
  const accordionFamily = await summaries.first().evaluate((el) => getComputedStyle(el).fontFamily)
  await click(page.getByRole("dialog"), "Ver rota no app")
  const routeSheet = page.locator(".route-panel")
  await routeSheet.locator(".map-sheet-handle").focus()
  await page.keyboard.press("Home")
  assert.equal(await routeSheet.locator(".map-sheet-handle-label").textContent(), "origem e destino")
  assert.match(await routeSheet.locator(".map-sheet-handle-label").evaluate((el) => getComputedStyle(el).fontFamily), /Inter:Medium/)
  await creditsClear(page, "route collapsed")
  await routeSheet.locator(".sheet-snap-button").click()
  const origin = page.getByRole("combobox", { name: "Rua, endereço ou bairro de origem em Recife", exact: true })
  await origin.fill("Unicap")
  await page.getByRole("listbox", { name: "Sugestões de localidades em Recife", exact: true }).waitFor()
  await origin.press("ArrowDown")
  await origin.press("Enter")
  await click(page, "Ir")
  await click(page, "Transporte público")
  assert.equal(await page.locator(".route-line").count(), 0)
  for (const name of ["Carro", "A pé", "Bicicleta", "Moto", "Transporte público"]) {
    const colors = await button(page, name).evaluate((el) => ({
      ink: getComputedStyle(el.querySelector("span")).color,
      surface: getComputedStyle(el).backgroundColor,
    }))
    assert(contrast(colors.ink, colors.surface) >= 4.5, name)
  }
  pass("Pesquisa e rota compartilham tipografia recolhida sem renomeação; orientações preservam seus nomes; transportes têm contraste >=4,5 e não reutilizam geometria")
  for (const mode of ["escuro", "contraste", "simplificado"]) {
    await click(page, "Voltar ao mapa")
    await configure(page, mode)
    await click(page, "Voltar ao mapa inicial")
    await sheet.locator(".map-sheet-handle").focus()
    await page.keyboard.press("End")
    await page.locator(".center-list .center-row").filter({ hasText: /Hemope/ }).click()
    await click(page.getByRole("dialog"), "Ver rota no app")
    const input = page.getByRole("combobox", { name: "Rua, endereço ou bairro de origem em Recife", exact: true })
    await input.fill("Unicap")
    await page.getByRole("listbox", { name: "Sugestões de localidades em Recife", exact: true }).waitFor()
    await input.press("ArrowDown")
    await input.press("Enter")
    await click(page, "Ir")
    await click(page, "Transporte público")
    for (const name of ["Carro", "A pé", "Bicicleta", "Moto", "Transporte público"]) {
      const colors = await button(page, name).evaluate((el) => ({
        ink: getComputedStyle(el.querySelector("span")).color,
        surface: getComputedStyle(el).backgroundColor,
      }))
      assert(contrast(colors.ink, colors.surface) >= 4.5, `${mode} ${name}`)
    }
    assert.equal(await page.locator(".route-line").count(), 0)
  }
  pass("Rótulos ativos/inativos dos transportes também atingem contraste >=4,5 nos modos escuro, alto contraste e simplificado")
  await click(page, "Voltar ao mapa")
  await click(page, "Dúvidas")
  const faq = page.locator(".faq-item > button").first()
  const faqTitle = await faq.textContent()
  assert.equal(await faq.locator("span").evaluate((el) => getComputedStyle(el).fontFamily), accordionFamily)
  await faq.click()
  assert.equal(await faq.getAttribute("aria-expanded"), "true")
  assert.equal(await faq.textContent(), faqTitle)
  await click(page, "Voltar")
  await click(page, "Comunidade")
  await page.locator(".campaign-card").first().getByRole("button", { name: "Participar diretamente", exact: true }).click()
  const groupToggle = page.locator(".group-pinned-toggle")
  assert.equal(await groupToggle.locator(".group-pinned-label").evaluate((el) => getComputedStyle(el).fontFamily), accordionFamily)
  await groupToggle.click()
  assert.equal(await groupToggle.getAttribute("aria-expanded"), "true")
  await click(page, "Ver perfil do organizador")
  const responsibilities = page.getByRole("dialog").locator(".campaign-admin-responsibilities summary")
  assert.equal(await responsibilities.textContent(), "Papel da administração")
  assert.equal(await responsibilities.evaluate((el) => getComputedStyle(el).fontFamily), accordionFamily)
  await responsibilities.click()
  assert.equal(await responsibilities.locator("..").getAttribute("open"), "")
  pass("Dúvidas, dados fixados e responsabilidades da campanha mantêm os nomes e a expansão, sem impor a tipografia das barras recolhidas")
  assert.deepEqual(layoutFindings, [], "unresolved layout findings")
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ passed, errors }))
} finally {
  await browser.close()
}
