export const minPasswordLength = 15
export const idleLimit = 30 * 60 * 1000
export const sessionLimit = 12 * 60 * 60 * 1000
export const resetLimit = 10 * 60 * 1000

export function sessionExpired(start, last, now = Date.now()) {
  return !Number.isFinite(start) || !Number.isFinite(last) || start <= 0 ||
    last < start || last > now || now - last >= idleLimit || now - start >= sessionLimit
}

export function validNewPassword(value) {
  return [...value].length >= minPasswordLength && value.trim().length > 0 &&
    new TextEncoder().encode(value).length <= 72
}

// Browser inactivity is an additional screen lock. The database independently
// checks the real session ID and creation time, even with a refreshed token.
export function guardSession(client, store, key) {
  const started = key + '.started'
  const active = key + '.active'
  let watching = false
  let ending = false
  const expired = () => sessionExpired(Number(store.getItem(started)), Number(store.getItem(active)))
  function check(event) {
    if (!watching || ending) return
    if (expired()) {
      ending = true
      client.auth.signOut({ scope: 'local' }).finally(() => { ending = false })
    } else if (event?.isTrusted && ['pointerdown', 'keydown', 'scroll', 'input'].includes(event.type)) {
      store.setItem(active, String(Date.now()))
    }
  }
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      watching = false
      store.removeItem(started)
      store.removeItem(active)
    } else if (session) {
      if (!store.getItem(started)) {
        const now = String(Date.now())
        store.setItem(started, now)
        store.setItem(active, now)
      }
      watching = true
      queueMicrotask(check)
    }
  })
  for (const type of ['pointerdown', 'keydown', 'input', 'scroll', 'focus', 'pageshow', 'visibilitychange']) {
    window.addEventListener(type, check, { capture: true, passive: true })
  }
  window.setInterval(check, 15_000)
}
