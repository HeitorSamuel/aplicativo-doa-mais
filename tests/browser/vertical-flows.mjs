// Audit document and local scrolling across the existing mobile journeys.
import assert from "node:assert/strict"
import { join } from "node:path"
const playwright = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const { devices } = playwright
const engine = process.env.DOA_BROWSER || "chromium"
const browser = await playwright[engine].launch(engine === "chromium" ? {
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  ignoreDefaultArgs: ["--hide-scrollbars"],
  args: ["--no-sandbox"],
} : engine === "firefox" ? {
  headless: !process.env.DISPLAY,
  firefoxUserPrefs: { "ui.useOverlayScrollbars": 0, "widget.gtk.overlay-scrollbars.enabled": false },
} : {})
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const cases = [
  { name: "iPhone 14 Pro", width: 402, height: 874, insets: [64, 0, 32, 0], make: true },
  { name: "Pixel 7", width: 412, height: 839, insets: [32, 0, 24, 0] },
  { name: "Galaxy S9+", width: 320, height: 640, insets: [30, 34, 22, 34] },
  { name: "Galaxy S9+ landscape", width: 667, height: 320, insets: [0, 44, 21, 44] },
  { name: "iPhone 14 Pro landscape", width: 740, height: 360, insets: [0, 48, 24, 48], make: true },
].filter(({ name }) => !process.env.DOA_DEVICE || name === process.env.DOA_DEVICE)
const button = (scope, name) => scope.getByRole("button", { name, exact: true })
const errors = []

async function openApp(context, page, device) {
  if (process.env.DOA_AUDIT_FONT_DIR) {
    // Optional local copies of the project's two public faces, so the iframe
    // replay can use the same font metrics even when its origin fails CORS.
    await context.route("https://static.figma.com/font/*", (route) => route.fulfill({
      path: join(process.env.DOA_AUDIT_FONT_DIR, route.request().url().endsWith("/Inter_1") ? "Inter.woff2" : "Dela.woff2"),
      contentType: "font/ttf",
      headers: { "Access-Control-Allow-Origin": "*" },
    }))
  }
  if (device.make) {
    if (engine !== "chromium") {
      // These engines don't expose the iframe's blocked policy to the app
      // through document.featurePolicy. Use the same result a denied prompt returns.
      await context.addInitScript(() => {
        navigator.geolocation.getCurrentPosition = (_success, reject) => reject({ code: 1, message: "Permission denied in test" })
      })
    }
    const origin = "https://vertical-test.makeproxy-c.figma.site"
    await context.route(`${origin}/**`, async (route) => {
      const { pathname, search } = new URL(route.request().url())
      await route.fulfill({ response: await context.request.get(new URL(pathname + search, base).href, { maxRetries: 2 }) })
    })
    const fixture = new URL("/__doa_vertical_preview", base).href
    await context.route(fixture, (route) => route.fulfill({
      contentType: "text/html",
      headers: { "Permissions-Policy": "geolocation=()" },
      body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><iframe src="${origin}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`,
    }))
    await page.goto(fixture)
    return page.frameLocator("iframe")
  }
  await context.addInitScript((insets) => {
    const apply = () => ["top", "right", "bottom", "left"].forEach((edge, i) => {
      document.documentElement.style.setProperty(`--device-safe-${edge}`, `${insets[i]}px`)
    })
    if (document.documentElement) apply()
    else document.addEventListener("DOMContentLoaded", apply, { once: true })
    // This exercises the in-app denied flow without a hardware prompt.
    navigator.geolocation.getCurrentPosition = (_success, reject) => reject({ code: 1, message: "Permission denied in test" })
  }, device.insets)
  await page.goto(base)
  return page
}

async function waitForIndicator(locator, width, label) {
  const state = await locator.evaluate(async (element, width) => {
    const end = performance.now() + 1500
    const read = () => element.hasAttribute("data-hide-vertical-indicator")
    let hidden = read()
    while (hidden !== (width === "none") && performance.now() < end) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      hidden = read()
    }
    return { hidden, width: getComputedStyle(element).scrollbarWidth }
  }, width)
  assert.equal(state.hidden, width === "none", `${label}: unexpected indicator policy`)
  if (width === "none") assert.equal(state.width, "none", `${label}: vertical indicator is not hidden`)
}

async function checkScroll(locator, label, expectation = "auto") {
  await waitForIndicator(locator, "none", label)
  const state = await locator.evaluate((element) => {
    const range = element.scrollHeight - element.clientHeight
    const before = element.scrollTop
    element.scrollTop = before === 0 ? 60 : 0
    const moved = Math.abs(element.scrollTop - before)
    element.scrollTop = before
    return { range, moved, overflow: getComputedStyle(element).overflowY }
  })
  if (expectation === "fit") assert(state.range <= 1 && state.moved <= 1, `${label} should fit: ${JSON.stringify(state)}`)
  if (expectation === "scroll") assert(state.range > 1, `${label} must have longer content in this fixture`)
  if (state.range > 1) assert(state.moved > 0 && !["hidden", "clip"].includes(state.overflow), `${label} cannot scroll: ${JSON.stringify(state)}`)
  return state.range
}

async function checkVisibleScrollports(html, label) {
  await html.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const visible = await html.evaluate((root) => [root, ...root.querySelectorAll("body, #root, .app, .app *")]
    .filter((element) => element.clientHeight > 0 && element.scrollHeight > element.clientHeight)
    .filter((element) => {
      const { overflowY, scrollbarWidth } = getComputedStyle(element)
      return (element === root || /^(auto|scroll)$/.test(overflowY)) &&
        (!element.hasAttribute("data-hide-vertical-indicator") || scrollbarWidth !== "none")
    })
    .map((element) => element.getAttribute("class") || element.tagName))
  assert.deepEqual(visible, [], `${label}: scrollports still showing vertical indicators`)
}

async function checkAxes(page, html, classic) {
  await html.evaluate((root) => {
    // Exercise the real scrollport policy with vertical, horizontal and dual
    // content, including resizing the same scrollport back to vertical only.
    const box = document.createElement("div")
    box.id = "test-scroll-axes"
    box.className = "sheet-content"
    box.tabIndex = 0
    box.style.cssText = "position:fixed;left:8px;top:8px;overflow:auto;width:140px;height:100px;z-index:100;background:white"
    box.innerHTML = '<div style="width:250px;height:350px"></div>'
    root.querySelector("#root").append(box)
  })
  const box = html.locator("#test-scroll-axes")
  const measure = async (width, height) => {
    await box.locator("div").evaluate((child, [w, h]) => Object.assign(child.style, { width: `${w}px`, height: `${h}px` }), [width, height])
    await waitForIndicator(box, width > 140 ? "auto" : "none", "axis fixture")
    return box.evaluate((node) => {
      node.scrollTo(40, 50)
      return {
        x: node.scrollLeft, y: node.scrollTop, style: getComputedStyle(node).scrollbarWidth,
        verticalGutter: node.offsetWidth - node.clientWidth,
        horizontalGutter: node.offsetHeight - node.clientHeight,
      }
    })
  }
  const horizontal = await measure(250, 40)
  if (classic) {
    assert.equal(horizontal.style, "auto")
    assert(horizontal.horizontalGutter > 0, "classic fixture did not retain its horizontal bar")
    await box.evaluate((node) => { node.scrollLeft = 0 })
    const { x, y, height } = await box.boundingBox()
    const barY = y + height - horizontal.horizontalGutter / 2
    await page.mouse.move(x + 25, barY)
    await page.mouse.down()
    await page.mouse.move(x + 75, barY, { steps: 5 })
    await page.mouse.up()
    assert(await box.evaluate((node) => node.scrollLeft) > 0, "horizontal scrollbar thumb cannot be dragged")
  }
  const dual = await measure(250, 350)
  const vertical = await measure(80, 350)
  assert.deepEqual([horizontal.x, horizontal.y], [40, 0])
  assert.deepEqual([dual.x, dual.y, dual.style], [40, 50, horizontal.style])
  assert.equal(dual.horizontalGutter, horizontal.horizontalGutter)
  assert.deepEqual([vertical.x, vertical.y, vertical.style, vertical.verticalGutter], [0, 50, "none", 0])
  await box.evaluate((node) => { node.scrollTop = 0 })
  await box.press("PageDown")
  const keyboardMoved = await box.evaluate(async (node) => {
    const end = performance.now() + 1000
    while (node.scrollTop === 0 && performance.now() < end) await new Promise((resolve) => requestAnimationFrame(resolve))
    return node.scrollTop > 0
  })
  assert(keyboardMoved, "vertical scrolling by keyboard stopped")
  await box.evaluate((node) => node.remove())
}

async function swipe(cdp, target, label) {
  const bounds = await target.boundingBox()
  const viewport = await target.evaluate(() => innerHeight)
  assert(bounds, `${label}: missing scrollport for touch`)
  const top = Math.max(0, bounds.y)
  const bottom = Math.min(viewport, bounds.y + bounds.height)
  const x = Math.round(bounds.x + bounds.width * .5)
  const distance = Math.floor((bottom - top) * .6)
  assert(distance >= 24, `${label}: not enough space to test a swipe`)
  const start = Math.floor(bottom - (bottom - top) * .15)
  const original = await target.evaluate((node) => {
    const original = node.scrollTop
    node.scrollTop = 0
    return original
  })
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: start }] })
  for (let i = 1; i <= 6; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: start - Math.round(distance * i / 6) }] })
  }
  const moved = await target.evaluate((node) => node.scrollTop)
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  assert(moved > 0, `${label}: browser touch gesture did not scroll`)
  await target.evaluate((node, original) => { node.scrollTop = original }, original)
}

async function inspectModal(scope, device, label) {
  const modal = scope.locator("dialog[open]")
  await modal.waitFor()
  const box = await modal.evaluate((dialog) => {
    const { top, bottom } = dialog.getBoundingClientRect()
    return { top, bottom, viewport: innerHeight, background: getComputedStyle(document.documentElement).overflowY }
  })
  assert(box.top >= device.insets[0] - 1 && box.bottom <= box.viewport - device.insets[2] + 1, `${label}: outside safe area`)
  assert.equal(box.background, "hidden", `${label}: only the modal may scroll`)
  return checkScroll(modal, label)
}

try {
  assert(cases.length, "No matching test device")
  for (const device of cases) {
    const { name, width, height, insets, make } = device
    const matchingFonts = process.env.DOA_AUDIT_FONT_DIR && name === "iPhone 14 Pro"
    const context = await browser.newContext({
      ...devices[name], viewport: { width, height }, reducedMotion: "reduce",
      ...(make || engine === "firefox" ? { isMobile: false } : {}),
      ...(engine === "firefox" || (make && engine === "chromium") ? { hasTouch: false } : {}),
    })
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    page.on("pageerror", (error) => errors.push(error.message))
    const scope = await openApp(context, page, device)
    const html = scope.locator("html")
    const modal = scope.locator("dialog[open]")
    const cdp = engine === "chromium" ? await context.newCDPSession(page) : null
    const touch = async (target, label) => {
      if (!cdp) return
      if (make) await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true })
      try { await swipe(cdp, target, label) }
      finally {
        if (make) await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false })
      }
    }
    const close = async () => {
      await modal.press("Escape")
      await modal.waitFor({ state: "hidden" })
      assert.equal(await html.evaluate((root) => getComputedStyle(root).overflowY), "visible")
    }
    const dialog = async (name) => {
      await button(scope, name).click()
      await inspectModal(scope, device, name)
      await close()
    }
    const credentials = async () => {
      await scope.getByRole("textbox", { name: "E-mail", exact: true }).fill("mobile@example.com")
      await scope.getByRole("textbox", { name: "Senha", exact: true }).fill("doamobile123")
    }
    const fitIfMatching = matchingFonts ? "fit" : "auto"
    await scope.locator(".splash").waitFor()
    await checkScroll(html, "splash", "fit")
    await scope.locator(".welcome-copy").waitFor()
    await checkAxes(page, html, make && engine === "chromium")
    await scope.locator(".welcome-copy").evaluate(() => document.fonts.ready.then(() => undefined))
    await checkScroll(html, "welcome", fitIfMatching)
    if (matchingFonts) await page.emulateMedia({ reducedMotion: "no-preference" })
    await button(scope, "Ou entre em sua conta").click()
    await scope.locator(".auth-form").evaluate(() => document.fonts.ready.then(() => undefined))
    if (width < 720) assert.equal(await scope.locator(".auth-form").evaluate((form) => parseFloat(getComputedStyle(form).paddingBottom)), insets[2])
    const loginRange = await checkScroll(html, "login", fitIfMatching)
    await credentials()
    await button(scope, "Próximo").click({ trial: true })
    await button(scope, "Ou cadastre-se").click()
    const signupRange = await checkScroll(html, "cadastro / credenciais", fitIfMatching)
    if (matchingFonts) await page.emulateMedia({ reducedMotion: "reduce" })
    await credentials()
    await button(scope, "Próximo").click()
    const editor = scope.locator(".signup-profile")
    await editor.waitFor()
    assert.equal(await editor.locator("input[type=file]").evaluate((input) => input.offsetWidth), 1, "the hidden avatar input must not take the width of a form field")
    await checkScroll(html, "cadastro / dados do doador", "scroll")
    await touch(html, "cadastro / dados do doador")
    if (width < 720) assert.equal(await editor.evaluate((form) => parseFloat(getComputedStyle(form).paddingBottom)), insets[2])
    await button(editor, "Pular por enquanto").click({ trial: true })
    await button(editor, "Voltar").click()
    await credentials()
    await button(scope, "Próximo").click()
    await editor.getByLabel("Nome", { exact: true }).fill("Doadora de teste")
    await editor.getByLabel("Idade (anos)", { exact: true }).fill("29")
    await editor.getByLabel("Tipo sanguíneo", { exact: true }).selectOption("A+")
    await editor.getByRole("radio", { name: "Sim, já doei" }).check()
    await editor.getByLabel("Quantidade de doações informadas").fill("2")
    await editor.getByLabel("Data da última doação").fill("2023-01-18")
    await button(editor, "Concluir cadastro").click()

    await scope.locator(".leaflet-control-attribution").waitFor()
    await checkScroll(html, "mapa", "fit")
    await button(scope, "Centralizar na minha localização").click()
    if (!make || engine !== "chromium") {
      await scope.locator(".location-status-options summary").click()
      await button(scope, "Ver permissões").click()
    }
    await inspectModal(scope, device, "permissões e localização")
    await button(modal, "Continuar sem localização").click()
    await button(scope, "Configurações do app").click()
    await scope.locator(".app-settings").waitFor()
    if (await inspectModal(scope, device, "configurações do app") > 1) await touch(modal, "configurações do app")
    await checkVisibleScrollports(html, "configurações do app")
    await close()
    await scope.locator(".map-sheet-handle").press("End")
    await checkScroll(scope.locator(".sheet-content"), "lista de coleta", "scroll")
    await touch(scope.locator(".sheet-content"), "lista de coleta")
    await checkVisibleScrollports(html, "lista de coleta")
    await scope.locator(".campaign-venues-list > button").filter({ hasText: "Unicap" }).press("Enter")
    await inspectModal(scope, device, "local eventual / galeria")
    await button(modal, "Ver imagem 3").click()
    await button(modal, "Ver centros de coleta cadastrados").click()
    await scope.locator(".center-row").filter({ hasText: "Hemope" }).press("Enter")
    await inspectModal(scope, device, "hemocentro / orientações")
    await button(modal, "Ver rota no app").click()
    await scope.locator(".route-panel #route-origin").waitFor()
    await scope.locator(".route-panel .map-sheet-handle").press("End")
    await checkScroll(html, "planejador / documento", "fit")
    await checkScroll(scope.locator(".route-panel .sheet-content"), "planejador / painel")
    await scope.locator(".route-panel #route-origin").fill("Unicap")
    await scope.getByRole("listbox", { name: "Sugestões de localidades em Recife" }).waitFor()
    await button(scope, "Voltar ao mapa").click()

    await button(scope, "Meu perfil").click()
    await checkScroll(html, "perfil", "scroll")
    const background = () => scope.locator(".app").evaluate((app) => [scrollY, app.clientWidth])
    const beforeModal = await background()
    await button(scope, "Ver meu perfil público").click()
    await inspectModal(scope, device, "perfil público")
    assert.deepEqual(await background(), beforeModal, "opening modal shifts the background or loses its scrollbar gutter")
    if (make) {
      await page.mouse.move(3, height / 2)
      await page.mouse.wheel(0, 300)
      await page.waitForTimeout(150) // Let the browser deliver the real wheel event.
      assert.deepEqual(await background(), beforeModal, "wheel on the backdrop moved the profile")
    }
    await close()
    assert.deepEqual(await background(), beforeModal, "closing modal shifted the profile")
    for (const name of ["Configurações de Conta", "Preferências", "Favoritos"]) await dialog(name)
    await button(scope, "Informações Pessoais").click()
    await inspectModal(scope, device, "editar perfil")
    await modal.getByLabel("Bairro ou cidade").fill("Boa Vista")
    await button(modal, "Salvar alterações").click()
    await button(scope, "Voltar").click()
    await button(scope, "Dúvidas").click()
    const faqRange = await checkScroll(html, "dúvidas fechadas", fitIfMatching)
    await scope.locator(".faq-item > button").first().click()
    await checkScroll(html, "dúvidas com resposta")
    await scope.locator(".dao-card").click()
    await inspectModal(scope, device, "chat do Dao")
    await modal.getByRole("textbox", { name: "Mensagem", exact: true }).fill("Quero saber onde doar.")
    await button(modal, "Enviar").click()
    await modal.locator(".chat-outgoing").waitFor()
    await checkVisibleScrollports(html, "chat do Dao")
    await close()
    await button(scope, "Voltar").click()

    await button(scope, "Comunidade").click()
    await checkScroll(html, "lista de campanhas")
    const search = scope.getByRole("searchbox", { name: "Pesquisar campanhas" })
    await search.fill("Sem resultado para este termo")
    await checkScroll(html, "campanhas sem resultados", fitIfMatching)
    await search.fill("")
    await button(scope, "Iniciar campanha").click()
    await inspectModal(scope, device, "criar campanha")
    await modal.getByLabel("Nome da campanha").fill("Campanha de teste")
    await modal.getByLabel("Hemocentro ou local de coleta").fill("Recife")
    await modal.getByLabel("Sobre a campanha").fill("Campanha local para o teste de rolagem.")
    await modal.getByRole("checkbox").check()
    await button(modal, "Publicar campanha").click()
    await scope.getByRole("article", { name: "Campanha Campanha de teste", exact: true }).waitFor()
    const campaign = scope.getByRole("article", { name: "Campanha Salve o Miguel", exact: true })
    await campaign.locator(".campaign-main").click()
    await inspectModal(scope, device, "detalhes da campanha")
    await button(modal, "Ver perfil do organizador").click()
    await inspectModal(scope, device, "administrador da campanha")
    await close()
    await button(campaign, "Participar diretamente").click()
    await scope.locator(".group-conversation").waitFor()
    await checkScroll(html, "página da conversa", height >= 839 ? "fit" : "auto")
    await scope.locator(".group-pinned-toggle").click()
    await checkScroll(scope.locator(".group-pinned"), "dados fixados")
    if (await checkScroll(scope.locator(".group-conversation"), "lista da conversa") > 1) {
      await touch(scope.locator(".group-conversation"), "lista da conversa")
    }
    await scope.getByRole("textbox", { name: "Mensagem para o grupo" }).fill("Mensagem do teste móvel")
    await button(scope, "Enviar mensagem").click()
    await scope.locator(".group-bubble-self").getByText("Mensagem do teste móvel").waitFor()
    await dialog("Sair do grupo")
    await button(scope, "Minimizar chat").click()
    await scope.locator(".minimized-campaign-chat").waitFor()
    await checkScroll(html, "campanhas com chat minimizado")
    await button(scope, "Reabrir chat").click()
    await scope.locator(".group-bubble-self").getByText("Mensagem do teste móvel").waitFor()
    await checkVisibleScrollports(html, "chat do grupo")

    console.log(`PASS ${engine} / ${name} ${width}×${height}: login +${loginRange}px / cadastro inicial +${signupRange}px / FAQ +${faqRange}px; jornadas completas${cdp ? " com gestos de toque" : ""}`)
    await context.unrouteAll({ behavior: "wait" })
    await context.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
