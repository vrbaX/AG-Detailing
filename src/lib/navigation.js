import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { reducedMotion, softwareRendered } from './motion.js'

let activeTransition
let accountModule
function loadAccount() {
  accountModule ??= import('../components/AccountPage').catch(error => {
    accountModule = null
    throw error
  })
  return accountModule
}

// The crossfade already brings new content in. Replaying each entrance inside it
// makes the page dip, so jump those to their end. Scroll effects stay untouched.
function withoutEntrances(change) {
  const before = new Set(document.getAnimations?.())
  change()
  for (const animation of document.getAnimations?.() || []) {
    if (before.has(animation) || !animation.animationName || animation.timeline !== document.timeline) continue
    if (animation.effect.getComputedTiming().endTime !== Infinity) animation.finish()
  }
}

function hurry(transition) {
  transition.ready.then(() => {
    for (const animation of document.getAnimations?.() || []) {
      if (animation.effect.pseudoElement?.startsWith('::view-transition')) animation.updatePlaybackRate(4)
    }
  }, () => {})
}

const waiting = []
let lastChange = -Infinity

// Never hold a snapshot open for a network request. Only animate the DOM swap.
// `after` runs once the new DOM is in place, for example to scroll to it.
// Cutting a running crossfade short would jump, so a quick second change speeds
// it up and then fades once to the latest state.
export function animateChange(kind, change, after, { entrances = kind === 'home' || kind === 'account' } = {}) {
  waiting.push({ kind, change, after, entrances })
  if (activeTransition) hurry(activeTransition)
  else runChanges()
}

function runChanges() {
  const changes = waiting.splice(0)
  const { kind, entrances } = changes.at(-1)
  function apply(keepEntrances) {
    const commit = () => flushSync(() => changes.forEach(({ change }) => change()))
    if (keepEntrances) commit()
    else withoutEntrances(commit)
    changes.forEach(({ after }) => after?.())
  }
  if (!document.startViewTransition || reducedMotion() || softwareRendered()) {
    // The new content plays its own entrance, unless it would restart on every quick click.
    const now = performance.now()
    const quick = now - lastChange < 400
    lastChange = now
    apply(entrances || !quick)
    return
  }
  const root = document.documentElement
  root.dataset.motion = kind
  const animation = document.startViewTransition(() => apply(entrances))
  activeTransition = animation
  // The browser skips the animation when the tab is hidden or resized.
  animation.ready.catch(error => {
    if (error.name !== 'AbortError' && error.name !== 'InvalidStateError') console.error(error)
  })
  animation.finished.finally(() => {
    activeTransition = null
    delete root.dataset.motion
    if (waiting.length) runChanges()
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
    const warmed = new Set()
    function warm(path) {
      if (path === route.path || warmed.has(path)) return
      warmed.add(path)
      preparePhoto(path === '/ucet' ? 'garage' : path === '/rezervace' ? 'polish' : 'studio')
      if (path === '/ucet') loadAccount().catch(() => {})
    }
    function intent(event) {
      const link = event.target.closest?.('a[href^="/"]')
      if (link) warm(link.pathname)
    }
    async function visit(url, push, state = null) {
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
          history.pushState(state, '', url)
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
      if (url.origin !== location.origin || !['/', '/ucet', '/rezervace'].includes(url.pathname)) return
      if (url.pathname === location.pathname) {
        // A section link can supersede an in-flight account request.
        request++
        setPending(false)
        return
      }
      event.preventDefault()
      warm(url.pathname)
      // Keep the garage selection in this tab, out of shared URLs.
      visit(url, true, link.dataset.vehicle ? { vehicleId: link.dataset.vehicle } : null)
    }
    function back() { visit(new URL(location.href), false) }
    function home() { visit(new URL('/', location.href), true) }

    // Check for a graphics card before the first transition needs the answer.
    const check = window.requestIdleCallback?.(softwareRendered)
    // Idle warming is optional on metered connections. Intent still starts it immediately.
    const idle = !navigator.connection?.saveData && window.requestIdleCallback?.(() => warm(route.path === '/ucet' ? '/' : '/ucet'))
    document.addEventListener('pointerover', intent)
    document.addEventListener('focusin', intent)
    document.addEventListener('click', click)
    window.addEventListener('popstate', back)
    window.addEventListener('ag:home', home)
    return () => {
      request++
      if (idle) window.cancelIdleCallback(idle)
      if (check) window.cancelIdleCallback(check)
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
