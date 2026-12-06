import { useEffect, useRef, useState } from "react"

export function screenText(root: HTMLElement) {
  const text = Array.from(
    root.querySelectorAll<HTMLElement>(
      "h1, h2, h3, p, label, button, a, [role='alert'], [role='status']",
    ),
  )
    .filter(
      (element) =>
        element.getClientRects().length > 0 &&
        !element.closest("[data-audio-ignore], .map-background") &&
        getComputedStyle(element).visibility !== "hidden",
    )
    .map(
      (element) =>
        element.innerText.trim() || element.getAttribute("aria-label") || "",
    )
    .filter(Boolean)
  return Array.from(new Set(text)).join(". ").slice(0, 6000)
}

export function useScreenReader(enabled: boolean, simple: boolean) {
  const supported =
    typeof window !== "undefined" &&
    typeof window.speechSynthesis?.speak === "function" &&
    typeof window.speechSynthesis?.cancel === "function" &&
    typeof window.speechSynthesis?.getVoices === "function" &&
    typeof window.SpeechSynthesisUtterance === "function"
  const [speaking, setSpeaking] = useState(false)
  const [error, setError] = useState("")
  const sequence = useRef(0)
  const stop = () => {
    sequence.current++
    if (supported) window.speechSynthesis.cancel()
    setSpeaking(false)
  }
  const read = (text: string) => {
    if (!enabled || !supported) return
    stop()
    setError("")
    const current = sequence.current
    const utterance = new SpeechSynthesisUtterance(
      text || "Doa Mais. Nenhum conteúdo disponível para leitura nesta tela.",
    )
    utterance.lang = "pt-BR"
    utterance.rate = simple ? 0.85 : 1
    const voice = window.speechSynthesis
      .getVoices()
      .find((item) => item.lang.toLowerCase() === "pt-br")
    if (voice) utterance.voice = voice
    utterance.onend = () => {
      if (current === sequence.current) setSpeaking(false)
    }
    utterance.onerror = (event) => {
      if (current !== sequence.current) return
      setSpeaking(false)
      if (event.error !== "canceled" && event.error !== "interrupted")
        setError(
          "A voz não está disponível agora. Você pode usar o leitor de tela do aparelho.",
        )
    }
    try {
      setSpeaking(true)
      window.speechSynthesis.speak(utterance)
    } catch {
      setSpeaking(false)
      setError("Não foi possível iniciar a leitura neste navegador.")
    }
  }
  useEffect(() => {
    if (!enabled) {
      sequence.current++
      if (supported) window.speechSynthesis.cancel()
      setSpeaking(false)
    }
  }, [enabled, supported])
  useEffect(
    () => () => {
      sequence.current++
      if (supported) window.speechSynthesis.cancel()
    },
    [supported],
  )
  return { supported, speaking, error, read, stop }
}
