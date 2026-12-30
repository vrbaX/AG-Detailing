import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Keep in step with --motion-close in index.css.
export const closeTime = 300
const rollTime = 420
const glideTime = 320
const ease = 'cubic-bezier(.2,.72,.24,1)'

export function reducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Without a graphics card the browser blends full-screen snapshots on the CPU.
let software
export function softwareRendered() {
  if (software === undefined) {
    const context = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true })
    software = !context
    context?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return software
}

// Ease out, land exactly on the target and keep intermediate prices in tens.
export function rollValue(from, to, progress) {
  if (progress >= 1) return to
  const value = from + (to - from) * (1 - (1 - Math.max(0, progress)) ** 3)
  return Math.abs(to - from) < 50 ? Math.round(value) : Math.round(value / 10) * 10
}

// Hold the last value while its closing transition plays, then let it go.
export function usePresence(value) {
  const [last, setLast] = useState(value || null)
  if (value && value !== last) setLast(value)
  const open = Boolean(value)
  const present = open || last !== null
  useEffect(() => {
    if (open || !present) return undefined
    const timer = setTimeout(() => setLast(null), reducedMotion() ? 0 : closeTime)
    return () => clearTimeout(timer)
  }, [open, present])
  return { open, value: value || last }
}

function measure(list) {
  return new Map(Array.from(list?.children || [], item =>
    [item, { x: item.offsetLeft - list.offsetLeft, y: item.offsetTop - list.offsetTop }]))
}

// Glide the children that stay in a list to their new places. Layout offsets
// ignore scrolling and running transforms, so quick updates stay accurate.
export function useGlide() {
  const list = useRef(null)
  const places = useRef(new Map())
  const watched = useRef(null)
  const observer = useRef(null)
  useLayoutEffect(() => {
    // A card that expands moves its neighbours without a render. Keep up with it.
    if (watched.current !== list.current) {
      observer.current?.disconnect()
      watched.current = list.current
      if (list.current) {
        observer.current = new ResizeObserver(() => { places.current = measure(list.current) })
        observer.current.observe(list.current)
      }
    }
    const next = measure(list.current)
    const still = reducedMotion()
    for (const [item, place] of next) {
      const before = places.current.get(item)
      if (still || !before || (before.x === place.x && before.y === place.y)) continue
      item.animate([
        { translate: `${before.x - place.x}px ${before.y - place.y}px` },
        { translate: '0 0' },
      ], { duration: glideTime, easing: ease })
    }
    places.current = next
  })
  useEffect(() => () => {
    observer.current?.disconnect()
    watched.current = null
  }, [])
  return list
}

export function useRoll(value, format) {
  const node = useRef(null)
  const shown = useRef(value)
  useLayoutEffect(() => {
    const from = shown.current
    if (from === value) return undefined
    if (reducedMotion()) {
      shown.current = value
      return undefined
    }
    const element = node.current
    const start = performance.now()
    let frame
    function paint(now) {
      const progress = Math.max(0, now - start) / rollTime
      shown.current = rollValue(from, value, progress)
      element.textContent = format(shown.current)
      if (progress < 1) frame = requestAnimationFrame(paint)
    }
    paint(start)
    element.animate([{ color: 'var(--rosso)' }, {}], { duration: rollTime, easing: ease })
    return () => {
      cancelAnimationFrame(frame)
      element.textContent = format(value)
    }
  }, [value])
  return node
}
