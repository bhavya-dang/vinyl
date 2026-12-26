import { useCallback, useEffect, useRef, useState } from 'react'
import { getAccessToken, signOut } from '../auth/spotifyAuth'
import {
  fetchCurrentlyPlaying,
  pause as pausePlayback,
  play as playPlayback,
  RateLimitError,
  SpotifyApiError,
  type PlaybackSnapshot,
} from './playback'

export type PlayerStatus = 'loading' | 'ready' | 'empty' | 'error' | 'signed-out'

export type NowPlayingState = {
  status: PlayerStatus
  snapshot: PlaybackSnapshot | null
  error: string | null
  controlError: string | null
  actionPending: boolean
}

type Options = {
  enabled: boolean
  pollMs?: number
}

const emptyState: NowPlayingState = {
  status: 'signed-out',
  snapshot: null,
  error: null,
  controlError: null,
  actionPending: false,
}

export function useNowPlaying({ enabled, pollMs = 5000 }: Options) {
  const [state, setState] = useState<NowPlayingState>(
    enabled ? { ...emptyState, status: 'loading' } : emptyState,
  )

  const mountedRef = useRef(true)
  const timerRef = useRef<number | null>(null)
  const inFlightRef = useRef(false)
  const backoffUntilRef = useRef(0)
  const refreshRef = useRef<() => Promise<void>>(async () => {})

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const schedule = useCallback(
    (delay: number) => {
      clearTimer()
      if (!enabled) return
      timerRef.current = window.setTimeout(() => {
        void refreshRef.current()
      }, delay)
    },
    [clearTimer, enabled],
  )

  const refresh = useCallback(async () => {
    if (!enabled || inFlightRef.current) return
    if (document.hidden) return
    if (Date.now() < backoffUntilRef.current) {
      schedule(Math.max(500, backoffUntilRef.current - Date.now()))
      return
    }

    inFlightRef.current = true
    try {
      let token = await getAccessToken()
      if (!token) {
        if (!mountedRef.current) return
        setState((s) => ({ ...s, status: 'signed-out', snapshot: null, error: null }))
        return
      }

      let snapshot: PlaybackSnapshot | null
      try {
        snapshot = await fetchCurrentlyPlaying(token)
      } catch (e) {
        if (e instanceof SpotifyApiError && e.status === 401) {
          signOut()
          token = await getAccessToken()
          if (!token) {
            if (mountedRef.current) {
              setState((s) => ({ ...s, status: 'signed-out', snapshot: null, error: null }))
            }
            return
          }
          snapshot = await fetchCurrentlyPlaying(token)
        } else {
          throw e
        }
      }

      if (!mountedRef.current) return
      if (!snapshot) {
        setState((s) => ({ ...s, status: 'empty', snapshot: null, error: null }))
      } else {
        setState((s) => ({ ...s, status: 'ready', snapshot, error: null }))
      }
      backoffUntilRef.current = 0
      schedule(pollMs)
    } catch (e) {
      if (!mountedRef.current) return
      if (e instanceof RateLimitError) {
        backoffUntilRef.current = Date.now() + e.retryAfterMs
        setState((s) => ({ ...s, status: s.snapshot ? 'ready' : 'error', error: e.message }))
        if (!e.quotaExceeded) schedule(e.retryAfterMs)
        return
      }
      if (e instanceof SpotifyApiError && e.status === 403) {
        setState((s) => ({
          ...s,
          status: s.snapshot ? 'ready' : 'error',
          error:
            e.message ||
            'Spotify denied this request. Check app permissions / Premium access and sign in again.',
        }))
        schedule(pollMs * 2)
        return
      }
      const message = e instanceof Error ? e.message : 'Could not load playback.'
      setState((s) => ({ ...s, status: s.snapshot ? 'ready' : 'error', error: message }))
      schedule(pollMs * 2)
    } finally {
      inFlightRef.current = false
    }
  }, [enabled, pollMs, schedule])

  useEffect(() => {
    refreshRef.current = refresh
  }, [refresh])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearTimer()
    }
  }, [clearTimer])

  useEffect(() => {
    if (!enabled) {
      clearTimer()
      return
    }
    const id = window.setTimeout(() => { void refresh() }, 0)
    return () => {
      window.clearTimeout(id)
      clearTimer()
    }
  }, [enabled, refresh, clearTimer])

  useEffect(() => {
    if (!enabled) return
    const onVisibility = () => {
      if (!document.hidden) {
        backoffUntilRef.current = 0
        void refreshRef.current()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onVisibility)
    }
  }, [enabled])

  const setPlaying = useCallback(
    async (shouldPlay: boolean) => {
      if (!enabled) return
      setState((s) => ({ ...s, actionPending: true, controlError: null }))
      try {
        let token = await getAccessToken()
        if (!token) {
          setState((s) => ({ ...s, status: 'signed-out', actionPending: false }))
          return
        }
        const run = shouldPlay ? playPlayback : pausePlayback
        try {
          await run(token)
        } catch (e) {
          if (e instanceof SpotifyApiError && e.status === 401) {
            signOut()
            token = await getAccessToken()
            if (!token) {
              setState((s) => ({ ...s, status: 'signed-out', actionPending: false }))
              return
            }
            await run(token)
          } else {
            throw e
          }
        }

        setState((s) => {
          if (!s.snapshot) return { ...s, actionPending: false }
          const next: PlaybackSnapshot = {
            ...s.snapshot,
            isPlaying: shouldPlay,
            fetchedAt: Date.now(),
            progressMs: s.snapshot.progressMs,
            track: s.snapshot.track ? { ...s.snapshot.track, isPlaying: shouldPlay } : s.snapshot.track,
          }
          return { ...s, snapshot: next, actionPending: false, controlError: null }
        })
        window.setTimeout(() => void refreshRef.current(), 350)
        window.setTimeout(() => void refreshRef.current(), 1200)
      } catch (e) {
        const message =
          e instanceof RateLimitError
            ? e.message
            : e instanceof SpotifyApiError
              ? e.message
              : e instanceof Error
                ? e.message
                : 'Could not control playback.'
        if (mountedRef.current) {
          setState((s) => ({ ...s, actionPending: false, controlError: message }))
        }
        void refreshRef.current()
      }
    },
    [enabled],
  )

  return {
    ...state,
    refresh,
    play: () => setPlaying(true),
    pause: () => setPlaying(false),
  }
}
