import { partnershipSummary, planSummary } from './reservation.js'

export function guestRequest(plan, fields) {
  return {
    p_service: plan.service.title,
    // The database interprets this wall time in Europe/Prague, even for visitors abroad.
    p_local_start: `${fields.date}T${fields.time}`,
    p_name: fields.name.trim(),
    p_phone: fields.phone.trim(),
    p_email: fields.email.trim() || null,
    p_vehicle: fields.vehicle?.trim() || null,
    p_note: [partnershipSummary(plan), planSummary(plan), fields.note.trim()].filter(Boolean).join('\n'),
  }
}

export function contactError({ phone, email }) {
  if (!/^\+?\d{9,15}$/.test(phone.replace(/[\s()-]/g, ''))) {
    return { field: 'phone', message: 'Zadejte telefon s 9 až 15 číslicemi, případně s předvolbou.' }
  }
  if (email?.trim() && !/^[^@\s]+@[^@\s]+[.][^@\s]+$/.test(email.trim())) {
    return { field: 'email', message: 'Zadejte platný e-mail nebo toto pole ponechte prázdné.' }
  }
  return null
}

// These public RPCs accept the publishable key alone. No Auth client or session is needed.
export async function callGuestRpc(name, request, messages, unavailable) {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error(unavailable)

  let response
  try {
    response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new Error('Odeslání se nepodařilo ověřit. Zkontrolujte připojení nebo nás kontaktujte.')
  }

  const result = await response.json().catch(() => null)
  if (response.ok) return result
  throw new Error(messages[result?.message] || unavailable)
}

export async function submitGuestBooking(request) {
  const unavailable = 'Online rezervace jsou dočasně nedostupné. Zkuste to prosím později.'
  const id = await callGuestRpc('request_guest_booking', request, {
    'This time is no longer available': 'Tento termín už je obsazený. Vyberte prosím jiný.',
    'Choose a future start time': 'Vyberte platné datum a čas v budoucnosti.',
    'Service is unavailable': 'Tato služba teď není dostupná. Vyberte prosím jinou.',
    'Invalid guest details': 'Zkontrolujte prosím své kontaktní údaje.',
  }, unavailable)
  if (typeof id !== 'string' || !id) throw new Error(unavailable)
  return id
}
