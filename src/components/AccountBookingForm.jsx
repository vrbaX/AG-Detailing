import { useEffect, useState } from 'react'
import { getSupabase, verifiedUser } from '../lib/supabase'
import { accountRequest, newVehicle } from '../lib/accountBooking'
import { reservationParams } from '../lib/reservation'
import BookingForm from './BookingForm'

const carFields = 'id, make, model, registration'

async function loadGarage(client, id) {
  const [profile, vehicles, services] = await Promise.all([
    client.from('profiles').select('phone').eq('id', id).single(),
    client.from('vehicles').select(carFields).eq('owner_id', id).order('created_at', { ascending: false }),
    client.from('service_catalog').select('id, name').eq('active', true).order('sort_order').order('id'),
  ])
  if (profile.error || vehicles.error || services.error) throw new Error()
  return { phone: profile.data.phone, vehicles: vehicles.data, services: services.data }
}

export default function AccountBookingForm(props) {
  const [account, setAccount] = useState(null)
  const [error, setError] = useState('')
  const client = getSupabase()

  useEffect(() => {
    let active = true
    let owner
    function unavailable(message) {
      if (!active) return
      setAccount(null)
      setError(message)
    }
    const signIn = 'Pro rezervaci z garáže se prosím znovu přihlaste.'
    if (!client) {
      unavailable(signIn)
      return
    }
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (owner && session?.user.id !== owner)) {
        unavailable(signIn)
        active = false
      }
    })
    async function load() {
      owner = (await verifiedUser(client))?.id
      if (!owner) return unavailable(signIn)
      const garage = await loadGarage(client, owner)
      if (active) setAccount({ ...garage, owner })
    }
    load().catch(() => unavailable('Garáž se nepodařilo načíst. Vraťte se do účtu a zkuste to znovu.'))
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [client])

  async function submit(plan, fields, chooseVehicle) {
    if ((await verifiedUser(client))?.id !== account.owner) {
      setAccount(null)
      setError('Platnost přihlášení skončila. Přihlaste se prosím znovu.')
      throw new Error('Platnost přihlášení skončila.')
    }
    let { vehicles } = account
    let { vehicleId } = fields
    if (vehicleId === 'new') {
      const { data: car, error: rejected } = await client.from('vehicles')
        .insert(newVehicle(fields, account.owner)).select(carFields).single()
      if (rejected) throw new Error('Vůz se nepodařilo uložit. Zkuste to prosím znovu.')
      // Select the saved car right away, so another attempt cannot add it twice.
      vehicles = [car, ...vehicles]
      vehicleId = car.id
      setAccount({ ...account, vehicles })
      chooseVehicle(car.id)
    }
    const { error } = await client.rpc('request_booking', accountRequest(plan, { ...fields, vehicleId }, { ...account, vehicles }))
    if (error) {
      const messages = {
        'This time is no longer available': 'Tento termín už je obsazený. Vyberte prosím jiný.',
        'Choose a future start time': 'Vyberte datum a čas v budoucnosti.',
        'Vehicle not found': 'Vůz už není v garáži. Vyberte prosím jiný.',
        'Service is unavailable': 'Tato služba není dostupná. Vyberte prosím jinou.',
      }
      throw new Error(messages[error.message] || 'Žádost se nepodařilo potvrdit. Zkontrolujte své zakázky v účtu.')
    }
  }

  if (account) return <BookingForm {...props} account={account} onSubmit={submit} />
  return (
    <div className="reserve-grid">
      <div className="reserve-main">
        {props.children}
      </div>
      {props.plan.method !== 'telefon' && <aside className="reserve-sheet reserve-gate" aria-label="Rezervace z garáže">
        <h2>Vaše garáž<span>.</span></h2>
        <p role="status">{error || 'Načítám garáž…'}</p>
        {error && <>
          <a className="button-primary" href="/ucet#garaz">Do mého účtu</a>
          <a className="text-link" href={'/rezervace?' + reservationParams(props.plan)}>Rezervovat bez účtu</a>
        </>}
      </aside>}
    </div>
  )
}
