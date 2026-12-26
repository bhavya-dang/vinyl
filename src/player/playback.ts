export type TrackView = {
  id: string
  name: string
  artists: string
  albumName: string
  albumArtUrl: string | null
  durationMs: number
  progressMs: number
  isPlaying: boolean
  url: string
}

export type PlaybackSnapshot = {
  track: TrackView | null
  isPlaying: boolean
  progressMs: number
  durationMs: number
  fetchedAt: number
}

export class RateLimitError extends Error {
  retryAfterMs: number
  quotaExceeded: boolean
  constructor(retryAfterMs: number, quotaExceeded: boolean) {
    super(
      quotaExceeded
        ? 'Spotify rate limit/quota hit. Try again later.'
        : 'Too many requests. Retrying shortly.',
    )
    this.name = 'RateLimitError'
    this.retryAfterMs = retryAfterMs
    this.quotaExceeded = quotaExceeded
  }
}

export class SpotifyApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'SpotifyApiError'
    this.status = status
  }
}

type SpotifyImage = { url: string; width: number | null; height: number | null }
type SpotifyArtist = { name: string }
type SpotifyTrackItem = {
  id?: string
  name: string
  duration_ms: number
  external_urls?: { spotify?: string }
  artists?: SpotifyArtist[]
  album?: { name?: string; images?: SpotifyImage[] }
  type?: string
}

type CurrentlyPlayingResponse = {
  is_playing: boolean
  progress_ms: number | null
  item: SpotifyTrackItem | null
  currently_playing_type?: string
}

async function parseApiError(response: Response): Promise<string> {
  const data = (await response.json().catch(() => null)) as
    | { error?: { message?: string; reason?: string } | string }
    | null
  if (!data) return `Spotify request failed (${response.status}).`
  if (typeof data.error === 'string') return data.error
  return data.error?.message || `Spotify request failed (${response.status}).`
}

function mapTrack(data: CurrentlyPlayingResponse): PlaybackSnapshot {
  const item = data.item
  const fetchedAt = Date.now()
  if (!item || data.currently_playing_type !== 'track' || item.type !== 'track') {
    return {
      track: null,
      isPlaying: data.is_playing,
      progressMs: data.progress_ms ?? 0,
      durationMs: 0,
      fetchedAt,
    }
  }

  const images = item.album?.images ?? []
  const rawArt = images[1]?.url || images[0]?.url || null
  let art: string | null = null
  if (rawArt) {
    try {
      const parsed = new URL(rawArt)
      if (parsed.protocol === 'https:') art = parsed.toString()
    } catch {
      art = null
    }
  }
  const rawUrl = item.external_urls?.spotify || 'https://open.spotify.com'
  let safeUrl = 'https://open.spotify.com'
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol === 'https:') safeUrl = parsed.toString()
  } catch {
    // keep fallback
  }

  const track: TrackView = {
    id: item.id || `${item.name}-${item.duration_ms}`,
    name: item.name || 'Unknown track',
    artists: (item.artists ?? []).map((a) => a.name).join(', ') || 'Unknown artist',
    albumName: item.album?.name || '',
    albumArtUrl: art,
    durationMs: item.duration_ms ?? 0,
    progressMs: data.progress_ms ?? 0,
    isPlaying: data.is_playing,
    url: safeUrl,
  }

  return {
    track,
    isPlaying: data.is_playing,
    progressMs: track.progressMs,
    durationMs: track.durationMs,
    fetchedAt,
  }
}

export async function fetchCurrentlyPlaying(token: string): Promise<PlaybackSnapshot | null> {
  const response = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (response.status === 204) return null
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('Retry-After'))
    const retryAfterMs = (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2) * 1000
    const data = (await response.json().catch(() => null)) as { error?: { reason?: string } } | null
    throw new RateLimitError(retryAfterMs, data?.error?.reason === 'QUOTA_EXCEEDED')
  }
  if (response.status === 401) throw new SpotifyApiError(401, 'Unauthorized')
  if (!response.ok) {
    const message = await parseApiError(response)
    throw new SpotifyApiError(response.status, message)
  }

  const data = (await response.json()) as CurrentlyPlayingResponse
  return mapTrack(data)
}

async function controlPlayback(
  token: string,
  path: '/play' | '/pause',
): Promise<void> {
  const response = await fetch(`https://api.spotify.com/v1/me/player${path}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
  })

  if (response.status === 204 || response.status === 200) return
  if (response.status === 401) throw new SpotifyApiError(401, 'Unauthorized')
  if (response.status === 403) {
    const message = await parseApiError(response)
    throw new SpotifyApiError(403, message || 'Playback control not allowed. Spotify Premium is required.')
  }
  if (response.status === 404) {
    throw new SpotifyApiError(404, 'No active Spotify device found. Open Spotify on a device and start playback.')
  }
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('Retry-After'))
    const retryAfterMs = (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2) * 1000
    throw new RateLimitError(retryAfterMs, false)
  }
  if (!response.ok) {
    const message = await parseApiError(response)
    throw new SpotifyApiError(response.status, message)
  }
}

export async function play(token: string) {
  await controlPlayback(token, '/play')
}

export async function pause(token: string) {
  await controlPlayback(token, '/pause')
}
