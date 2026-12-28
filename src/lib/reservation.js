import { readQuote, quoteParams } from './calculator.js'

// Presets express preferences for one catalog service. Pricing stays with the calculator.
export const presets = [
  { id: 'normal', name: 'Normální', count: 2 },
  { id: 'exclusive', name: 'Exkluzivní', count: 6 },
  { id: 'vip', name: 'VIP', count: 10 },
]

// Saved volby URLs use array indices. Append new choices without reordering old ones.
const options = {
  interior: [
    'Vysátí interiéru', 'Čištění plastů', 'Tepování koberců',
    'Čištění sedadel', 'Ošetření kůže', 'Čištění zavazadlového prostoru',
    'Mytí skel zevnitř', 'Čištění stropnice',
    'Čištění pásů', 'Odstranění zvířecích chlupů',
  ],
  exterior: [
    'Ruční mytí karoserie', 'Mytí kol', 'Odstranění asfaltu',
    'Odstranění polétavé rzi', 'Ošetření pneumatik', 'Ochrana skel',
    'Mytí podběhů', 'Čištění rámů dveří',
    'Odstranění hmyzu', 'Čištění koncovek výfuku',
  ],
  correction: [
    'Příprava laku', 'Jednokrokové leštění', 'Rozleštění jemných škrábanců',
    'Leštění lesklých lišt', 'Leštění prahů dveří', 'Leštění světlometů',
    'Leštění zadních světel', 'Leštění klik dveří',
    'Leštění sloupků dveří', 'Odstranění vodních skvrn',
  ],
  protection: [
    'Odmaštění povrchu', 'Keramická ochrana laku', 'Ochrana vnějších plastů',
    'Ochrana skel', 'Ochrana disků kol', 'Ochrana světlometů',
    'Ochrana zadních světel', 'Ošetření těsnění dveří',
    'Ochrana zrcátek', 'Ochrana lesklých lišt',
  ],
}

export function readReservation(params) {
  const quote = readQuote(params)
  const choices = options[quote.service.id]
  const preset = presets.find(item => item.id === params.get('balicek')) || presets[0]
  const selected = params.has('volby')
    ? params.get('volby').split(',')
    : choices.slice(0, preset.count).map((_, index) => String(index))
  const indices = choices.map((_, index) => index).filter(index => selected.includes(String(index)))
  const custom = indices.length !== preset.count || indices.some((value, index) => value !== index)
  const method = params.get('zpusob')
  return {
    ...quote, choices, preset, indices, custom,
    method: ['telefon', 'web'].includes(method) ? method : null,
  }
}

export function reservationParams(plan) {
  const params = quoteParams(plan)
  params.set('balicek', plan.preset.id)
  params.set('volby', plan.indices.join(','))
  if (plan.method) params.set('zpusob', plan.method)
  return params
}

export function planSummary(plan) {
  return [
    plan.service.name,
    plan.vehicle.label,
    plan.condition.label,
    `odhad ${plan.estimate.toLocaleString('cs-CZ')} Kč`,
    plan.preset.name + (plan.custom ? ' (upraveno)' : ''),
    plan.indices.map(index => plan.choices[index]).join(', '),
  ].join(' · ')
}
