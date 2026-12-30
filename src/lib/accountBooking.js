import { services } from './calculator.js'
import { partnershipSummary, planSummary } from './reservation.js'

export function reservationLink(serviceName) {
  const params = new URLSearchParams({ ucet: '1', zpusob: 'web' })
  const service = services.find(item => item.title === serviceName)
  if (service) params.set('sluzba', service.id)
  return '/rezervace?' + params
}

export function accountRequest(plan, fields, account) {
  const vehicle = account.vehicles.find(item => item.id === fields.vehicleId)
  if (!vehicle) throw new Error('Vyberte vůz ze své garáže.')
  const service = account.services.find(item => item.name === plan.service.title)
  if (!service) throw new Error('Tato služba není dostupná. Vyberte prosím jinou.')
  return {
    p_vehicle_id: vehicle.id,
    p_service_id: service.id,
    // PostgreSQL resolves the named zone for the requested day, including summer time.
    p_start_at: `${fields.date} ${fields.time} Europe/Prague`,
    p_customer_note: [partnershipSummary(plan, fields), planSummary(plan), 'Telefon ' + fields.phone.trim(), fields.note.trim()].filter(Boolean).join('\n'),
  }
}
