const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined
const REDIRECT_URI = `${window.location.origin}/callback`

const AUTH_ENDPOINT = 'https://accounts.spotify.com/authorize'
const TOKEN_ENDPOINT = 'https://accounts.spotify.com/api/token'
const SCOPES = ['user-read-currently-playing', 'user-modify-playback-state']

const STORAGE_KEY = 'vinyl.spotify.session'
const PENDING_KEY = 'vinyl.spotify.pending'

export type AuthSession = {
  accessToken: string
  refreshToken: string
  expiresAt: number
}

type StoredSession = {
  refreshToken: string
}

type PendingAuth = {
  verifier: string
  state: string
  returnTo: string
}

let currentSession: AuthSession | null = null
let refreshPromise: Promise<AuthSession | null> | null = null

function getStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredSession
    if (!parsed.refreshToken) return null
    return parsed
  } catch {
    return null
  }
}

function setStoredSession(session: StoredSession) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
}

function clearStoredSession() {
  localStorage.removeItem(STORAGE_KEY)
}

function randomString(length: number) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < bytes.length; i += 1) out += chars[bytes[i] % chars.length]
  return out
}

function base64UrlEncode(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i += 1) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

async function sha256(value: string) {
  const data = new TextEncoder().encode(value)
  return crypto.subtle.digest('SHA-256', data)
}

export function getAuthConfigError(): string | null {
  if (!CLIENT_ID) return 'Missing VITE_SPOTIFY_CLIENT_ID. Add it to your .env file.'
  return null
}

export function hasStoredSession() {
  return !!getStoredSession()
}

export async function beginLogin() {
  const configError = getAuthConfigError()
  if (configError) throw new Error(configError)

  const verifier = randomString(64)
  const state = randomString(24)
  const challenge = base64UrlEncode(await sha256(verifier))
  const pending: PendingAuth = { verifier, state, returnTo: window.location.pathname }
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))

  const params = new URLSearchParams({
    client_id: CLIENT_ID!,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    state,
    scope: SCOPES.join(' '),
    code_challenge_method: 'S256',
    code_challenge: challenge,
  })
  window.location.assign(`${AUTH_ENDPOINT}?${params.toString()}`)
}

export function signOut() {
  currentSession = null
  refreshPromise = null
  clearStoredSession()
  sessionStorage.removeItem(PENDING_KEY)
}

type TokenResponse = {
  access_token: string
  token_type: string
  scope?: string
  expires_in: number
  refresh_token?: string
}

async function exchangeToken(body: URLSearchParams): Promise<AuthSession> {
  const response = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })

  const data = (await response.json().catch(() => ({}))) as
    | TokenResponse
    | { error?: string; error_description?: string }

  if (!response.ok) {
    const err = data as { error?: string; error_description?: string }
    const message = err.error_description || err.error || `Token request failed (${response.status})`
    const error = new Error(message)
    ;(error as Error & { code?: string }).code = err.error
    throw error
  }

  const token = data as TokenResponse
  const refreshToken = token.refresh_token || getStoredSession()?.refreshToken
  if (!refreshToken) throw new Error('No refresh token returned by Spotify.')

  const session: AuthSession = {
    accessToken: token.access_token,
    refreshToken,
    expiresAt: Date.now() + (token.expires_in - 30) * 1000,
  }
  currentSession = session
  setStoredSession({ refreshToken })
  return session
}

function safeReturnTo(value: string | null | undefined) {
  if (!value) return '/'
  if (!value.startsWith('/')) return '/'
  if (value.startsWith('//')) return '/'
  if (value.includes('\\')) return '/'
  return value
}

export async function handleCallback(url: URL): Promise<{ ok: boolean; error?: string; returnTo: string }> {
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const error = url.searchParams.get('error')
  const rawPending = sessionStorage.getItem(PENDING_KEY)
  sessionStorage.removeItem(PENDING_KEY)

  let pending: PendingAuth | null = null
  try {
    pending = rawPending ? (JSON.parse(rawPending) as PendingAuth) : null
  } catch {
    pending = null
  }
  const returnTo = safeReturnTo(pending?.returnTo)

  if (error) return { ok: false, error, returnTo }
  if (!code) return { ok: false, error: 'Missing authorization code.', returnTo }
  if (!pending || !pending.state || pending.state !== state) {
    return { ok: false, error: 'State mismatch. Please try signing in again.', returnTo }
  }

  const configError = getAuthConfigError()
  if (configError) return { ok: false, error: configError, returnTo }

  try {
    await exchangeToken(
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
        client_id: CLIENT_ID!,
        code_verifier: pending.verifier,
      }),
    )
    return { ok: true, returnTo }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Sign-in failed.', returnTo }
  }
}

async function refreshAccessToken(): Promise<AuthSession | null> {
  const stored = getStoredSession()
  if (!stored) {
    currentSession = null
    return null
  }
  const configError = getAuthConfigError()
  if (configError) throw new Error(configError)

  try {
    return await exchangeToken(
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: stored.refreshToken,
        client_id: CLIENT_ID!,
      }),
    )
  } catch (e) {
    const code = (e as Error & { code?: string }).code
    if (code === 'invalid_grant') {
      signOut()
      return null
    }
    throw e
  }
}

export async function getAccessToken(): Promise<string | null> {
  if (currentSession && currentSession.expiresAt > Date.now()) return currentSession.accessToken

  const stored = getStoredSession()
  if (!stored) return null

  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null
    })
  }
  const session = await refreshPromise
  return session?.accessToken ?? null
}

export async function getValidAccessTokenOrSignOut(): Promise<string | null> {
  try {
    return await getAccessToken()
  } catch {
    return null
  }
}
