// Idempotent source migration, not browser runtime. Logos and cartographic
// controls keep their intrinsic dimensions; UI text respects browser rem sizing.
import fs from "node:fs/promises"
const { default: postcss } = await import(process.env.DOA_POSTCSS_MODULE || "postcss")
const files = [
  "src/index.css", "src/settings.css", "src/map-enhancements.css",
  "src/map-experience.css", "src/geographic-experience.css",
  "src/collection-refinements.css", "src/campaign-engagement.css",
]
let count = 0
for (const file of files) {
  const root = postcss.parse(await fs.readFile(file, "utf8"), { from: file })
  root.walkDecls(/^(font-size|line-height)$/, (declaration) => {
    if (declaration.parent.type !== "rule") return
    if (/\.logo|\.recife-map|\.leaflet/.test(declaration.parent.selector)) return
    const match = declaration.value.match(/^(\d+(?:\.\d+)?)px$/)
    if (!match) return
    const rem = Number((Number(match[1]) / 16).toFixed(6))
    declaration.value = `calc(${rem}rem * var(--font-scale, 1))`
    count++
  })
  await fs.writeFile(file, root.toString())
}
console.log(`Converted ${count} UI font-size/line-height declarations; map geometry and logos unchanged.`)
