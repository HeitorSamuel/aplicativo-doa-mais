import assert from "node:assert/strict"
import { test } from "node:test"
import {
  adjustDonationCount,
  avatarFileError,
  initialSessionProfile,
  parseDonorProfile,
} from "../src/lib/profiles.ts"

const base = {
  age: "", status: "unknown", donationCount: "", experience: "unknown", lastDonation: "",
  bloodType: "", boneMarrow: "unknown", neighborhood: "", bio: "",
}
const today = new Date("2026-11-27T12:00:00")

test("new profiles start empty: no photo, blood type or donation data and only age/history shareable", () => {
  assert.equal(initialSessionProfile.avatarUrl, null)
  assert.equal(initialSessionProfile.bloodType, null)
  assert.equal(initialSessionProfile.donationExperience, "unknown")
  assert.equal(initialSessionProfile.lastDonation, null)
  assert.deepEqual(initialSessionProfile.publicFields, ["age", "donations"])
})

test("profile photos accept common image types up to 8 MB", () => {
  assert.equal(avatarFileError({ type: "image/jpeg", size: 1_000_000 }), null)
  assert.equal(avatarFileError({ type: "image/webp", size: 8 * 1024 * 1024 }), null)
  assert.match(avatarFileError({ type: "application/pdf", size: 10 }), /JPG, PNG/)
  assert.match(avatarFileError({ type: "image/png", size: 8 * 1024 * 1024 + 1 }), /8 MB/)
})

test("a full donor profile is parsed with blood type, last donation, registry and personal text", () => {
  const parsed = parseDonorProfile({
    ...base, age: "34", status: "active", donationCount: "7", experience: "donated",
    lastDonation: "2026-08-10", bloodType: "O−", boneMarrow: "yes",
    neighborhood: "  Boa   Vista, Recife ", bio: " Doo a cada seis meses. ",
  }, today)
  assert.deepEqual(parsed, {
    age: 34, activeDonor: true, donationCount: 7, donationExperience: "donated",
    lastDonation: "2026-08-10", bloodType: "O−", boneMarrowRegistry: true,
    neighborhood: "Boa Vista, Recife", bio: "Doo a cada seis meses.",
  })
})

test("donation answers stay coherent with the declared experience", () => {
  const never = parseDonorProfile({ ...base, experience: "never", lastDonation: "2026-01-01" }, today)
  assert.equal(never.donationCount, 0)
  assert.equal(never.lastDonation, null)
  assert.throws(() => parseDonorProfile({ ...base, experience: "never", donationCount: "3" }, today), /ainda não doou/)
  assert.throws(() => parseDonorProfile({ ...base, experience: "never", status: "active" }, today), /doador ativo/)
  assert.throws(() => parseDonorProfile({ ...base, experience: "donated", donationCount: "0" }, today), /pelo menos 1/)
  assert.equal(parseDonorProfile({ ...base, donationCount: "2" }, today).donationExperience, "donated")
  assert.equal(parseDonorProfile({ ...base, lastDonation: "2025-03-25" }, today).donationExperience, "donated")
  assert.equal(parseDonorProfile({ ...base, donationCount: "0" }, today).donationExperience, "never")
  assert.equal(parseDonorProfile(base, today).donationExperience, "unknown")
})

test("invalid blood types, dates and oversized texts are rejected", () => {
  assert.throws(() => parseDonorProfile({ ...base, bloodType: "C+" }, today), /tipo sanguíneo/)
  for (const lastDonation of ["2026-02-30", "27/11/2026", "2026-11-28", "1899-12-31"]) {
    assert.throws(() => parseDonorProfile({ ...base, lastDonation }, today), /Última doação/)
  }
  assert.equal(parseDonorProfile({ ...base, lastDonation: "2026-11-27" }, today).lastDonation, "2026-11-27")
  assert.throws(() => parseDonorProfile({ ...base, neighborhood: "x".repeat(61) }, today), /Bairro/)
  assert.throws(() => parseDonorProfile({ ...base, bio: "x".repeat(161) }, today), /Sobre mim/)
  assert.throws(() => parseDonorProfile({ ...base, boneMarrow: "maybe" }, today), /medula/)
})

test("the quick donation counter increments, decrements and never goes below zero", () => {
  const one = adjustDonationCount(initialSessionProfile, 1)
  assert.equal(one.donationCount, 1)
  assert.equal(one.donationExperience, "donated")
  const zero = adjustDonationCount({ ...one, activeDonor: true, lastDonation: "2026-01-01" }, -1)
  assert.equal(zero.donationCount, 0)
  assert.equal(zero.donationExperience, "never")
  assert.equal(zero.lastDonation, null)
  assert.equal(zero.activeDonor, null)
  assert.equal(adjustDonationCount(zero, -1).donationCount, 0)
})
