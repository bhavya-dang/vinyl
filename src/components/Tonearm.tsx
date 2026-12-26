import type { PointerEventHandler, Ref } from 'react'

type Props = {
  angleDeg: number
  isDragging: boolean
  isPlaying: boolean
  disabled?: boolean
  onPointerDown: PointerEventHandler<HTMLDivElement>
  armRef?: Ref<HTMLDivElement>
}

export function Tonearm({ angleDeg, isDragging, isPlaying, disabled, onPointerDown, armRef }: Props) {
  return (
    <div className="tonearm-area" aria-hidden="true">
      <div className="tonearm-pivot-base">
        <div className="tonearm-pivot-ring" />
        <div className="tonearm-pivot-cap" />
      </div>
      <div
        ref={armRef}
        className={`tonearm-assembly ${isDragging ? 'is-dragging' : ''} ${isPlaying ? 'is-engaged' : ''} ${disabled ? 'is-disabled' : ''}`}
        style={{ transform: `rotate(${angleDeg}deg)` }}
      >
        <div className="tonearm-counterweight" />
        <div className="tonearm-arm" />
        <div className="tonearm-headshell-wrap">
          <div
            className="tonearm-headshell"
            onPointerDown={disabled ? undefined : onPointerDown}
          >
            <div className="tonearm-finger-lift" />
            <div className="tonearm-cartridge" />
            <div className="tonearm-stylus" />
          </div>
        </div>
      </div>
      <div className="tonearm-rest-post" />
    </div>
  )
}
