import { statusLabels } from './bookingStatus.js'

export const jobSteps = ['pending', 'confirmed', 'in_progress', 'quality_check', 'ready_for_pickup', 'completed']

// The database names the person behind each change. The account only says what happened.
const internal = /^Administrátor (změnil|převzal)/
const plain = [
  [/^Administrátor potvrdil termín/, ''],
  [/^Stav zakázky: \w+$/, ''],
  [/^Žádost o termín( bez účtu)? byla přijata\.$/, ''],
  [/^Zákazník přijal nový termín přistavení\.$/, 'Nový termín je potvrzený.'],
  [/^Zákazník navrhl termín (.+)\.$/, 'Návrh termínu $1 odeslán.'],
  [/^Zákazník požádal o zrušení rezervace\.$/, 'Žádost o zrušení odeslána.'],
  [/^Zákazník vzal svou žádost zpět\.$/, 'Žádost vzata zpět.'],
]

// Null hides the whole update. An empty text means the step itself says enough.
export function updateText(update) {
  const message = (update.message || '').trim()
  if (internal.test(message)) return null
  const rule = plain.find(([pattern]) => pattern.test(message))
  const text = rule ? message.replace(rule[0], rule[1]) : message
  return !text || (rule && !rule[1]) || text === statusLabels[update.status] ? '' : text
}

export function latestNote(updates) {
  return updates.map(updateText).find(Boolean) || ''
}

// A moved or cancelled booking stays on the last step it reached.
export function currentStep(status, updates) {
  if (jobSteps.includes(status)) return jobSteps.indexOf(status)
  const reached = updates.find(item => jobSteps.includes(item.status))?.status
  return Math.max(0, jobSteps.indexOf(reached || (status === 'rescheduled' ? 'confirmed' : 'pending')))
}

// Join the steps with their dates and notes. Updates arrive newest first, the story reads oldest first.
export function jobStory(status, updates) {
  const current = currentStep(status, updates)
  const cancelled = status === 'cancelled'
  const story = jobSteps.map((step, index) => ({
    step, at: null, notes: [],
    state: index < current || cancelled ? 'done' : index === current ? 'current' : 'next',
  })).slice(0, cancelled ? current + 1 : undefined)
  if (cancelled) story.push({ step: 'cancelled', at: null, notes: [], state: 'current' })

  let place = 0
  for (const update of [...updates].reverse()) {
    const found = story.findIndex(item => item.step === update.status)
    if (found >= 0) place = found
    const text = updateText(update)
    if (text === null) continue
    const entry = story[place]
    if (found >= 0) entry.at ||= update.created_at
    if (text) entry.notes.push({ id: update.id, at: update.created_at, text })
  }
  return story
}

// Match by meaning, because the catalogue uses shorter names than the website.
export function servicePhoto(name = '') {
  const index = /interiér/i.test(name) ? 0 : /korekc|lešt/i.test(name) ? 2 : /ochran|keram/i.test(name) ? 3 : 1
  return `/images/service-${index}.webp`
}
