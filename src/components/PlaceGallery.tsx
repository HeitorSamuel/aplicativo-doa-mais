import { useEffect, useRef, useState } from "react"
import { Camera, ChevronLeft, ChevronRight, ImageOff } from "lucide-react"
import { galleryIndex, placePhotos } from "../lib/place-photos"

export default function PlaceGallery({
  galleryId,
  name,
  light = false,
}: {
  galleryId: string
  name: string
  light?: boolean
}) {
  const photos = placePhotos[galleryId] ?? []
  const [index, setIndex] = useState(0)
  const [loaded, setLoaded] = useState(!light)
  const [failed, setFailed] = useState<string[]>([])
  const pointer = useRef<{
    x: number
    y: number
  } | null>(null)
  useEffect(() => {
    setIndex(0)
    setLoaded(!light)
  }, [galleryId, light])
  if (!photos.length)
    return <p className="muted">Ainda não há fotos verificadas deste local.</p>
  if (!loaded)
    return (
      <button
        className="secondary gallery-load"
        onClick={() => setLoaded(true)}
      >
        <Camera size={19} aria-hidden="true" /> Carregar fotos do local (
        {photos.length})
      </button>
    )
  const active = photos[index] ?? photos[0]
  const next = (delta: number) =>
    setIndex((current) => galleryIndex(current, delta, photos.length))
  return (
    <figure
      className="place-gallery"
      role="region"
      aria-roledescription="carrossel"
      aria-label={`Fotografias de ${name}`}
    >
      <div
        className="gallery-viewport"
        tabIndex={photos.length > 1 ? 0 : undefined}
        aria-label="Imagem do local. Use as setas esquerda e direita para navegar."
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault()
            next(event.key === "ArrowLeft" ? -1 : 1)
          }
        }}
        onPointerDown={(event) => {
          if (
            (event.target as HTMLElement).closest("button") ||
            !event.isPrimary ||
            event.button !== 0
          )
            return
          pointer.current = { x: event.clientX, y: event.clientY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerUp={(event) => {
          if (!pointer.current) return
          const dx = event.clientX - pointer.current.x
          const dy = event.clientY - pointer.current.y
          pointer.current = null
          if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy))
            next(dx < 0 ? 1 : -1)
        }}
        onPointerCancel={() => {
          pointer.current = null
        }}
      >
        {failed.includes(active.src) ? (
          <div className="gallery-missing" role="status">
            <ImageOff size={26} aria-hidden="true" /> A foto não carregou.
            Consulte a fonte abaixo.
          </div>
        ) : (
          <img
            src={active.src}
            alt={active.alt}
            draggable={false}
            decoding="async"
            onError={() => setFailed((current) => [...current, active.src])}
          />
        )}
        {photos.length > 1 && (
          <>
            <button
              className="gallery-prev"
              onClick={() => next(-1)}
              aria-label="Imagem anterior"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              className="gallery-next"
              onClick={() => next(1)}
              aria-label="Próxima imagem"
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </>
        )}
        <span className="gallery-count" aria-live="polite">
          {index + 1} / {photos.length}
        </span>
      </div>
      {photos.length > 1 && (
        <div className="gallery-thumbnails" aria-label="Escolher imagem">
          {photos.map((photo, number) => (
            <button
              key={photo.src}
              onClick={() => setIndex(number)}
              aria-label={`Ver imagem ${number + 1}`}
              aria-current={number === index ? "true" : undefined}
            >
              <img src={photo.src} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}
      <figcaption>
        <p>{active.caption}</p>
        {active.sourceUrl ? (
          <a href={active.sourceUrl} target="_blank" rel="noreferrer">
            {active.credit}
          </a>
        ) : (
          <small>{active.credit}</small>
        )}
        {active.licenseUrl && (
          <a href={active.licenseUrl} target="_blank" rel="noreferrer">
            Licença da fotografia
          </a>
        )}
        {photos.length === 1 && (
          <small>
            Apenas uma foto disponível. Outras imagens precisam de fonte e
            identificação confirmadas.
          </small>
        )}
      </figcaption>
    </figure>
  )
}
