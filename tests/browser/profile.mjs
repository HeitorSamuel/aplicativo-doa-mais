// Isolated browser validation of the session-only donor profile; no real account or upload.
import assert from "node:assert/strict"
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core")
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--ignore-certificate-errors"],
})
const base = process.env.DOA_TEST_URL || "http://localhost:3000"
const shots = process.env.DOA_SHOTS
let passed = 0
const errors = []
const pass = (name) => { passed++; console.log("PASS", name) }
const button = (scope, name) => scope.getByRole("button", { name, exact: true })
const dialog = (page) => page.locator("dialog[open]")
// 2×2 red PNG used only as a local file fixture.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==", "base64")
const noOverflow = async (page, label) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert(overflow <= 1, `${label}: horizontal overflow ${overflow}px`)
}

async function signup(page) {
  page.setDefaultTimeout(20000)
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(base)
  if (await page.locator(".splash").count()) await page.locator(".splash").click()
  await button(page, "Cadastre-se").click()
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("ana@example.com")
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill("teste123")
  await button(page, "Próximo").click()
  await page.getByRole("heading", { name: "Complete seu perfil de doador" }).waitFor()
}

{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const page = await context.newPage()
  await signup(page)
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Complete seu perfil de doador")
  assert.equal(await page.locator(".donation-illustration").isVisible(), false)
  assert.equal(await page.locator(".signup-profile .avatar-empty").count(), 1)
  await noOverflow(page, "signup step 2")
  if (shots) { await page.waitForTimeout(900); await page.screenshot({ path: `${shots}/doa-signup-perfil.png`, fullPage: true }) }
  pass("Cadastro tem segunda etapa de perfil, com foco no título e avatar vazio")

  await page.locator(".signup-profile input[type=file]").setInputFiles({ name: "eu.png", mimeType: "image/png", buffer: png })
  assert.match(await page.locator(".signup-profile img.profile-avatar").getAttribute("src"), /^blob:/)
  await page.locator(".signup-profile input[type=file]").setInputFiles({ name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") })
  assert.match(await page.locator(".signup-profile [role=alert]").textContent(), /JPG, PNG/)
  assert.match(await page.locator(".signup-profile img.profile-avatar").getAttribute("src"), /^blob:/)
  pass("Usuário escolhe a própria foto; arquivo inválido é recusado sem perder a foto atual")

  await button(page, "Concluir cadastro").click()
  assert(await page.getByRole("heading", { name: "Complete seu perfil de doador" }).isVisible())
  await page.getByLabel("Nome", { exact: true }).fill("Ana Souza")
  await page.getByLabel("Idade (anos)", { exact: true }).fill("28")
  await page.getByLabel("Tipo sanguíneo", { exact: true }).selectOption("A+")
  await page.getByLabel("Sim, já doei", { exact: true }).check()
  await page.getByLabel("Quantidade de doações informadas", { exact: true }).fill("4")
  await page.getByLabel("Data da última doação", { exact: true }).fill("2025-05-10")
  await page.getByLabel("Ainda não doei", { exact: true }).check()
  assert.equal(await page.getByLabel("Quantidade de doações informadas", { exact: true }).count(), 0)
  await page.getByLabel("Sim, já doei", { exact: true }).check()
  await page.getByLabel("Quantidade de doações informadas", { exact: true }).fill("4")
  await page.getByLabel("Data da última doação", { exact: true }).fill("2025-05-10")
  await button(page, "Concluir cadastro").click()
  await page.locator(".floating-search-sheet").waitFor()
  assert.match(await page.locator("img.nav-avatar").getAttribute("src"), /^blob:/)
  pass("Cadastro pergunta nome, idade, tipo sanguíneo, se já doou, quantidade e última doação")

  await button(page, "Meu perfil").click()
  const summary = page.locator(".profile-summary")
  assert.equal(await summary.locator("h2").textContent(), "Ana Souza")
  assert.equal(await summary.locator(".blood-type-highlight strong").textContent(), "A+")
  assert.equal(await summary.locator(".donation-counter strong").textContent(), "4")
  assert.match(await summary.locator(".donor-history").textContent(), /28 anos.*Sim.*4.*10\/05\/2025/)
  await button(page, "Aumentar quantidade de doações").click()
  assert.equal(await summary.locator(".donation-counter strong").textContent(), "5")
  assert.match(await summary.locator(".donor-history").textContent(), /Doações informadas5/)
  await button(page, "Diminuir quantidade de doações").click()
  assert.equal(await summary.locator(".donation-counter strong").textContent(), "4")
  await noOverflow(page, "profile")
  if (shots) { await page.waitForTimeout(4500); await page.screenshot({ path: `${shots}/doa-perfil.png`, fullPage: true }) }
  pass("Perfil destaca o tipo sanguíneo e permite ajustar a quantidade de doações")

  await button(page, "Tipo sanguíneo A+. Editar").click()
  assert.equal(await dialog(page).getByLabel("Tipo sanguíneo", { exact: true }).inputValue(), "A+")
  assert.equal(await dialog(page).getByLabel("Data da última doação", { exact: true }).inputValue(), "2025-05-10")
  await dialog(page).getByLabel("Ainda não doei", { exact: true }).check()
  await dialog(page).getByLabel("Status de doador ativo", { exact: true }).selectOption("active")
  await button(dialog(page), "Salvar alterações").click()
  assert.match(await dialog(page).getByRole("alert").textContent(), /não pode se declarar doador ativo/)
  await dialog(page).getByLabel("Sim, já doei", { exact: true }).check()
  await dialog(page).getByLabel("Bairro ou cidade", { exact: true }).fill("Boa Vista, Recife")
  await dialog(page).getByLabel("Sobre mim", { exact: true }).fill("Doo sangue e chamo amigos para campanhas.")
  await dialog(page).getByLabel("Cadastro de doador de medula óssea (REDOME)", { exact: true }).selectOption("yes")
  await button(dialog(page), "Salvar alterações").click()
  await dialog(page).waitFor({ state: "detached" })
  assert.equal(await summary.locator(".profile-place").textContent(), "Boa Vista, Recife")
  assert.match(await summary.locator(".donor-history").textContent(), /Doador ativo.*Cadastrado\(a\)/)
  pass("Informações Pessoais edita bairro, bio, status e medula com validação coerente")

  await button(page, "Preferências").click()
  await dialog(page).getByLabel("Tipo sanguíneo", { exact: true }).check()
  await dialog(page).getByLabel("Bairro ou cidade", { exact: true }).check()
  await dialog(page).getByLabel("Histórico de doações", { exact: true }).uncheck()
  await button(dialog(page), "Visualizar perfil público").click()
  const preview = await dialog(page).textContent()
  assert.match(preview, /Tipo sanguíneoA\+/)
  assert.match(preview, /Boa Vista, Recife/)
  assert.doesNotMatch(preview, /Doações informadas|ana@example.com|Doo sangue/)
  await button(dialog(page), "Fechar").click()
  assert.equal(await summary.locator(".blood-type-highlight small").textContent(), "Visível no perfil público")
  pass("Usuário escolhe quais dados aparecem no perfil público; e-mail nunca aparece")

  await button(page, "Remover foto").click()
  assert.equal(await summary.locator(".profile-avatar.avatar-empty").count(), 1)
  await button(page, "Voltar").click()
  assert.equal(await page.locator(".nav-avatar.avatar-empty").count(), 1)
  pass("Remover foto deixa o perfil vazio em todas as superfícies")
  await context.close()
}

{
  const context = await browser.newContext({ viewport: { width: 320, height: 693 } })
  const page = await context.newPage()
  await signup(page)
  await noOverflow(page, "signup 320")
  await button(page, "Pular por enquanto").click()
  await page.locator(".floating-search-sheet").waitFor()
  await button(page, "Meu perfil").click()
  assert.equal(await page.locator(".blood-type-highlight strong").textContent(), "Informar")
  assert.equal(await page.locator(".donation-counter strong").textContent(), "—")
  assert(await button(page, "Diminuir quantidade de doações").isDisabled())
  await noOverflow(page, "profile 320")
  pass("Em 320 px a etapa e o perfil cabem sem rolagem horizontal; pular mantém dados não informados")
  await context.close()
}

await browser.close()
assert.deepEqual(errors, [])
console.log(`${passed} profile groups passed`)
