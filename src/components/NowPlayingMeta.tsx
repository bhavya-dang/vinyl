import type { TrackView } from '../player/playback'

type Props = {
  track: TrackView | null
  isPlaying: boolean
  progressMs: number
  durationMs: number
  error: string | null
  controlError: string | null
}

function formatTime(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function NowPlayingMeta({
  track,
  isPlaying,
  progressMs,
  durationMs,
  error,
  controlError,
}: Props) {
  const pct = durationMs > 0 ? Math.min(100, (progressMs / durationMs) * 100) : 0

  return (
    <div className="meta">
      <div className="track-block">
        <p className="track-label">{track || isPlaying ? 'Now playing' : 'Turntable'}</p>
        <h1 className="track-title">{track?.name ?? 'Nothing playing'}</h1>
        <p className="track-artist">
          {track ? track.artists : 'Start a track in Spotify.'}
        </p>
      </div>

      <div className="progress-block">
        <div className="progress-bar" aria-label="Track progress">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="progress-times">
          <span>{formatTime(progressMs)}</span>
          <span>{formatTime(durationMs)}</span>
        </div>
      </div>

      {(error || controlError) && (
        <p className="notice" role="status">
          {controlError || error}
        </p>
      )}

      {track?.url && (
        <a className="spotify-link" href={track.url} target="_blank" rel="noreferrer">
          Open in Spotify
        </a>
      )}
    </div>
  )
}
