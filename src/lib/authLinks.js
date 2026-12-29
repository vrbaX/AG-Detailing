// Email links must work on a different device, even when requested from a preview.
const publicSite = 'https://ag-detailing.vrba0009.workers.dev'

export function accountCallback(siteUrl = publicSite) {
  try {
    const site = new URL(siteUrl)
    if (site.protocol === 'https:' && !/^(localhost|127\.|\[::1\])/.test(site.hostname)) {
      return site.origin + '/ucet'
    }
  } catch {
    // An invalid build setting should not take the site offline.
  }
  return publicSite + '/ucet'
}

// Read the intent separately from the short-lived callback credentials.
export function readAuthLink(url = location) {
  const hash = new URLSearchParams(url.hash.slice(1))
  const query = new URLSearchParams(url.search)
  const type = hash.get('type') || query.get('type')
  const failed = [hash, query].some(params =>
    params.has('error') || params.has('error_code') || params.has('error_description'))
  return {
    recovery: type === 'recovery',
    signup: type === 'signup',
    hasToken: Boolean(hash.get('access_token')),
    failed,
  }
}

export function clearAuthLink() {
  const url = new URL(location.href)
  url.hash = ''
  for (const key of ['error', 'error_code', 'error_description', 'type', 'access_token', 'refresh_token', 'token_hash', 'code', 'expires_at', 'expires_in', 'token_type']) url.searchParams.delete(key)
  history.replaceState(history.state, '', url)
}

// Cross-device Supabase emails use a fragment. A URL may never log the
// visitor into the portal. Recovery is handled by an isolated Auth client.
export function parseEmailLink(url) {
  const info = readAuthLink(url)
  const hash = new URLSearchParams(url.hash.slice(1))
  const fields = ['access_token', 'refresh_token', 'type']
  if (info.failed || !['/ucet','/ucet/'].includes(url.pathname) ||
      fields.some(key => hash.getAll(key).length !== 1 || !hash.get(key) || url.searchParams.has(key)) ||
      !['signup', 'recovery'].includes(hash.get('type'))) return { failed: true, signup: info.signup }
  return {
    signup: info.signup, recovery: info.recovery,
    tokens: { access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token') },
  }
}

let pending
export function captureEmailLink() {
  const url = new URL(location.href)
  const link = readAuthLink(url)
  const hash = new URLSearchParams(url.hash.slice(1))
  if (!link.failed && !link.signup && !link.recovery && !link.hasToken &&
    !['refresh_token','access_token','code','token_hash'].some(k => hash.has(k) || url.searchParams.has(k))) return
  if (url.pathname === '/ucet') pending = parseEmailLink(url)
  clearAuthLink()
}

export function takeEmailLink() {
  const link = pending
  pending = null
  return link
}
