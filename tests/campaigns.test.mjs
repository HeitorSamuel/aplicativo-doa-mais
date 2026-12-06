import assert from "node:assert/strict"
import { test } from "node:test"
import {
  appendGroupMessage,
  campaigns,
  changeJoinStatus,
  createSampleMessages,
  participantCount,
  createSessionCampaign,
  filterCampaigns,
  toggleSavedCampaign,
} from "../src/lib/campaigns.ts"

test("participation is immediate and repeated joins cannot create duplicate membership", () => {
  assert.equal(changeJoinStatus("not-joined", "join"), "joined")
  assert.equal(changeJoinStatus("joined", "join"), "joined")
  assert.equal(participantCount(campaigns[0], changeJoinStatus("joined", "join")), 101)
})

test("leaving and joining again requires no approval and keeps counts consistent", () => {
  const left = changeJoinStatus("joined", "leave")
  assert.equal(left, "not-joined")
  assert.equal(participantCount(campaigns[0], left), 100)
  assert.equal(changeJoinStatus(left, "leave"), "not-joined")
  assert.equal(changeJoinStatus(left, "join"), "joined")
})

test("only direct members increase the participant count", () => {
  assert.equal(participantCount(campaigns[0], "not-joined"), 100)
  assert.equal(participantCount(campaigns[0], "joined"), 101)
})

const message = {
  id: "test-message",
  author: "Pessoa",
  role: "self",
  text: "  Olá, grupo!  ",
  time: "10:00",
}
test("only joined participants can send nonempty messages", () => {
  const initial = createSampleMessages(campaigns[0])
  assert.equal(appendGroupMessage(initial, "not-joined", message), initial)
  assert.equal(
    appendGroupMessage(initial, "joined", { ...message, text: "   \n " }),
    initial,
  )
  assert.equal(
    appendGroupMessage(initial, "joined", {
      ...message,
      text: "x".repeat(2001),
    }),
    initial,
  )
  const next = appendGroupMessage(initial, "joined", message)
  assert.equal(next.length, initial.length + 1)
  assert.equal(next.at(-1).text, "Olá, grupo!")
  assert.equal(initial.length, 3)
})

test("each campaign starts with its own illustrative conversation", () => {
  const first = createSampleMessages(campaigns[0])
  const second = createSampleMessages(campaigns[1])
  assert(first[0].text.includes("Salve o Miguel"))
  assert(second[0].text.includes("Doa Cin"))
  assert.notEqual(first[0].id, second[0].id)
  const updated = appendGroupMessage(first, "joined", message)
  assert.equal(updated.length, 4)
  assert.equal(second.length, 3)
})

const input = { name: "  Doação Solidária  ", address: "  Local informado em Recife  ", description: "  Mobilização demonstrativa com detalhes essenciais.  " }
test("a session campaign is immediately usable, normalized and has no invented photos or participants", () => {
  const created = createSessionCampaign(3, input)
  assert.equal(created.name, "Doação Solidária")
  assert.equal(created.address, "Local informado em Recife")
  assert.equal(created.description, input.description.trim())
  assert.equal(created.createdBy, "self")
  assert.equal(created.count, 0)
  assert.equal(created.galleryId, undefined)
  assert.deepEqual(createSampleMessages(created), [])
  assert.equal(participantCount(created, "joined"), 1)
})

test("publication preserves required fields and length limits", () => {
  for (const field of ["name", "address", "description"]) {
    assert.throws(() => createSessionCampaign(3, { ...input, [field]: "   " }), /Preencha/)
  }
  assert.throws(() => createSessionCampaign(0, input), /Identificador/)
  assert.throws(() => createSessionCampaign(3, { ...input, name: "a".repeat(101) }), /tamanho/)
  assert.throws(() => createSessionCampaign(3, { ...input, description: "a".repeat(2001) }), /tamanho/)
})

test("saved campaigns include newly published records, toggle consistently and ignore unknown IDs", () => {
  const created = createSessionCampaign(3, input)
  const all = [...campaigns, created]
  const saved = toggleSavedCampaign([], created.id, all)
  assert.deepEqual(saved, [3])
  assert.deepEqual(filterCampaigns(all, "", "saved", saved, {}), [created])
  assert.deepEqual(toggleSavedCampaign(saved, created.id, all), [])
  assert.equal(toggleSavedCampaign(saved, 999, all), saved)
})

test("all, saved and participating filters use the same live list and accent-insensitive search", () => {
  const created = createSessionCampaign(3, input)
  const all = [created, ...campaigns]
  const memberships = { 3: "joined" }
  assert.deepEqual(filterCampaigns(all, "doacao solidaria", "all", [], memberships), [created])
  assert.deepEqual(filterCampaigns(all, "", "joined", [], memberships), [created])
  assert.deepEqual(filterCampaigns(all, "", "saved", [2], memberships), [campaigns[1]])
  assert.equal(filterCampaigns(all, "inexistente", "all", [2], memberships).length, 0)
  assert.equal(all.length, 3)
})
