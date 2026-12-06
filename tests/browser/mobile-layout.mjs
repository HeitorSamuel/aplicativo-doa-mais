// Chromium device emulation + an actual iframe; cutout dimensions are declared
// fixtures, not values obtained from hardware or the Make host UI.
import assert from "node:assert/strict"
const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  ignoreDefaultArgs: ["--hide-scrollbars"],
  args: ["--no-sandbox"],
})
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const button = (scope, name) => scope.getByRole("button", { name, exact: true })
const cases = [
  { name: "make-portrait", preset: "iPhone 14 Pro", viewport: { width: 402, height: 874 }, safe: [64, 0, 32, 0], make: true, flow: true },
  { name: "make-landscape", preset: "iPhone 14 Pro landscape", viewport: { width: 740, height: 360 }, safe: [0, 48, 24, 48], make: true },
  { name: "make-classic-scrollbar", preset: "iPhone 14 Pro", viewport: { width: 402, height: 874 }, safe: [64, 0, 32, 0], make: true, classic: true, flow: true },
  { name: "pixel", preset: "Pixel 7", safe: [32, 0, 24, 0], native: true, flow: true },
  { name: "narrow-safe-width", preset: "Galaxy S9+", viewport: { width: 320, height: 640 }, safe: [30, 34, 22, 34], native: true },
  { name: "short-landscape", preset: "Galaxy S9+ landscape", viewport: { width: 667, height: 320 }, safe: [0, 44, 21, 44], native: true, flow: true },
]
const errors = []

async function checkWidth(scope, label) {
  const issues = await scope.locator(".app").evaluate((app) => {
    const root = document.documentElement
    const available = root.clientWidth
    const issues = []
    // A locked modal can retain the old vertical gutter while the browser
    // reports the full viewport as clientWidth; a smaller body is not overflow.
    if (root.scrollWidth > available || document.body.scrollWidth > available) {
      issues.push(`document: ${root.scrollWidth}, body: ${document.body.scrollWidth}, available: ${available}`)
    }
    for (const element of [app, ...app.querySelectorAll("*")]) {
      // Leaflet's panes deliberately extend past the map; its UI does not.
      // Text fields may scroll their editable value internally.
      if (element.closest(".leaflet-pane, .sr-only")) continue
      const rect = element.getBoundingClientRect()
      if (!rect.width || !rect.height) continue
      const name = element.getAttribute("class") || element.tagName
      if (rect.left < -1 || rect.right > available + 1) issues.push(`${name}: ${rect.left}…${rect.right} vs ${available}`)
      if (!element.clientWidth || element.matches(".leaflet-container, input, textarea, select")) continue
      const isScrollBox = ["auto", "scroll", "hidden"].includes(getComputedStyle(element).overflowX)
      const contentRow = element.matches(".center-meta, .gallery-thumbnails, .donation-counter-controls, .profile-highlights")
      if ((isScrollBox || contentRow) && element.scrollWidth > element.clientWidth + 1) {
        issues.push(`${name}: ${element.scrollWidth}px in ${element.clientWidth}px`)
      }
    }
    return issues
  })
  assert.deepEqual(issues, [], `${label}: horizontal overflow`)
}

async function checkVertical(locator, label) {
  const delta = await locator.evaluate((el) => {
    const start = el.scrollTop
    el.scrollTop = start === 0 ? 80 : 0
    const delta = Math.abs(el.scrollTop - start)
    el.scrollTop = start
    return delta
  })
  assert(delta > 0, `${label}: vertical scrolling should remain available`)
}

async function checkWelcomeVertical(scope, safeBottom) {
  const height = await scope.locator(".welcome-copy").evaluate(async (copy) => {
    await document.fonts.ready
    const root = document.scrollingElement
    return {
      viewport: root.clientHeight,
      scroll: root.scrollHeight,
      contentBottom: copy.getBoundingClientRect().bottom + root.scrollTop,
      paddingBottom: parseFloat(getComputedStyle(copy.parentElement).paddingBottom),
    }
  })
  assert.equal(height.paddingBottom, safeBottom, "mobile welcome should only reserve its safe bottom")
  const needed = Math.max(height.viewport, Math.round(height.contentBottom + safeBottom))
  assert(Math.abs(height.scroll - needed) <= 1, `unexpected document scroll past the last welcome action: ${JSON.stringify(height)}`)
  if (needed > height.viewport + 1) await checkVertical(scope.locator("html"), "welcome on a shorter screen")
}

async function check(scope, selectors, safe, { pointer = false, scroll = false } = {}) {
  for (const selector of selectors) {
    await scope.locator(selector).first().waitFor({ state: "visible" })
    const elements = await scope.locator(selector).all()
    assert(elements.length, `missing ${selector}`)
    for (const el of elements) {
      if (scroll && pointer) await el.click({ trial: true })
      else if (scroll) await el.scrollIntoViewIfNeeded()
      const result = await el.evaluate((node, [top, right, bottom, left]) => {
        const r = node.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return { rect: r.toJSON(), fits: r.width > 0 && r.height > 0 && r.left >= left - 1 && r.right <= innerWidth - right + 1 &&
          r.top >= top - 1 && r.bottom <= innerHeight - bottom + 1, hit: node.contains(hit), hitClass: String(hit?.className) }
      }, safe)
      assert(result.fits && (!pointer || result.hit), `${selector} ${JSON.stringify(result)}`)
    }
  }
}
async function capture(page, name) {
  if (process.env.DOA_SHOTS) await page.screenshot({ path: `${process.env.DOA_SHOTS}/${name}.png` })
}
async function openApp(context, page, device) {
  if (!device.make) {
    if (device.native) await context.addInitScript((insets) => {
      const apply = () => ["top", "right", "bottom", "left"].forEach((edge, i) => {
        document.documentElement.style.setProperty(`--device-safe-${edge}`, `${insets[i]}px`)
      })
      if (document.documentElement) apply()
      else new MutationObserver((_, observer) => {
        if (document.documentElement) { apply(); observer.disconnect() }
      }).observe(document, { childList: true })
    }, device.safe)
    await page.goto(base)
    return page
  }
  const technical = "https://mobile-test.makeproxy-c.figma.site"
  await context.route(`${technical}/**`, async (route) => {
    const url = new URL(route.request().url())
    await route.fulfill({ response: await context.request.get(new URL(url.pathname + url.search, base).href, { maxRetries: 2 }) })
  })
  const host = new URL("/__doa_mobile_preview", base).href
  await context.route(host, (route) => route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><iframe title="Prévia móvel" src="${technical}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`,
  }))
  await page.goto(host)
  return page.frameLocator("iframe")
}
async function snap(scope, name) {
  await scope.locator(".map-sheet-handle").press(name)
  await scope.locator(`.draggable-sheet.is-${name === "End" ? "expanded" : "collapsed"}`).waitFor()
  await scope.locator(".draggable-sheet").evaluate((panel) => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  }))
}
async function mapControls(scope, safe) {
  await check(scope, [".map-top > button", ".map-nav > button", ".locate-me", ".map-legend-toggle", ".leaflet-control-zoom > a", ".sheet-snap-button"], safe, { pointer: true })
  await check(scope, [".draggable-sheet", ".leaflet-control-attribution"], safe)
  const mapScroll = await scope.locator("html").evaluate((root) => root.scrollHeight - root.clientHeight)
  assert.equal(mapScroll, 0, "only the map panel, not the document, should scroll vertically")
  await checkWidth(scope, "map and panel")
}
async function configure(scope, { simple = false, scale = 100, audio = false, light = false } = {}) {
  await button(scope, "Configurações do app").click()
  await button(scope, "Restaurar padrão").click()
  if (simple) await scope.getByRole("switch", { name: "Versão simplificada", exact: true }).click()
  if (light) await scope.getByRole("switch", { name: "Versão light", exact: true }).click()
  if (audio) {
    const toggle = scope.getByRole("switch", { name: "Leitura em voz alta", exact: true })
    if (await toggle.isEnabled()) await toggle.click()
  }
  if (scale === 200) for (let i = 0; i < 3; i++) await button(scope, "Aumentar fonte").click()
  await checkWidth(scope, "settings")
  await button(scope, "Voltar ao mapa").click()
}

try {
  for (const device of cases) {
    const { preset, make, classic, flow, safe, name } = device
    const context = await browser.newContext({
      ...devices[preset], viewport: device.viewport ?? devices[preset].viewport, reducedMotion: "reduce",
      ...(classic ? { isMobile: false, hasTouch: false } : {}),
    })
    const page = await context.newPage()
    page.on("pageerror", (error) => errors.push(error.message))
    page.setDefaultTimeout(15000)
    const scope = await openApp(context, page, device)
    await scope.locator(".splash").waitFor()
    await checkWidth(scope, "splash")
    await scope.locator(".splash").click()
    if (page.viewportSize().width < 720) await checkWelcomeVertical(scope, safe[2])
    await checkWidth(scope, "welcome")
    if (flow && make) {
      await button(scope, "Cadastre-se").click()
    } else {
      await button(scope, "Ou entre em sua conta").click()
    }
    await scope.getByRole("textbox", { name: "E-mail", exact: true }).fill("teste@example.com")
    await scope.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
    await checkWidth(scope, "credentials")
    await check(scope, [".onboarding-logo", ".auth-form .primary"], safe, { scroll: true })
    await button(scope, "Próximo").click()
    if (flow && make) {
      await scope.getByLabel("Nome", { exact: true }).fill("Teste móvel")
      await checkWidth(scope, "signup profile")
      await check(scope, [".signup-profile .primary"], safe, { scroll: true, pointer: true })
      await button(scope, "Concluir cadastro").click()
    }
    await scope.locator(".leaflet-control-attribution").waitFor()
    const insets = await scope.locator(".app").evaluate(() => {
      const style = getComputedStyle(document.documentElement)
      return ["top", "right", "bottom", "left"].map((edge) => parseFloat(style.getPropertyValue(`--safe-${edge}`)))
    })
    assert.deepEqual(insets, safe, `${name} safe area`)
    if (make) assert.equal(await scope.locator("html[data-make-device-preview]").count(), 1)
    await snap(scope, "Home")
    await mapControls(scope, safe)
    await configure(scope, { simple: true, scale: 200 })
    await snap(scope, "End")
    await mapControls(scope, safe)
    const campaignLines = await scope.locator(".map-nav").getByText("Campanhas", { exact: true }).evaluate((label) => {
      const range = document.createRange()
      range.selectNodeContents(label)
      return range.getClientRects().length
    })
    assert.equal(campaignLines, 1, `${name}: navigation should wrap buttons rather than break a word`)
    await scope.locator(".recife-map[aria-busy='false']").waitFor()
    const dismiss = button(scope, "Dispensar aviso do mapa")
    if (await dismiss.isVisible()) await dismiss.click()
    await snap(scope, "End")
    const sheetHeight = await scope.locator(".sheet-content").evaluate((el) => el.clientHeight)
    assert(sheetHeight >= 44, `${name}: expanded drawer must leave a touch-sized scroll window (${sheetHeight}px)`)
    await scope.locator(".toast").waitFor({ state: "hidden" })
    await capture(page, `${name}-map`)
    if (classic) await button(scope, "Legenda do mapa").click()
    else await button(scope, "Legenda do mapa").tap()
    await check(scope, [".map-point-legend", ".map-legend-close", ".sheet-snap-button"], safe, { pointer: true })
    await checkWidth(scope, "map legend")
    await button(scope, "Fechar legenda").click()
    if (name === "narrow-safe-width") {
      await snap(scope, "End")
      await checkVertical(scope.locator(".sheet-content"), "collection panel")
      await scope.locator(".campaign-venues-list > button").filter({ hasText: "Unicap" }).press("Enter")
      const dialog = scope.getByRole("dialog")
      await dialog.locator(".gallery-thumbnails > button").nth(2).waitFor()
      await checkWidth(scope, "three-photo gallery in narrow dialog")
      await checkVertical(dialog, "collection venue dialog")
      await button(dialog, "Ver imagem 3").click()
      assert.equal(await button(dialog, "Ver imagem 3").getAttribute("aria-current"), "true")
      await dialog.press("Escape")
    }
    if (name === "short-landscape") {
      await configure(scope, { light: true, simple: true, scale: 200 })
      await snap(scope, "End")
      await check(scope, [".light-map-card", ".sheet-snap-button"], safe, { pointer: true })
      const independent = await scope.locator(".light-map-card").evaluate((card) =>
        card.getBoundingClientRect().right <= document.querySelector(".draggable-sheet").getBoundingClientRect().left)
      assert(independent, "light map card must not sit under the short landscape panel")
      await checkWidth(scope, "light map")
    }
    if (flow) {
      await configure(scope, { audio: true, scale: classic ? 200 : 100 })
      await button(scope, "Meu perfil").click()
      if (classic) {
        const gutter = await scope.locator(".app").evaluate(() => innerWidth - document.documentElement.clientWidth)
        assert.equal(gutter, 0, "the vertical scrollbar must not reserve layout width")
        await checkVertical(scope.locator("html"), "profile page")
      }
      await checkWidth(scope, "profile")
      await check(scope, [".page-header > button"], safe, { pointer: true })
      await button(scope, "Informações Pessoais").click()
      await checkWidth(scope, "profile editor")
      await check(scope, ["dialog[open]", ".modal-heading > button"], safe, { pointer: true })
      await check(scope, ["dialog[open] .profile-editor > .primary"], safe, { pointer: true, scroll: true })
      if (classic) {
        await scope.getByRole("radio", { name: "Sim, já doei", exact: true }).check()
        await scope.getByLabel("Quantidade de doações informadas").fill("9999")
        await button(scope, "Salvar alterações").click()
        assert.match(await scope.locator(".donation-counter-controls strong").textContent(), /9\.999/)
        await checkWidth(scope, "profile counter with 9.999 donations")
      } else await scope.getByRole("dialog").press("Escape")
      if (classic) {
        for (const title of ["Configurações de Conta", "Preferências", "Favoritos", "Ver meu perfil público"]) {
          await button(scope, title).click()
          await scope.locator("dialog[open]").waitFor()
          await checkWidth(scope, title)
          await scope.getByRole("dialog").press("Escape")
        }
      }
      await button(scope, "Voltar").click()
      await button(scope, "Dúvidas").click()
      await check(scope, [".page-header > button"], safe, { pointer: true })
      await scope.locator(".faq-item > button").first().click()
      await checkWidth(scope, "expanded FAQ")
      await scope.locator(".dao-card").click()
      await checkWidth(scope, "Dao chat")
      await check(scope, ["dialog[open] .chat form .primary"], safe, { pointer: true, scroll: true })
      await scope.getByRole("dialog").press("Escape")
      await button(scope, "Voltar").click()
      await button(scope, "Comunidade").click()
      await checkWidth(scope, "campaign listing")
      await check(scope, [".page-header > button"], safe, { pointer: true })
      await button(scope, "Iniciar campanha").click()
      await checkWidth(scope, "new campaign dialog")
      await scope.getByRole("dialog").press("Escape")
      await scope.locator(".campaign-main").first().click()
      await checkWidth(scope, "campaign details")
      await check(scope, ["dialog[open]", ".modal-heading > button"], safe, { pointer: true })
      await scope.getByRole("dialog").press("Escape")
      await scope.locator(".campaign-card").first().getByRole("button", { name: "Participar diretamente", exact: true }).click()
      await scope.locator(".group-header").waitFor()
      await check(scope, [".group-back", ".group-minimize"], safe, { pointer: true })
      const pinnedToggle = scope.locator(".group-pinned-toggle")
      const toggleFits = await pinnedToggle.evaluate((toggle) => {
        const r = toggle.getBoundingClientRect()
        const pinned = toggle.parentElement.getBoundingClientRect()
        const conversation = document.querySelector(".group-conversation").getBoundingClientRect()
        return r.top >= pinned.top && r.bottom <= pinned.bottom && pinned.bottom <= conversation.top + 1
      })
      assert(toggleFits, "pinned details toggle must not be clipped by the log")
      await scope.locator(".group-pinned-toggle").click()
      await checkWidth(scope, "group chat with pinned details")
      if (name === "short-landscape") {
        await checkVertical(scope.locator(".group-conversation"), "group conversation")
      }
      const input = scope.getByRole("textbox", { name: "Mensagem para o grupo", exact: true })
      await input.fill("Teste em tela curta")
      await check(scope, [".group-composer textarea", ".group-composer .primary"], safe, { pointer: true, scroll: true })
      await capture(page, `${name}-chat`)
      await button(scope, "Enviar mensagem").click()
      await scope.locator(".group-bubble-self").getByText("Teste em tela curta").waitFor()
      await checkWidth(scope, "group chat after sending")
      await button(scope, "Minimizar chat").click()
      await checkWidth(scope, "minimized chat")
      await button(scope, "Ir para o mapa").click()
      await snap(scope, "End")
      await scope.locator(".center-row").filter({ hasText: /Hemope/ }).click()
      await checkWidth(scope, "collection center dialog")
      await check(scope, ["dialog[open]", ".modal-heading > button"], safe, { pointer: true })
      await button(scope.getByRole("dialog"), "Ver rota no app").click()
      await scope.locator(".route-map-header").waitFor()
      await snap(scope, "End")
      await check(scope, [".route-map-back", ".leaflet-control-zoom > a", ".sheet-snap-button"], safe, { pointer: true })
      await capture(page, `${name}-route`)
      await check(scope, [".route-panel #route-origin"], safe, { pointer: true, scroll: true })
      await checkWidth(scope, "route planner")
    }
    console.log(`PASS ${name} ${JSON.stringify(page.viewportSize())} · ${preset} · ${flow ? "fluxo completo" : "mapa"}`)
    await context.unrouteAll({ behavior: "wait" })
    await context.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
