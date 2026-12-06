import { autocompleteRecife, loadGeographicIndex } from "./geographic-search"
import type { SearchLocation } from "./recife"

let worker: Worker | undefined
let disabled = false
let sequence = 0
const pending = new Map<number, { resolve: (locations: SearchLocation[]) => void; reject: (error: Error) => void }>()
function getWorker() {
  if (disabled || typeof Worker === "undefined") return null
  if (!worker) {
    try {
      worker = new Worker(new URL("../workers/geographic-search.worker.ts", import.meta.url), { type: "module" })
      worker.onmessage = (event: MessageEvent<{ id: number; results?: SearchLocation[]; error?: string }>) => {
        const job = pending.get(event.data.id)
        if (!job) return
        pending.delete(event.data.id)
        if (event.data.error) job.reject(new Error(event.data.error))
        else job.resolve(event.data.results || [])
      }
      worker.onerror = () => {
        disabled = true; worker?.terminate(); worker = undefined
        for (const job of pending.values()) job.reject(new Error("Pesquisa em segundo plano indisponível."))
        pending.clear()
      }
    } catch { disabled = true; return null }
  }
  return worker
}
function dispatch(query: string, preload = false) {
  const instance = getWorker()
  if (!instance) return preload ? loadGeographicIndex().then(() => []) : autocompleteRecife(query)
  const id = ++sequence
  return new Promise<SearchLocation[]>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    instance.postMessage({ id, query, preload })
  }).catch((error) => {
    if (disabled) return preload ? loadGeographicIndex().then(() => []) : autocompleteRecife(query)
    throw error
  })
}
export const preloadGeographicSearch = () => dispatch("", true)
export const searchLocalRecife = (query: string) => dispatch(query)
