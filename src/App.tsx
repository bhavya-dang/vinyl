import { useEffect, useState } from 'react'
import {
  beginLogin,
  getAuthConfigError,
  handleCallback,
  hasStoredSession,
  signOut,
} from './auth/spotifyAuth'
import { useNowPlaying } from './player/useNowPlaying'
import { TurntableScene } from './components/TurntableScene'

function isCallbackPath() {
  return window.location.pathname === '/callback'
}

export default function App() {
  const [authed, setAuthed] = useState(() => hasStoredSession())
  const [authError, setAuthError] = useState<string | null>(null)
  const [checkingCallback, setCheckingCallback] = useState(isCallbackPath())
  const configError = getAuthConfigError()

  useEffect(() => {
    if (!isCallbackPath()) return
    let active = true
    ;(async () => {
      const result = await handleCallback(new URL(window.location.href))
      if (!active) return
      if (result.ok) {
        setAuthed(true)
        setAuthError(null)
      } else {
        setAuthed(hasStoredSession())
        setAuthError(result.error || 'Sign-in failed.')
      }
      window.history.replaceState({}, '', result.returnTo || '/')
      setCheckingCallback(false)
    })()
    return () => {
      active = false
    }
  }, [])

  const player = useNowPlaying({ enabled: authed && !checkingCallback })

  const handleSignIn = async () => {
    setAuthError(null)
    try {
      await beginLogin()
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : 'Could not start sign-in.')
    }
  }

  const handleSignOut = () => {
    signOut()
    setAuthed(false)
  }

  if (checkingCallback) {
    return (
      <div className="scene">
        <main className="shell shell-center">
          <div className="auth-card">
            <p className="auth-brand">Vinyl</p>
            <p className="auth-copy">Connecting to Spotify…</p>
          </div>
        </main>
      </div>
    )
  }

  if (!authed) {
    return (
      <div className="scene">
        <main className="shell shell-center">
          <div className="auth-card">
            <p className="auth-brand">Vinyl</p>
            <h1 className="auth-title">Put a record on.</h1>
            <p className="auth-copy">
              Connect Spotify, then use the needle to play and pause.
            </p>
            {configError && <p className="notice">{configError}</p>}
            {authError && <p className="notice">{authError}</p>}
            <button className="primary-btn" onClick={handleSignIn} type="button" disabled={!!configError}>
              Connect Spotify
            </button>
            <p className="auth-note">Spotify Premium required for playback control.</p>
          </div>
        </main>
      </div>
    )
  }

  return (
    <TurntableScene
      snapshot={player.snapshot}
      status={player.status}
      error={player.error || authError}
      controlError={player.controlError}
      onRefresh={() => void player.refresh()}
      onSignOut={handleSignOut}
      onPlay={() => player.play()}
      onPause={() => player.pause()}
    />
  )
}
