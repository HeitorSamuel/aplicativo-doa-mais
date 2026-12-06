import assert from "node:assert/strict"
import { test } from "node:test"
import { initialSessionProfile, organizerProfile } from "../src/lib/profiles.ts"
import { hemopeRecifeInformation, officialDonationGuidance } from "../src/lib/donation-sources.ts"
import { donationGuidance } from "../src/lib/donation.ts"

test("the self-profile starts without a stock photo, independent from the unverified organizer", () => {
  assert.equal(initialSessionProfile.avatarUrl, null)
  assert(!("avatar" in initialSessionProfile))
  const edited = { ...initialSessionProfile, name: "Marina", email: "marina@example.com" }
  assert.equal(edited.avatarUrl, null)
  assert.notEqual(organizerProfile.name, initialSessionProfile.name)
  assert(!("avatar" in organizerProfile))
})

test("Hemope information targets the Recife unit and never presents exceptional hours as a current schedule", () => {
  const source = new URL(hemopeRecifeInformation.sourceUrl)
  assert.equal(source.hostname, "portal.saude.pe.gov.br")
  assert.match(source.pathname, /^\/hemope-recife-/)
  assert.match(hemopeRecifeInformation.address, /Joaquim Nabuco, 171.*Graças/)
  assert.match(hemopeRecifeInformation.sourceNote, /não dos horários atuais/)
  assert.equal(hemopeRecifeInformation.phoneUrl, "tel:08000811535")
  assert.equal(hemopeRecifeInformation.reviewedAt, "2026-11-27")
  assert.match(hemopeRecifeInformation.sourceNote, /sem confirmação telefônica/)
})

test("medical criteria link is explicitly a general Ministry source, not another center's homepage", () => {
  assert.equal(new URL(officialDonationGuidance.url).hostname, "www.gov.br")
  assert.match(officialDonationGuidance.label, /Ministério da Saúde/)
  assert.deepEqual(donationGuidance.map((topic) => topic.id), ["documents", "requirements", "before", "after"])
  assert(donationGuidance.every((topic) => topic.items.length > 0))
})
