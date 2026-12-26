import { useCallback, useEffect, useRef, useState } from 'react'
import { Tonearm } from './Tonearm'
import { VinylRecord } from './VinylRecord'
import { NowPlayingMeta } from './NowPlayingMeta'
import type { PlaybackSnapshot } from '../player/playback'

type Props = {
  snapshot: PlaybackSnapshot | null
  status: 'loading' | 'ready' | 'empty' | 'error' | 'signed-out'
  error: string | null
  controlError: string | null
  onRefresh: () => void
  onSignOut: () => void
  onPlay: () => Promise<void> | void
  onPause: () => Promise<void> | void
}

const PARKED_ANGLE = -34
const ENGAGED_ANGLE = 18
const DRAG_THRESHOLD_PX = 5
const ENGAGE_THRESHOLD = -6

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

export function TurntableScene({
  snapshot,
  status,
  error,
  controlError,
  onRefresh,
  onSignOut,
  onPlay,
  onPause,
}: Props) {
  const track = snapshot?.track ?? null
  const isPlaying = snapshot?.isPlaying ?? false

  const [dragging, setDragging] = useState(false)
  const [localPending, setLocalPending] = useState(false)
  const [dragHint, setDragHint] = useState<'play' | 'pause' | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const sceneRef = useRef<HTMLDivElement>(null)
  const recordRef = useRef<HTMLDivElement>(null)
  const pivotRef = useRef<HTMLDivElement>(null)
  const armRef = useRef<HTMLDivElement>(null)
  const dragAngleRef = useRef<number | null>(null)
  const draggingRef = useRef(false)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    startPointerAngle: number
    startArmAngle: number
    moved: boolean
  } | null>(null)

  const targetAngle = isPlaying ? ENGAGED_ANGLE : PARKED_ANGLE
  const angle = dragging && dragAngleRef.current !== null ? dragAngleRef.current : targetAngle

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  useEffect(() => {
    if (!snapshot?.isPlaying || !snapshot?.fetchedAt) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [snapshot?.isPlaying, snapshot?.fetchedAt, snapshot?.track?.id, snapshot?.progressMs])

  const baseProgress = snapshot?.progressMs ?? 0
  const durationMs = snapshot?.durationMs ?? 0
  const fetchedAt = snapshot?.fetchedAt ?? 0
  const displayProgress =
    snapshot?.isPlaying && fetchedAt
      ? Math.min(baseProgress + Math.max(0, now - fetchedAt), durationMs || baseProgress + Math.max(0, now - fetchedAt))
      : baseProgress

  const getPivotCenter = useCallback(() => {
    const pivot = pivotRef.current
    if (!pivot) return null
    const r = pivot.getBoundingClientRect()
    return { x: r.left + r.width * 0.58, y: r.top + r.height * 0.40 }
  }, [])

  const getPointerAngle = useCallback((clientX: number, clientY: number) => {
    const c = getPivotCenter()
    if (!c) return 0
    const dx = clientX - c.x
    const dy = clientY - c.y
    return Math.atan2(dy, -dx) * (180 / Math.PI)
  }, [getPivotCenter])

  const isPointOverRecord = useCallback((clientX: number, clientY: number) => {
    const record = recordRef.current
    if (!record) return false
    const r = record.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    const dx = clientX - cx
    const dy = clientY - cy
    const dist = Math.sqrt(dx * dx + dy * dy)
    const radius = Math.min(r.width, r.height) / 2
    return dist <= radius * 0.98
  }, [])

  const applyArmAngle = useCallback((next: number) => {
    dragAngleRef.current = next
    if (armRef.current) {
      armRef.current.style.transform = `rotate(${next}deg)`
    }
  }, [])

  const finishPointer = useCallback(async (clientX: number, clientY: number) => {
    const drag = dragRef.current
    if (!drag) return
    const wasDrag = drag.moved
    const finalAngle = dragAngleRef.current
    dragRef.current = null
    draggingRef.current = false
    setDragging(false)
    setDragHint(null)

    if (!wasDrag) {
      dragAngleRef.current = null
      if (armRef.current) armRef.current.style.transform = ''
      if (localPending) return
      setLocalPending(true)
      try {
        if (isPlaying) await onPause()
        else await onPlay()
      } finally {
        setLocalPending(false)
      }
      return
    }

    const over = isPointOverRecord(clientX, clientY)
    const angleNow = finalAngle ?? targetAngle
    const shouldPlay = over || angleNow > ENGAGE_THRESHOLD

    dragAngleRef.current = null
    if (armRef.current) armRef.current.style.transform = ''

    if (shouldPlay === isPlaying) return

    setLocalPending(true)
    try {
      if (shouldPlay) await onPlay()
      else await onPause()
    } finally {
      setLocalPending(false)
    }
  }, [isPlaying, isPointOverRecord, localPending, onPause, onPlay, targetAngle])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || e.pointerId !== drag.pointerId) return

      const dx = e.clientX - drag.startX
      const dy = e.clientY - drag.startY
      if (!drag.moved) {
        if (Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD_PX) return
        drag.moved = true
        draggingRef.current = true
        setDragging(true)
        applyArmAngle(drag.startArmAngle)
      }

      const pointerAngle = getPointerAngle(e.clientX, e.clientY)
      const delta = pointerAngle - drag.startPointerAngle
      const next = clamp(drag.startArmAngle + delta, PARKED_ANGLE, ENGAGED_ANGLE)
      applyArmAngle(next)
      const over = isPointOverRecord(e.clientX, e.clientY)
      setDragHint(over || next > ENGAGE_THRESHOLD ? 'play' : 'pause')
    }

    const onUp = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      void finishPointer(e.clientX, e.clientY)
    }

    const onCancel = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      dragRef.current = null
      draggingRef.current = false
      dragAngleRef.current = null
      if (armRef.current) armRef.current.style.transform = ''
      setDragging(false)
      setDragHint(null)
      }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
    }
  }, [applyArmAngle, finishPointer, getPointerAngle, isPointOverRecord])

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (status === 'signed-out' || localPending) return
    if (dragRef.current) return
    e.preventDefault()
    ;(e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId)
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPointerAngle: getPointerAngle(e.clientX, e.clientY),
      startArmAngle: targetAngle,
      moved: false,
    }
  }, [getPointerAngle, localPending, status, targetAngle])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await sceneRef.current?.requestFullscreen()
      }
    } catch {
      // ignore
    }
  }, [])

  const caption = dragging
    ? dragHint === 'play'
      ? 'Drop to play'
      : 'Lift to pause'
    : isPlaying
      ? 'Lift the needle to pause'
      : 'Drop the needle to play'

  return (
    <div className="scene" ref={sceneRef}>
      <div className="scene-bg" />
      <main className="shell">
        <header className="topbar">
          <p className="brand-name">Vinyl</p>
          <div className="topbar-actions">
            <button className="ghost-btn" onClick={onRefresh} type="button">Refresh</button>
            <button className="ghost-btn" onClick={toggleFullscreen} type="button">
              {isFullscreen ? 'Exit full screen' : 'Full screen'}
            </button>
            <button className="ghost-btn" onClick={onSignOut} type="button">Sign out</button>
          </div>
        </header>

        <div className="stage">
          <section className="turntable-card" aria-label="Turntable">
            <div className="turntable">
              <div className="platter-area">
                <div className="platter-ring">
                  <div className={`record-mount ${dragging && dragHint === 'play' ? 'is-target' : ''}`} ref={recordRef}>
                    <VinylRecord
                      artUrl={track?.albumArtUrl ?? null}
                      isPlaying={isPlaying}
                      progressMs={snapshot?.progressMs ?? 0}
                      durationMs={snapshot?.durationMs ?? 0}
                    />
                  </div>
                </div>
              </div>

              <div className="tonearm-mount" ref={pivotRef}>
                <Tonearm
                  angleDeg={angle}
                  isDragging={dragging}
                  isPlaying={isPlaying}
                  disabled={status === 'signed-out' || localPending}
                  onPointerDown={handlePointerDown}
                  armRef={armRef}
                />
              </div>
            </div>
            <p className={`turntable-caption ${dragging ? 'is-active' : ''}`}>
              {caption}
            </p>
          </section>

          <NowPlayingMeta
            track={track}
            isPlaying={isPlaying}
            progressMs={displayProgress}
            durationMs={durationMs}
            error={error}
            controlError={controlError}
          />
        </div>
      </main>
    </div>
  )
}
