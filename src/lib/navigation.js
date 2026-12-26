import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

let activeTransition
let accountModule
function loadAccount() {
  accountModule ??= import('../components/AccountPage').catch(error => {
    accountModule = null
    throw error
  })
  return accountModule
}

// Never hold a snapshot open for a network request. Only animate the DOM swap.
export function animateChange(kind, change) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    flushSync(change)
    return
  }
  const root = document.documentElement
  root.dataset.motion = kind
  const animation = document.startViewTransition(() => flushSync(change))
  activeTransition = animation
  animation.finished.finally(() => {
    if (activeTransition !== animation) return
    activeTransition = null
    delete root.dataset.motion
  })
}

function preparePhoto(path) {
  const image = new Image()
  image.fetchPriority = 'low'
  image.src = '/images/' + path + '.webp'
  image.decode().catch(() => {}) // The normal img element can retry on navigation.
}

export function useNavigation() {
  const [route, setRoute] = useState({ path: location.pathname })
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let request = 0
    let warmed = false
    function warm() {
      if (warmed) return
      warmed = true
      preparePhoto(route.path === '/ucet' ? 'studio' : 'garage')
      if (route.path === '/') loadAccount().catch(() => {})
    }
    function intent(event) {
      if (event.target.closest?.('a[href^="/"]')) warm()
    }
    async function visit(url, push) {
      const current = ++request
      if (route.path === url.pathname) {
        setPending(false)
        return
      }
      setPending(true)
      let Page
      if (url.pathname === '/ucet') {
        try {
          Page = (await loadAccount()).default
        } catch {
          if (current === request) location.assign(url)
          return
        }
      }
      if (current !== request) return
      animateChange(Page ? 'account' : 'home', () => {
        if (current !== request) return
        if (push) {
          history.replaceState({ ...history.state, scrollY: window.scrollY }, '', location.href)
          history.pushState(null, '', url)
        }
        setRoute({ path: url.pathname, Page })
        setPending(false)
      })
    }
    function click(event) {
      const link = event.target.closest?.('a[href]')
      if (!link || link.target || link.hasAttribute('download') || event.defaultPrevented ||
        event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const url = new URL(link.href)
      if (url.origin !== location.origin || !['/', '/ucet'].includes(url.pathname)) return
      if (url.pathname === location.pathname) {
        // A section link can supersede an in-flight account request.
        request++
        setPending(false)
        return
      }
      event.preventDefault()
      warm()
      visit(url, true)
    }
    function back() { visit(new URL(location.href), false) }
    function home() { visit(new URL('/', location.href), true) }

    // Idle warming is optional on metered connections. Intent still starts it immediately.
    const idle = !navigator.connection?.saveData && window.requestIdleCallback?.(warm)
    document.addEventListener('pointerover', intent)
    document.addEventListener('focusin', intent)
    document.addEventListener('click', click)
    window.addEventListener('popstate', back)
    window.addEventListener('ag:home', home)
    return () => {
      request++
      if (idle) window.cancelIdleCallback(idle)
      document.removeEventListener('pointerover', intent)
      document.removeEventListener('focusin', intent)
      document.removeEventListener('click', click)
      window.removeEventListener('popstate', back)
      window.removeEventListener('ag:home', home)
    }
  }, [route.path])

  return { route, pending }
}

export { loadAccount }
