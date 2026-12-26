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

// Supabase consumes the fragment during initialization. Capture only the intent.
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
  for (const key of ['error', 'error_code', 'error_description', 'type']) url.searchParams.delete(key)
  history.replaceState(history.state, '', url)
}
