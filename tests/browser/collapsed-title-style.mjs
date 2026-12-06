// Reference page omits only the new title-text rule, exposing the original
// control cascade. The actual page is never restyled by this test.
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const css = await readFile("src/panels-attribution.css", "utf8")
const start = css.indexOf("/* Text only:")
const end = css.indexOf(".app[data-theme] .recife-map", start)
assert(start >= 0 && end > start)
const referenceCss = css.slice(0, start) + css.slice(end)
const titleRule = css.slice(start, end)
assert(!/sheet-header|sheet-snap-button|map-sheet-grip|summary|group-pinned|faq-item/.test(titleRule))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox", "--ignore-certificate-errors"] })
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const button = (page, name) => page.getByRole("button", { name, exact: true })
const modes = { claro: [], escuro: ["Tema escuro"], contraste: ["Tema escuro", "Alto contraste"], simplificado: ["Versão simplificada"] }
const errors = []
function contrast(a, b) {
  const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => {
    v /= 255
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  }).reduce((sum, v, index) => sum + v * [.2126, .7152, .0722][index], 0)
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05)
}
async function enter(page) {
  page.setDefaultTimeout(20000)
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(base)
  if (await page.locator(".splash").count()) await page.locator(".splash").click()
  await button(page, "Ou entre em sua conta").click()
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("teste@example.com")
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
  await button(page, "Próximo").click()
  await page.locator(".leaflet-control-attribution").waitFor()
  await page.evaluate(() => document.fonts.ready)
}
async function configure(page, mode, scale) {
  await button(page, "Configurações do app").click()
  await page.locator(".app-settings").waitFor()
  await button(page, "Restaurar padrão").click()
  for (const name of modes[mode]) await page.getByRole("switch", { name, exact: true }).click()
  if (scale === 200) for (let index = 0; index < 3; index++) await button(page, "Aumentar fonte").click()
  await button(page, "Voltar ao mapa").click()
}
async function snapshot(page, collapsed) {
  return page.locator(".draggable-sheet").evaluate((panel, collapsed) => {
    const selectors = ["&", ".sheet-header", ".map-sheet-handle", ".map-sheet-grip", ".sheet-snap-button", ".sheet-snap-button svg"]
    if (!collapsed) selectors.push(".map-sheet-handle-label")
    const properties = ["backgroundColor", "color", "borderTopWidth", "borderTopColor", "borderTopStyle", "borderRadius", "padding", "margin", "gap", "alignItems", "alignSelf", "justifyContent", "position", "transform", "transition", "animation", "fontFamily", "fontSize", "fontWeight", "lineHeight"]
    return Object.fromEntries(selectors.map((selector) => {
      const element = selector === "&" ? panel : panel.querySelector(selector)
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return [selector, {
        rect: [rect.x, rect.y, rect.width, rect.height].map((value) => Math.round(value * 100) / 100),
        style: Object.fromEntries(properties.map((key) => [key, style[key]])),
      }]
    }))
  }, collapsed)
}
async function setSnap(page, key) {
  await page.locator(".draggable-sheet .map-sheet-handle").focus()
  await page.keyboard.press(key)
  await page.locator(`.draggable-sheet.is-${key === "Home" ? "collapsed" : "expanded"}`).waitFor()
}
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })
  const referenceContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })
  await referenceContext.route("**/src/panels-attribution.css*", async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    assert.match(body, /^const __vite__css = .+$/m, "reference requires the existing Vite dev server")
    await route.fulfill({ response, body: body.replace(/^const __vite__css = .+$/m, () => `const __vite__css = ${JSON.stringify(referenceCss)}`) })
  })
  const page = await context.newPage()
  const reference = await referenceContext.newPage()
  await Promise.all([enter(page), enter(reference)])
  let cases = 0
  for (const mode of Object.keys(modes)) for (const scale of [100, 200]) {
    await Promise.all([configure(page, mode, scale), configure(reference, mode, scale)])
    for (const key of ["Home", "End"]) {
      await Promise.all([setSnap(page, key), setSnap(reference, key)])
      assert.deepEqual(await snapshot(page, key === "Home"), await snapshot(reference, key === "Home"), `${mode}/${scale}/${key}: original control appearance and expanded text`)
      if (key === "Home") {
        const title = page.locator(".map-sheet-handle-label")
        assert.equal(await title.textContent(), "pesquisa")
        assert.equal(await title.evaluate((el) => getComputedStyle(el).fontWeight), "500")
        assert.equal(await title.evaluate((el) => getComputedStyle(el).fontSize), `${13 * scale / 100}px`)
        const colors = await title.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el.closest(".draggable-sheet")).backgroundColor])
        assert(contrast(...colors) >= 4.5, `${mode}: title contrast`)
        if (scale === 100) await page.locator(".draggable-sheet").screenshot({ path: `/tmp/doa-title-only-${mode}.png` })
      }
      cases++
    }
  }
  console.log("PASS", cases, "comparações com controles originais: quatro modos, 100/200%, recolhido/expandido")
  await Promise.all([configure(page, "claro", 100), configure(reference, "claro", 100)])
  for (const target of [page, reference]) {
    await setSnap(target, "End")
    await target.locator(".center-row").filter({ hasText: /Hemope/ }).click()
    await button(target.getByRole("dialog"), "Ver rota no app").click()
    await setSnap(target, "Home")
  }
  assert.deepEqual(await snapshot(page, true), await snapshot(reference, true), "route control restored")
  assert.equal(await page.locator(".map-sheet-handle-label").textContent(), "origem e destino")
  assert.equal(await page.locator(".map-sheet-handle-label").evaluate((el) => getComputedStyle(el).fontWeight), "500")
  await page.locator(".sheet-snap-button").click()
  await page.locator(".draggable-sheet.is-expanded").waitFor()
  await page.locator(".sheet-snap-button").click()
  await page.locator(".draggable-sheet.is-collapsed").waitFor()
  const handle = await page.locator(".map-sheet-handle").boundingBox()
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + handle.width / 2, handle.y - 300, { steps: 8 })
  assert.equal(await page.locator(".draggable-sheet").getAttribute("data-dragging"), "true")
  await page.mouse.up()
  await page.locator(".draggable-sheet.is-expanded").waitFor()
  console.log("PASS pesquisa e rota com nomes preservados; seta, teclado e arrasto operacionais")
  const motionContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" })
  const motionPage = await motionContext.newPage()
  await enter(motionPage)
  await setSnap(motionPage, "Home")
  const transition = await motionPage.locator(".draggable-sheet").evaluate((el) => ({ property: getComputedStyle(el).transitionProperty, duration: getComputedStyle(el).transitionDuration }))
  assert(transition.property.includes("height"))
  assert(transition.duration.split(",").some((value) => parseFloat(value) > 0))
  await setSnap(motionPage, "End")
  await motionPage.waitForFunction(() => {
    const sheet = document.querySelector(".draggable-sheet")
    return Math.abs(sheet.getBoundingClientRect().height - parseFloat(sheet.style.height)) < 1
  })
  console.log("PASS transição de altura preservada com movimento normal; cores dos títulos >=4,5 nos quatro modos")
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
