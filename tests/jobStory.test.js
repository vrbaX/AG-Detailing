import test from 'node:test'
import assert from 'node:assert/strict'
import { currentStep, jobStory, latestNote, servicePhoto, updateText } from '../src/lib/jobStory.js'

const update = (id, status, message) => ({ id, status, message, created_at: `2026-12-${10 + id}T08:00:00Z` })
const moved = 'Administrátor změnil termín přistavení na 14.01.2027 10:00. Stav a průběh zakázky zůstávají zachovány.'

test('changes made by an administrator are never shown', () => {
  for (const text of [moved, 'Administrátor změnil přiřazení zakázky.',
    'Administrátor převzal správu zakázky po změně role zaměstnance. Stav zakázky zůstává zachován.']) {
    assert.equal(updateText({ status: 'confirmed', message: text }), null)
  }
  assert.equal(updateText({ status: 'confirmed', message: 'Administrátor potvrdil termín a přiřadil zakázku členovi týmu.' }), '')
})

test('messages say what happened, and staff messages stay as written', () => {
  assert.equal(updateText(update(1, 'confirmed', 'Zákazník navrhl termín 07.01.2027 10:00.')), 'Návrh termínu 07.01.2027 10:00 odeslán.')
  assert.equal(updateText(update(1, 'in_progress', 'Stav zakázky: in_progress')), '')
  assert.equal(updateText(update(1, 'in_progress', 'Práce probíhá')), '')
  assert.equal(updateText(update(1, 'confirmed', 'Přivezte prosím vůz umytý.')), 'Přivezte prosím vůz umytý.')
  assert.equal(latestNote([update(3, 'confirmed', moved), update(2, 'confirmed', 'Těšíme se.')]), 'Těšíme se.')
  assert.equal(latestNote([update(3, 'confirmed', moved)]), '')
})

test('the story joins steps, dates and notes', () => {
  const story = jobStory('in_progress', [
    update(5, 'in_progress', 'Stav zakázky: in_progress'),
    update(4, 'confirmed', 'Přijeďte zadním vjezdem.'),
    update(3, 'confirmed', moved),
    update(2, 'confirmed', 'Termín potvrzen'),
    update(1, 'pending', 'Žádost o termín byla přijata.'),
  ])
  assert.deepEqual(story.map(item => item.state), ['done', 'done', 'current', 'next', 'next', 'next'])
  assert.equal(story[0].at, '2026-12-11T08:00:00Z')
  assert.deepEqual(story[1].notes.map(note => note.text), ['Přijeďte zadním vjezdem.'])
  assert.equal(story[3].at, null)
})

test('moved and cancelled bookings keep the last step they reached', () => {
  const updates = [update(2, 'confirmed', ''), update(1, 'pending', '')]
  assert.equal(currentStep('rescheduled', updates), 1)
  assert.equal(currentStep('rescheduled', []), 1)
  const story = jobStory('cancelled', [update(3, 'cancelled', 'Rezervace byla zrušena na žádost zákazníka.'), ...updates])
  assert.deepEqual(story.map(item => item.step), ['pending', 'confirmed', 'cancelled'])
  assert.equal(story[2].notes.length, 1)
  assert.equal(story[2].state, 'current')
})

test('each service gets its own photo under both sets of names', () => {
  assert.deepEqual(['Čištění interiéru', 'Péče o exteriér', 'Korekce laku', 'Ochrana laku'].map(servicePhoto),
    ['Hloubkové čištění interiéru', 'Mytí a dekontaminace laku', 'Jednokrokové leštění laku', 'Keramická ochrana laku'].map(servicePhoto))
})
