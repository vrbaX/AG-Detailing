import { createClient } from '@supabase/supabase-js'
import { guardSession, resetLimit, sessionExpired } from './session'
import { takeEmailLink } from './authLinks'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabaseConfigured = Boolean(url && key)
const base = url && 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token'

// Scope SDK storage and its BroadcastChannel to the current tab. Do not start
// Auth on the landing page merely because the account route was preloaded.
let client, recovery
function tabKey() {
  const id = base + '.tab'
  if (!sessionStorage.getItem(id)) sessionStorage.setItem(id, crypto.randomUUID())
  return base + '.' + sessionStorage.getItem(id)
}

function createTabClient(storageKey, autoRefreshToken) {
  return createClient(url, key, {
    auth: { storageKey, storage: sessionStorage, autoRefreshToken, persistSession: true, detectSessionInUrl: false },
  })
}

export function getSupabase() {
  if (!supabaseConfigured) return null
  if (!client) {
    // Drop credentials left in persistent storage by the previous release.
    localStorage.removeItem(base)
    const name = tabKey()
    if (sessionExpired(Number(sessionStorage.getItem(name + '.started')), Number(sessionStorage.getItem(name + '.active')))) {
      sessionStorage.removeItem(name)
      sessionStorage.removeItem(name + '.started')
      sessionStorage.removeItem(name + '.active')
    }
    client = createTabClient(name, true)
    guardSession(client, sessionStorage, name)
  }
  return client
}

export async function verifiedUser(client) {
  const { data: { session }, error } = await client.auth.getSession()
  if (!session || error) return null
  const { data: { user }, error: rejected } = await client.auth.getUser()
  if (rejected || !user?.email_confirmed_at || user.is_anonymous || user.id !== session.user.id) return null
  return user
}

const untilKey = base + '.resetUntil'
export function recoveryRemaining() {
  return Number(sessionStorage.getItem(untilKey)) - Date.now()
}

export async function endRecovery(scope = 'local') {
  sessionStorage.removeItem(untilKey)
  const isolated = recovery
  if (!isolated) return
  try {
    const { error } = await isolated.auth.signOut({ scope })
    if (error) throw error
  } finally {
    sessionStorage.removeItem(tabKey() + '.reset')
    recovery = undefined
  }
}

export async function openEmailLink() {
  const link = takeEmailLink()
  const name = tabKey() + '.reset'
  if (link || !(recoveryRemaining() > 0)) {
    sessionStorage.removeItem(name)
    sessionStorage.removeItem(untilKey)
  }
  if (link?.failed) return link
  if (link?.signup) {
    // Email confirmation was handled by Supabase. Discard its session and
    // require a deliberate password login, even when another account is open.
    const ephemeral = createClient(url, key, { auth: {
      persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: name + '.signup',
    } })
    const { data, error } = await ephemeral.auth.setSession(link.tokens)
    await ephemeral.auth.signOut({ scope: 'local' })
    return { signup: true, failed: Boolean(error || !data.user?.email_confirmed_at) }
  }
  if (!link && !sessionStorage.getItem(name)) return null
  recovery ??= createTabClient(name, false)
  if (link) {
    const { error } = await recovery.auth.setSession(link.tokens)
    if (error) return { failed: true }
    sessionStorage.setItem(untilKey, String(Date.now() + resetLimit))
  }
  const user = await verifiedUser(recovery)
  if (!user || !(recoveryRemaining() > 0)) {
    await endRecovery()
    return { failed: true }
  }
  return { user }
}

export async function changeRecoveredPassword(id, password) {
  if (!recovery || !(recoveryRemaining() > 0) || (await verifiedUser(recovery))?.id !== id) return false
  const { error } = await recovery.auth.updateUser({ password })
  if (error) throw error
  return true
}
