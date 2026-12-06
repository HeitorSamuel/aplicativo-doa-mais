// Insets are declared device fixtures, not measurements from physical hardware.
// This Chromium lacks Emulation.setSafeAreaInsets, so fixtures override only
// the four CSS env-backed custom properties, before the application mounts.
import assert from "node:assert/strict"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--ignore-certificate-errors"],
})
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const button = (scope, name) => scope.getByRole("button", { name, exact: true })
const devices = [
  { name: "sem-recorte", width: 360, height: 780, top: 0, right: 0, bottom: 0, left: 0 },
  { name: "retrato-pequeno", width: 320, height: 693, top: 44, right: 0, bottom: 34, left: 0 },
  { name: "retrato-notch", width: 390, height: 844, top: 59, right: 0, bottom: 34, left: 0 },
  { name: "retrato-grande", width: 430, height: 932, top: 59, right: 0, bottom: 34, left: 0 },
  { name: "paisagem-esquerda", width: 844, height: 390, top: 0, right: 0, bottom: 21, left: 59 },
  { name: "paisagem-direita", width: 844, height: 390, top: 0, right: 59, bottom: 21, left: 0 },
  { name: "paisagem-compacta", width: 667, height: 375, top: 0, right: 44, bottom: 21, left: 44 },
  { name: "paisagem-larga", width: 932, height: 430, top: 0, right: 59, bottom: 21, left: 59 },
]
const modes = { claro: [], escuro: ["Tema escuro"], contraste: ["Tema escuro", "Alto contraste"], simplificado: ["Versão simplificada"] }
const errors = []
async function fixture(context, device) {
  await context.addInitScript((insets) => {
    const apply = () => {
      if (!document.documentElement) return false
      for (const edge of ["top", "right", "bottom", "left"]) document.documentElement.style.setProperty(`--safe-${edge}`, `${insets[edge]}px`)
      return true
    }
    if (!apply()) {
      const observer = new MutationObserver(() => { if (apply()) observer.disconnect() })
      observer.observe(document, { childList: true, subtree: true })
    }
  }, device)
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
}
async function fits(scope, selector, d, label) {
  await scope.locator(selector).first().waitFor({ state: "visible" })
  const rectangles = await scope.locator(selector).evaluateAll((elements) => elements.filter((el) => el.getClientRects().length).map((el) => ({
    class: typeof el.className === "string" ? el.className : el.tagName,
    rect: el.getBoundingClientRect().toJSON(),
  })))
  assert(rectangles.length, `missing ${label}`)
  for (const { class: className, rect: r } of rectangles) {
    assert(r.x >= d.left - 1 && r.right <= d.width - d.right + 1 && r.y >= d.top - 1 && r.bottom <= d.height - d.bottom + 1,
      `${label} ${className}: ${JSON.stringify(r)} / ${JSON.stringify(d)}`)
  }
}
async function mapFits(page, d, label) {
  await fits(page, ".map-top > button,.map-nav,.locate-me,.map-legend-toggle,.leaflet-control-zoom,.draggable-sheet,.leaflet-control-attribution", d, label)
  const y = await page.locator(".locate-me").evaluate((el) => el.getBoundingClientRect().top)
  const rail = await page.locator(".app").evaluate((el) => parseFloat(el.style.getPropertyValue("--map-rail-top")))
  assert(Math.abs(y - rail) < 1, "safe top is counted once, not in CSS and JS twice")
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `horizontal overflow ${label}`)
  const canvas = await page.locator(".map-background").boundingBox()
  assert.equal(canvas.x, 0)
  assert.equal(canvas.y, 0)
  assert.equal(canvas.width, d.width)
  assert.equal(canvas.height, d.height)
}
async function configure(page, mode, scale) {
  await button(page, "Configurações do app").click()
  await page.locator(".app-settings").waitFor()
  await button(page, "Restaurar padrão").click()
  for (const name of modes[mode]) await page.getByRole("switch", { name, exact: true }).click()
  if (scale === 200) for (let index = 0; index < 3; index++) await button(page, "Aumentar fonte").click()
  await button(page, "Voltar ao mapa").click()
}
async function snap(page, key) {
  await page.locator(".draggable-sheet .map-sheet-handle").focus()
  await page.keyboard.press(key)
  await page.locator(`.draggable-sheet.is-${key === "Home" ? "collapsed" : "expanded"}`).waitFor()
  await page.waitForFunction(() => {
    const panel = document.querySelector(".draggable-sheet")
    const measured = parseFloat(document.querySelector(".app").style.getPropertyValue("--map-panel-height"))
    return Math.abs(panel.getBoundingClientRect().height - measured) < 1
  })
}
try {
  let states = 0
  for (const d of devices) {
    const context = await browser.newContext({ viewport: { width: d.width, height: d.height }, isMobile: true, hasTouch: true, reducedMotion: "reduce" })
    await fixture(context, d)
    const page = await context.newPage()
    await enter(page)
    for (const mode of Object.keys(modes)) {
      const scales = ["retrato-notch", "paisagem-larga"].includes(d.name) ? [100, 200] : [100]
      for (const scale of scales) {
        const label = `${d.name}/${mode}/${scale}%`
        await configure(page, mode, scale)
        await snap(page, "Home")
        await mapFits(page, d, label)
        await button(page, "Legenda do mapa").click()
        await fits(page, ".map-point-legend", d, label)
        await button(page, "Fechar legenda").click()
        await snap(page, "End")
        await mapFits(page, d, label)
        await button(page, "Configurações do app").click()
        await fits(page, "dialog[open],dialog[open] .modal-heading > button", d, label)
        await button(page.getByRole("dialog"), "Fechar").click()
        states++
      }
    }
    if (["retrato-notch", "paisagem-esquerda"].includes(d.name)) {
      await configure(page, "claro", 100)
      await page.screenshot({ path: `/tmp/doa-safe-${d.name}.png` })
      await button(page, "Meu perfil").click()
      await fits(page, ".page-header > button", d, "profile header")
      await button(page, "Informações Pessoais").click()
      await fits(page, "dialog[open],dialog[open] .modal-heading > button", d, "profile modal")
      await button(page.getByRole("dialog"), "Fechar").click()
      await button(page, "Voltar").click()
      await button(page, "Comunidade").click()
      await fits(page, ".page-header > button", d, "community header")
      await page.locator(".campaign-card").first().getByRole("button", { name: "Participar diretamente", exact: true }).click()
      await fits(page, ".group-header > button", d, "chat header")
      await page.locator(".group-composer").scrollIntoViewIfNeeded()
      await fits(page, ".group-composer > button", d, "chat composer")
      await button(page, "Minimizar chat").click()
      await button(page, "Ir para o mapa").click()
      await snap(page, "End")
      await page.locator(".center-row").filter({ hasText: /Hemope/ }).click()
      await button(page.getByRole("dialog"), "Ver rota no app").click()
      await page.locator(".route-map-header").waitFor()
      await fits(page, ".route-map-header > button,.route-panel", d, "route header/panel")
      const origin = page.getByRole("combobox", { name: "Rua, endereço ou bairro de origem em Recife", exact: true })
      await origin.fill("Unicap")
      await page.getByRole("listbox", { name: "Sugestões de localidades em Recife", exact: true }).waitFor()
      await origin.press("ArrowDown")
      await origin.press("Enter")
      const response = page.waitForResponse((r) => r.url().startsWith("https://router.project-osrm.org/route/v1/driving/"), { timeout: 30000 })
      await button(page, "Ir").click()
      assert.equal((await response).status(), 200)
      await page.locator(".route-metrics").waitFor()
      await page.waitForFunction((insets) => {
        const route = document.querySelector(".route-line")?.getBoundingClientRect()
        const panel = document.querySelector(".route-panel")?.getBoundingClientRect()
        if (!route || !panel) return false
        const safe = route.left >= insets.left && route.right <= innerWidth - insets.right &&
          route.top >= insets.top && route.bottom <= innerHeight - insets.bottom
        return safe && (innerWidth < 720 ? route.bottom <= panel.top - 4 : route.right <= panel.left - 4)
      }, d)
      await button(page, "Voltar ao mapa").click()
      if (d.name === "retrato-notch") {
        await button(page, "Configurações do app").click()
        const audio = page.getByRole("switch", { name: "Leitura em voz alta", exact: true })
        if (await audio.isEnabled()) await audio.click()
        await button(page, "Voltar ao mapa").click()
        await button(page, "Meu perfil").click()
        if (await page.locator(".audio-toolbar").count()) {
          await fits(page, ".audio-toolbar > button,.page-header > button", d, "audio flow")
          assert.equal(await page.locator(".page-header").evaluate((el) => getComputedStyle(el).paddingTop), "10px", "safe top is not duplicated after audio toolbar")
        }
        await button(page, "Voltar").click()
        for (const rotated of [devices[4], d]) {
          await page.evaluate((insets) => {
            for (const edge of ["top", "right", "bottom", "left"]) document.documentElement.style.setProperty(`--safe-${edge}`, `${insets[edge]}px`)
          }, rotated)
          await page.setViewportSize({ width: rotated.width, height: rotated.height })
          await snap(page, "Home")
          await page.waitForFunction((expected) => {
            const root = document.querySelector(".app")
            const header = document.querySelector(".map-top").getBoundingClientRect()
            const gap = parseFloat(getComputedStyle(root).getPropertyValue("--map-header-gap")) || 30
            const rail = root.dataset.simple === "true" && root.dataset.mapRailReflow === "false"
              ? Math.ceil(header.top)
              : Math.ceil(header.bottom) + 16
            return Math.abs(parseFloat(root.style.getPropertyValue("--map-rail-top")) - rail) < 1
              && Math.abs(header.top - (expected.top + gap)) < 1
          }, rotated)
          await mapFits(page, rotated, "rotation")
        }
      }
    }
    console.log("PASS", d.name, "quatro modos, snaps, legenda, modal e limites seguros")
    await context.close()
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ states, devices: devices.length, errors, physicalDevices: false }))
} finally {
  await browser.close()
}
