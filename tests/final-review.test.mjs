import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { recifeTransitSources } from "../src/lib/transit-sources.ts"

test("public transport references official data, not a substitute car-routing API", () => {
  const catalog = new URL(recifeTransitSources.catalogUrl)
  assert.equal(catalog.hostname, "www.granderecife.pe.gov.br")
  assert.equal(catalog.pathname, "/transporte/gtfs/")
  assert.equal(new URL(recifeTransitSources.feedUrl).pathname, "/gtfs/gtfs.zip")
})

test("the Portuguese interface has matching document and build language metadata", () => {
  const shell = readFileSync("index.html", "utf8")
  const configuration = JSON.parse(readFileSync(".figma/make/site.json", "utf8"))
  assert.match(shell, /<html lang="pt-BR">/)
  assert.equal(configuration.language, "pt-BR")
  assert.match(shell, /<title>Dôa\+<\/title>/)
})
