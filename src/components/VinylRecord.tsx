import { useEffect, useRef } from 'react'

type Props = {
  artUrl: string | null
  isPlaying: boolean
  progressMs: number
  durationMs: number
}

const MS_PER_REV = 2400

function angleFor(progressMs: number, extraMs: number) {
  const total = Math.max(0, progressMs + extraMs)
  return ((total / MS_PER_REV) * 360) % 360
}

export function VinylRecord({ artUrl, isPlaying, progressMs, durationMs }: Props) {
  const discRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef<number | null>(null)
  const anchorRef = useRef({ progressMs: 0, at: 0, playing: false })

  useEffect(() => {
    anchorRef.current = { progressMs, at: performance.now(), playing: isPlaying }
  }, [progressMs, isPlaying, artUrl])

  useEffect(() => {
    const node = discRef.current
    if (!node) return

    const tick = () => {
      const a = anchorRef.current
      const elapsed = a.playing ? performance.now() - a.at : 0
      const angle = angleFor(a.progressMs, elapsed)
      node.style.transform = `rotate(${angle}deg)`
      rafRef.current = window.requestAnimationFrame(tick)
    }

    rafRef.current = window.requestAnimationFrame(tick)
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    }
  }, [durationMs, artUrl])

  return (
    <div className={`record-wrap ${isPlaying ? 'is-spinning' : 'is-paused'}`}>
      <div className="record-shadow" />
      <div className="record-disc" ref={discRef}>
        <div className="record-grooves" />
        <div className="record-grooves record-grooves-fine" />
        <div className="record-sheen" />
        <div className="record-sheen-soft" />
        <div className="record-label">
          {artUrl ? (
            <img
              key={artUrl}
              src={artUrl}
              alt=""
              className="record-art record-art-current is-visible"
              draggable={false}
            />
          ) : (
            <div className="record-art record-art-fallback record-art-current is-visible">
              <span />
            </div>
          )}
          <div className="record-label-ring" />
          <div className="record-label-gloss" />
        </div>
        <div className="record-spindle">
          <div className="record-spindle-pin" />
        </div>
      </div>
    </div>
  )
}
