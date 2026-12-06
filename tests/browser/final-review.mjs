// Optional integration/a11y checks. No coordinates, accounts or messages are
// obtained from a physical device, and no remote campaign backend is simulated.
import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const { default: AxeBuilder } = await import(process.env.AXE_PLAYWRIGHT_MODULE || "@axe-core/playwright")
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--ignore-certificate-errors"],
})
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const button = (scope, name) => scope.getByRole("button", { name, exact: true })
const dialog = (page) => page.getByRole("dialog")
const audits = []
const errors = []
const findings = []
let passed = 0
const pass = (label) => { passed++; console.log("PASS", label) }
async function click(scope, name) {
  await button(scope, name).scrollIntoViewIfNeeded()
  await button(scope, name).click()
}
async function enter(page) {
  page.setDefaultTimeout(20000)
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(base)
  if (await page.locator(".splash").count()) await page.locator(".splash").click()
  await click(page, "Ou entre em sua conta")
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("teste@example.com")
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
}
async function audit(page, label) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
  const record = {
    label,
    violations: result.violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map((node) => node.target) })),
    incomplete: result.incomplete.map(({ id, nodes }) => ({ id, count: nodes.length })),
  }
  audits.push(record)
  console.log("AXE", JSON.stringify(record))
}
async function fits(page, label, modal = false) {
  const geometry = await page.evaluate((modal) => {
    const element = modal ? document.querySelector("dialog[open]") : document.documentElement
    return element && { scroll: element.scrollWidth, available: modal ? element.clientWidth : innerWidth }
  }, modal)
  assert(geometry && geometry.scroll <= geometry.available + 1, `${label}: ${JSON.stringify(geometry)}`)
}
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })
  const page = await context.newPage()
  await enter(page)
  assert.equal(await page.locator("html").getAttribute("lang"), "pt-BR")
  assert.equal(await page.title(), "Dôa+")
  await audit(page, "login/light")
  await click(page, "Próximo")
  await page.locator(".floating-search-sheet").waitFor()
  console.log("ENVIRONMENT_ONLY", await page.evaluate(async () => ({
    secure: isSecureContext,
    api: !!navigator.geolocation,
    embedded: self !== top,
    policy: (document.permissionsPolicy ?? document.featurePolicy)?.allowsFeature("geolocation") ?? null,
    permission: (await navigator.permissions.query({ name: "geolocation" })).state,
  })))
  await audit(page, "map/light")
  const settings = button(page, "Configurações do app")
  await settings.focus()
  await page.keyboard.press("Enter")
  await page.getByRole("dialog", { name: "Configurações", exact: true }).waitFor()
  await page.locator(".app-settings").waitFor()
  for (let index = 0; index < 24; index++) {
    await page.keyboard.press("Tab")
    // Native Chromium dialogs may let Tab visit browser chrome. Background page
    // controls must never become focused while the modal is open.
    assert(await dialog(page).evaluate((element) => !document.hasFocus() || element.contains(document.activeElement)), "no background control receives focus")
  }
  const visual = page.getByRole("switch", { name: "Avisos visuais reforçados", exact: true })
  await visual.focus()
  const before = await visual.getAttribute("aria-checked")
  await page.keyboard.press("Space")
  assert.notEqual(await visual.getAttribute("aria-checked"), before)
  assert.equal(await visual.evaluate((element) => getComputedStyle(element).outlineStyle), "solid")
  await page.keyboard.press("Space")
  await page.keyboard.press("Escape")
  assert.equal(await dialog(page).count(), 0)
  const restored = await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Configurações do app", undefined, { timeout: 2000 }).then(() => true, () => false)
  if (!restored) {
    findings.push("Closing the settings dialog with Escape leaves focus on body instead of the opener")
    console.log("FINDING", findings.at(-1))
  }
  const handle = page.locator(".floating-search-sheet .map-sheet-handle")
  await handle.focus()
  await page.keyboard.press("Home")
  await page.locator(".floating-search-sheet.is-collapsed").waitFor()
  await page.keyboard.press("End")
  await page.locator(".floating-search-sheet.is-expanded").waitFor()
  pass("Idioma/nome da página, diálogo nomeado, fundo não tabulável, Escape, switch por Espaço e painel por teclado; restituição de foco registrada separadamente")
  await click(page, "Configurações do app")
  await audit(page, "settings/light")
  await page.getByRole("switch", { name: "Versão light", exact: true }).click()
  await click(page, "Voltar ao mapa")
  let scale = 100
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 844 })
    for (const root of [16, 24, 32]) {
      await page.evaluate((size) => { document.documentElement.style.fontSize = `${size}px` }, root)
      for (const target of [100, 200]) {
        await click(page, "Configurações do app")
        if (scale !== target) {
          if (target === 100) await click(page, "Restaurar tamanho do texto")
          else for (let index = 0; index < 3; index++) await click(page, "Aumentar fonte")
          scale = target
        }
        const label = `${width}px / root ${root}px / internal ${target}%`
        await fits(page, `settings ${label}`, true)
        await click(page, "Voltar ao mapa")
        await fits(page, `map ${label}`)
        await click(page, "Meu perfil")
        await fits(page, `profile ${label}`)
        if (root === 32) {
          await click(page, "Editar histórico do doador")
          await fits(page, `profile form ${label}`, true)
          await page.getByLabel("Idade (anos)", { exact: true }).fill("34")
          await click(page, "Salvar alterações")
          await page.locator(".donor-history").getByText("34 anos", { exact: true }).waitFor()
          await click(page, "Ver meu perfil público")
          await fits(page, `public profile ${label}`, true)
          await click(dialog(page), "Fechar")
        }
        await click(page, "Voltar")
      }
    }
  }
  pass("24 combinações de 320/390/768/1366px, raiz 16/24/32px e fonte interna 100/200%; perfil, formulários e prévia sem overflow horizontal")
  await page.evaluate(() => { document.documentElement.style.fontSize = "32px" })
  await page.setViewportSize({ width: 320, height: 844 })
  await click(page, "Comunidade")
  await fits(page, "community at combined 400%")
  await page.locator(".campaign-card").first().getByRole("button", { name: "Participar diretamente", exact: true }).click()
  await page.locator(".group-composer").waitFor()
  await fits(page, "chat at combined 400%")
  await click(page, "Minimizar chat")
  pass("Campanhas e chat também mantêm largura de 320px na combinação externa 200% + interna 200%")
  await page.evaluate(() => { document.documentElement.style.fontSize = "16px" })
  await page.setViewportSize({ width: 390, height: 844 })
  await click(page, "Ir para o mapa")
  await click(page, "Configurações do app")
  await click(page, "Restaurar tamanho do texto")
  await click(page, "Voltar ao mapa")
  await click(page, "Meu perfil")
  await audit(page, "profile/light")
  await click(page, "Editar histórico do doador")
  await audit(page, "profile form/light")
  await click(dialog(page), "Fechar")
  await click(page, "Ver meu perfil público")
  await audit(page, "public profile/light")
  await click(dialog(page), "Fechar")
  await click(page, "Voltar")
  await click(page, "Comunidade")
  await audit(page, "community/light")
  await click(page, "Iniciar campanha")
  await audit(page, "new campaign/light")
  await click(dialog(page), "Fechar")
  await page.locator(".campaign-card").first().getByRole("button", { name: "Abrir chat", exact: true }).click()
  await audit(page, "chat/light")
  await click(page, "Minimizar chat")
  await click(page, "Ir para o mapa")
  const sheet = page.locator(".floating-search-sheet")
  await sheet.locator(".map-sheet-handle").focus()
  await page.keyboard.press("End")
  await page.locator(".center-list .center-row").filter({ hasText: "Hemope -" }).click()
  await audit(page, "Hemope/light")
  await dialog(page).getByText(/sem confirmação telefônica/).waitFor()
  await click(dialog(page), "Ver rota no app")
  // Advancing starts the default car request; changing to transit must cancel
  // that preview, not present its geometry as a bus/metro itinerary.
  await page.getByRole("combobox", { name: "Rua, endereço ou bairro de origem em Recife", exact: true }).fill("Unicap")
  await page.getByRole("listbox", { name: "Sugestões de localidades em Recife", exact: true }).waitFor()
  await page.getByRole("option").first().click()
  await click(page, "Ir")
  await click(page, "Transporte público")
  await page.locator(".route-external-mode").waitFor()
  await page.getByRole("link", { name: "Consultar dados oficiais GTFS do Grande Recife", exact: true }).waitFor()
  assert.equal(await page.locator(".route-line").count(), 0)
  await audit(page, "transit external/light")
  await click(page, "Voltar ao mapa")
  for (const theme of ["Tema escuro", "Alto contraste"]) {
    await click(page, "Configurações do app")
    await page.getByRole("switch", { name: theme, exact: true }).click()
    await audit(page, `settings/${theme}`)
    await click(page, "Voltar ao mapa")
    await click(page, "Meu perfil")
    await audit(page, `profile/${theme}`)
    await click(page, "Voltar")
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(audits.flatMap(({ label, violations }) => violations.map((violation) => ({ label, ...violation }))), [], "unresolved automated accessibility violations")
  assert.deepEqual(findings, [], "unresolved accessibility findings")
  pass("Avaliação axe dos estados exercitados e nomes/controles sem violações automáticas; itens inconclusivos registrados, sem certificação WCAG integral")
  console.log(JSON.stringify({ passed, audits: audits.length, errors }))
} finally {
  await writeFile("/tmp/doa-final-accessibility-results.json", JSON.stringify({ audits, findings, errors }, null, 2))
  await browser.close()
}
