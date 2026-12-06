import { autocompleteRecife, loadGeographicIndex } from "../lib/geographic-search"

self.onmessage = async (event: MessageEvent<{ id: number; query: string; preload?: boolean }>) => {
  try {
    const results = event.data.preload ? (await loadGeographicIndex(), []) : await autocompleteRecife(event.data.query)
    self.postMessage({ id: event.data.id, results })
  } catch {
    self.postMessage({ id: event.data.id, error: "Não foi possível carregar a base local de Recife." })
  }
}
