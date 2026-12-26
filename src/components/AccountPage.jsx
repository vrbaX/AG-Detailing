import '../portal.css'
import { Brand } from './Navbar'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, UserRound } from 'lucide-react'
import { getSupabase, supabaseConfigured } from '../lib/supabase'
import { accountCallback, clearAuthLink, readAuthLink } from '../lib/authLinks'
import StaffDashboard from './StaffDashboard'
import { animateChange } from '../lib/navigation'

const accountRedirect = accountCallback(import.meta.env.VITE_SITE_URL)
const authForms = {
  login: { label: 'Vítejte zpět', title: 'Přihlášení', action: 'Přihlásit se' },
  register: { label: 'Nový účet', title: 'Registrace', action: 'Vytvořit účet' },
  reset: { label: 'Obnova přístupu', title: 'Obnovit heslo', action: 'Odeslat odkaz' },
  update: { label: 'Obnova přístupu', title: 'Nové heslo', action: 'Uložit heslo' },
}
const expiredLink = 'Odkaz už není platný. Nechte si poslat nový odkaz pro obnovu hesla.'

const statusLabels = {
  pending: 'Čeká na potvrzení',
  confirmed: 'Termín potvrzen',
  in_progress: 'Práce probíhá',
  quality_check: 'Závěrečná kontrola',
  ready_for_pickup: 'Připraveno k vyzvednutí',
  completed: 'Dokončeno',
  cancelled: 'Zrušeno',
  rescheduled: 'Změna termínu',
}
const progressSteps = ['pending', 'confirmed', 'in_progress', 'quality_check', 'ready_for_pickup', 'completed']
const progressLabels = ['Přijato', 'Potvrzeno', 'V realizaci', 'Kontrola', 'Připraveno', 'Dokončeno']


function getFriendlyError(error, context = 'general') {
  const message = String(error?.message || '').toLowerCase()
  if (error?.code === 'same_password') return 'Nové heslo se musí lišit od původního.'
  if (message.includes('invalid login credentials')) return 'Nesprávný e-mail nebo heslo. Zkontrolujte přihlašovací údaje a zkuste to znovu.'
  if (message.includes('email not confirmed')) return 'Nejdříve potvrďte svou e-mailovou adresu pomocí odkazu v e-mailu.'
  if (message.includes('user already registered') || message.includes('already been registered')) return 'Účet s touto e-mailovou adresou už existuje. Přihlaste se nebo obnovte heslo.'
  if (message.includes('password') && (message.includes('weak') || message.includes('short') || message.includes('least'))) return 'Heslo nesplňuje bezpečnostní požadavky. Zvolte silnější heslo.'
  if (message.includes('invalid email') || message.includes('unable to validate email')) return 'Zadejte platnou e-mailovou adresu.'
  if (error?.status === 429 || message.includes('too many requests')) return 'Bylo provedeno příliš mnoho pokusů. Chvíli počkejte a zkuste to znovu.'
  if (message.includes('this time is no longer available') || message.includes('selected time is not available')) return 'Tento termín už není volný. Vyberte prosím jiný.'
  if (message.includes('choose a future start time')) return 'Vyberte datum a čas v budoucnosti.'
  if (message.includes('cannot reschedule a job after work has started')) return 'Termín již nelze změnit, protože práce na zakázce začala.'
  if (message.includes('service is unavailable')) return 'Vybraná služba už není dostupná. Obnovte stránku a vyberte jinou.'
  if (message.includes('vehicle not found')) return 'Vybrané vozidlo se nepodařilo najít. Obnovte stránku a zkuste to znovu.'
  if (error?.code === '23505') return 'Tento záznam už existuje.'
  if (error?.code === '23503') return 'Záznam nelze uložit, protože související údaje už nejsou dostupné.'
  if (error?.code === '42501' || message.includes('row-level security')) return 'K této akci nemáte oprávnění. Odhlaste se a znovu přihlaste; pokud problém přetrvá, kontaktujte správce.'
  if (message.includes('fetch') || message.includes('network')) return 'Nepodařilo se spojit se serverem. Zkontrolujte připojení a zkuste to znovu.'
  if (context === 'vehicle') return 'Vozidlo se nepodařilo uložit. Zkontrolujte údaje a zkuste to znovu.'
  if (context === 'booking') return 'Žádost o termín se nepodařilo odeslat. Zkontrolujte údaje a zkuste to znovu.'
  if (context === 'profile') return 'Nepodařilo se načíst zákaznický profil. Obnovte stránku nebo se znovu přihlaste.'
  if (context === 'services') return 'Nepodařilo se načíst nabídku služeb. Obnovte stránku.'
  if (context === 'vehicles') return 'Nepodařilo se načíst vaše vozidla. Obnovte stránku.'
  return 'Něco se nepodařilo. Zkuste to prosím znovu.'
}

function localDate(value) {
  if (!value) return 'Termín zatím není stanoven'
  return new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

async function fetchAllRows(buildQuery, pageSize = 500) {
  const rows = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1)
    if (error) return { data: null, error }
    rows.push(...(data || []))
    if (!data || data.length < pageSize) break
  }
  return { data: rows, error: null }
}

function PasswordField({ label, name = 'password', autoComplete = 'new-password' }) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const action = `${visible ? 'Skrýt' : 'Zobrazit'} ${label.toLowerCase()}`
  const Icon = visible ? EyeOff : Eye

  return (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input id={id} type={visible ? 'text' : 'password'} name={name}
          autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          placeholder={name === 'password' ? 'Minimálně 8 znaků' : undefined}
          minLength={8} required />
        <button type="button" className="password-toggle" aria-controls={id}
          aria-label={action} title={action}
          onMouseDown={event => event.preventDefault()}
          onClick={() => setVisible(value => !value)}>
          <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

export default function AccountPage() {
  const [link] = useState(readAuthLink)
  const [supabase] = useState(getSupabase)
  const [authSession, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState('login')
  // Keep the dashboard and its data requests out of the password form.
  const session = mode === 'update' ? null : authSession
  const [readyFor, setReadyFor] = useState(null)
  const dashboardRequest = useRef(0)
  const bookingOpened = useRef(false)
  const ready = Boolean(readyFor && readyFor === session?.user?.id)
  function switchMode(next) {
    animateChange('form', () => {
      setMode(next)
      setError('')
      setMessage('')
    })
  }
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [profile, setProfile] = useState(null)
  const [vehicles, setVehicles] = useState([])
  const [services, setServices] = useState([])
  const [bookings, setBookings] = useState([])
  const [updates, setUpdates] = useState([])
  const [customers, setCustomers] = useState({})
  const [team, setTeam] = useState([])
  const [vehicleForm, setVehicleForm] = useState({ make: '', model: '', year: '', registration: '' })
  const [bookingForm, setBookingForm] = useState({ vehicle: '', service: '', start: '', note: '' })
  const [yearOptions] = useState(() => Array.from({ length: new Date().getFullYear() - 1885 }, (_, index) => String(new Date().getFullYear() + 1 - index)))
  const [showVehicleForm, setShowVehicleForm] = useState(false)

  useEffect(() => {
    if (!message) return undefined
    const timeout = window.setTimeout(() => setMessage(''), 4500)
    return () => window.clearTimeout(timeout)
  }, [message])

  useEffect(() => {
    if (!supabaseConfigured) {
      setLoading(false)
      return
    }
    let active = true
    function beginRecovery(userId) {
      // Preserve the form on refresh without saving tokens in the URL or history state.
      history.replaceState({ ...history.state, recoveryFor: userId }, '', location.href)
      setMode('update')
      setError('')
      setMessage('')
    }
    async function restoreSession() {
      const initError = link.hasToken && (await supabase.auth.initialize()).error
      const { data, error } = await supabase.auth.getSession()
      if (!active) return
      const current = data.session
      if (link.failed || link.recovery || link.signup || link.hasToken) clearAuthLink()
      if (link.failed || initError || (link.recovery && (!link.hasToken || error || !current))) {
        setMode(link.signup ? 'login' : 'reset')
        setError(link.signup ? 'Odkaz pro potvrzení e-mailu už není platný.' : expiredLink)
      } else if (current && (link.recovery || history.state?.recoveryFor === current.user.id)) {
        beginRecovery(current.user.id)
      } else if (link.signup && current) {
        setMessage('E-mailová adresa byla potvrzena. Váš účet je připravený.')
      }
      setSession(current)
      setLoading(false)
    }
    restoreSession().catch(error => {
      if (!active) return
      if (link.hasToken || link.failed) clearAuthLink()
      setError(getFriendlyError(error))
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active || event === 'INITIAL_SESSION') return
      if (event === 'PASSWORD_RECOVERY' && link.recovery && nextSession) {
        beginRecovery(nextSession.user.id)
      } else if (event === 'SIGNED_OUT' || (history.state?.recoveryFor && history.state.recoveryFor !== nextSession?.user.id)) {
        history.replaceState({ ...history.state, recoveryFor: null }, '', location.href)
        setMode('login')
      }
      setSession(nextSession)
      setLoading(false)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [link, supabase])

  useEffect(() => {
    if (!ready || !profile || bookingOpened.current) return
    if (new URLSearchParams(window.location.search).get('rezervace') !== '1' || profile.role !== 'customer') return undefined
    bookingOpened.current = true
    document.getElementById(vehicles.length ? 'rezervace' : 'garaz')?.scrollIntoView({ block: 'start' })
  }, [ready, profile, vehicles.length])

  useEffect(() => {
    if (!session?.user || !['admin','employee'].includes(profile?.role)) return undefined
    const channel = supabase.channel(`staff-bookings-${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        loadDashboard()
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [session?.user?.id, profile?.role])

  useEffect(() => {
    if (!session?.user) {
      bookingOpened.current = false
      setReadyFor(null)
      setProfile(null)
      setVehicles([])
      setBookings([])
      return
    }
    loadDashboard()
    return () => { dashboardRequest.current++ }
  }, [session?.user?.id])

  async function loadDashboard() {
    const request = ++dashboardRequest.current
    setLoading(true)
    setError('')
    const userId = session.user.id
    const { data: profileData, error: profileError } = await supabase
      .from('profiles').select('id, full_name, phone, role').eq('id', userId).single()
    if (request !== dashboardRequest.current) return
    if (profileError) setError(getFriendlyError(profileError, 'profile'))
    setProfile(profileData)

    const [{ data: vehicleData, error: vehicleError }, { data: serviceData, error: serviceError }] = await Promise.all([
      fetchAllRows(() => supabase.from('vehicles').select('*').order('created_at', { ascending: false }).order('id', { ascending: true })),
      supabase.from('service_catalog').select('id, name, estimated_minutes, buffer_minutes').eq('active', true).order('sort_order'),
    ])
    if (request !== dashboardRequest.current) return
    if (vehicleError) setError(getFriendlyError(vehicleError, 'vehicles'))
    if (serviceError) setError(getFriendlyError(serviceError, 'services'))
    setVehicles(vehicleData || [])
    setServices(serviceData || [])
    if (!bookingForm.vehicle && vehicleData?.[0]) setBookingForm(current => ({ ...current, vehicle: vehicleData[0].id }))
    if (!bookingForm.service && serviceData?.[0]) setBookingForm(current => ({ ...current, service: serviceData[0].id }))

    const staff = ['admin', 'employee'].includes(profileData?.role)
    const { data: bookingData, error: bookingError } = await fetchAllRows(() => {
      let query = supabase.from('bookings').select('*').order('start_at', { ascending: staff }).order('id', { ascending: true })
      if (!staff) query = query.eq('customer_id', userId)
      return query
    })
    if (request !== dashboardRequest.current) return
    if (bookingError) setError(getFriendlyError(bookingError, 'booking'))
    setBookings(bookingData || [])

    const ids = (bookingData || []).map(item => item.id)
    if (ids.length) {
      const { data: updateData } = await supabase.from('job_updates').select('*').in('booking_id', ids).order('created_at', { ascending: false })
      if (request !== dashboardRequest.current) return
      setUpdates(updateData || [])
    } else setUpdates([])

    if (staff) {
      const { data: people, error: peopleError } = await fetchAllRows(() => supabase.from('profiles').select('id, full_name, phone, email, role, created_at').order('created_at', { ascending: false }).order('id', { ascending: true }))
      if (request !== dashboardRequest.current) return
      if (peopleError) setError(getFriendlyError(peopleError, 'profile'))
      setTeam(people || [])
      setCustomers(Object.fromEntries((people || []).map(person => [person.id, person])))
    } else { setTeam([]); setCustomers({}) }
    setReadyFor(userId)
    setLoading(false)
  }

  async function handleAuth(event) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') || '').trim()
    const password = String(form.get('password') || '')
    try {
      if (mode === 'update') {
        if (password !== form.get('confirmPassword')) {
          setError('Hesla se neshodují. Zadejte je prosím znovu.')
          return
        }
        const { data } = await supabase.auth.getSession()
        if (!data.session || data.session.user.id !== authSession.user.id) {
          setError(expiredLink)
          return
        }
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        history.replaceState({ ...history.state, recoveryFor: null }, '', location.href)
        setMode('login')
        setMessage('Nové heslo bylo uloženo.')
      } else if (mode === 'register') {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: {
            data: { full_name: String(form.get('full_name') || '').trim() },
            emailRedirectTo: accountRedirect,
          },
        })
        if (error) throw error
        setMessage('Registrace proběhla. Pokud je vyžadováno ověření e-mailu, potvrďte jej přes odkaz v doručené zprávě.')
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: accountRedirect })
        if (error) throw error
        setMessage('Pokud účet s touto adresou existuje, pošleme odkaz pro změnu hesla.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch (error) {
      setError(getFriendlyError(error, 'auth'))
    } finally {
      setBusy(false)
    }
  }

  async function addVehicle(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    const { error: insertError } = await supabase.from('vehicles').insert({
      owner_id: session.user.id,
      make: vehicleForm.make.trim(),
      model: vehicleForm.model.trim(),
      year: vehicleForm.year ? Number(vehicleForm.year) : null,
      registration: vehicleForm.registration.trim() || null,
    })
    if (insertError) setError(getFriendlyError(insertError, 'vehicle'))
    else {
      setVehicleForm({ make: '', model: '', year: '', registration: '' })
      setShowVehicleForm(false)
      setMessage('Vozidlo bylo přidáno.')
      await loadDashboard()
    }
    setBusy(false)
  }

  async function requestBooking(event) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    const selectedDate = bookingForm.start.slice(0, 10)
    const selectedTime = bookingForm.start.slice(11, 16)
    const localStart = new Date(`${selectedDate}T${selectedTime}`)
    if (!selectedDate || !selectedTime || Number.isNaN(localStart.getTime())) {
      setError('Vyberte datum i čas přistavení vozidla.')
      setBusy(false)
      return
    }
    const { error: requestError } = await supabase.rpc('request_booking', {
      p_vehicle_id: bookingForm.vehicle,
      p_service_id: bookingForm.service,
      p_start_at: localStart.toISOString(),
      p_customer_note: bookingForm.note.trim() || null,
    })
    if (requestError) setError(getFriendlyError(requestError, 'booking'))
    else {
      setMessage('Žádost o termín byla odeslána. Počká na potvrzení.')
      setBookingForm(current => ({ ...current, start: '', note: '' }))
      await loadDashboard()
    }
    setBusy(false)
  }

  async function changeJobStatus(booking, status) {
    setBusy(true); setError('')
    const { error: updateError } = await supabase.rpc('staff_update_booking_status', {
      p_booking_id: booking.id, p_status: status, p_message: statusLabels[status],
    })
    if (updateError) setError(getFriendlyError(updateError, 'booking'))
    else await loadDashboard()
    setBusy(false)
  }

  async function claimJob(bookingId) {
    setBusy(true); setError(''); setMessage('')
    const { error: claimError } = await supabase.rpc('claim_booking', { p_booking_id: bookingId })
    if (claimError) setError(getFriendlyError(claimError, 'booking'))
    else { setMessage('Zakázka byla přiřazena k vašemu účtu.'); await loadDashboard() }
    setBusy(false)
  }

  async function assignJob(bookingId, employeeId) {
    setBusy(true); setError('')
    const { error: assignError } = await supabase.rpc('admin_assign_booking', { p_booking_id: bookingId, p_employee_id: employeeId || null })
    if (assignError) setError(getFriendlyError(assignError, 'booking'))
    else { setMessage(employeeId ? 'Zakázka byla potvrzena a přiřazena zaměstnanci.' : 'Zakázka byla uvolněna do nabídky.'); await loadDashboard() }
    setBusy(false)
  }

  async function rescheduleJob(bookingId, date, time) {
    setBusy(true); setError(''); setMessage('')
    const localStart = new Date(`${date}T${time}`)
    if (!date || !time || Number.isNaN(localStart.getTime()) || localStart <= new Date()) {
      setError('Vyberte budoucí datum a čas.')
      setBusy(false)
      return false
    }
    const { error: rescheduleError } = await supabase.rpc('admin_reschedule_booking', {
      p_booking_id: bookingId,
      p_new_start_at: localStart.toISOString(),
    })
    if (rescheduleError) { setError(getFriendlyError(rescheduleError, 'booking')); setBusy(false); return false }
    setMessage('Termín zakázky byl změněn. Průběh práce zůstal zachován.')
    await loadDashboard()
    setBusy(false)
    return true
  }

  async function setUserRole(userId, role) {
    setBusy(true); setError('')
    const { error: roleError } = await supabase.rpc('admin_set_user_role', { p_user_id: userId, p_role: role })
    if (roleError) setError(getFriendlyError(roleError, 'profile'))
    else { setMessage(role === 'employee' ? 'Uživatel byl přidán do týmu.' : 'Role uživatele byla změněna.'); await loadDashboard() }
    setBusy(false)
  }

  async function signOut() {
    await supabase.auth.signOut({ scope: 'local' })
    window.dispatchEvent(new Event('ag:home'))
  }

  const staff = ['admin', 'employee'].includes(profile?.role)
  const newestUpdate = useMemo(() => {
    const map = {}
    updates.forEach(item => { if (!map[item.booking_id]) map[item.booking_id] = item })
    return map
  }, [updates])
  const latestProgressStatus = useMemo(() => {
    const map = {}
    updates.forEach(item => {
      if (!map[item.booking_id] && progressSteps.includes(item.status)) map[item.booking_id] = item.status
    })
    return map
  }, [updates])

  if (!supabaseConfigured) return (
    <main className="account-shell">
      <a className="account-back" href="/">Zpět na web</a>
      <section className="account-card">
        <Brand href="/" />
        <h1>Přístup k účtu není nastaven</h1>
        <p>Chybí připojení k databázi. Přihlašování se aktivuje po nastavení proměnných projektu.</p>
      </section>
    </main>
  )

  if (!session) return (
    <main className="account-shell auth-scene">
      <div className="auth-photo" aria-hidden="true">
        <img src="/images/garage.webp" alt="" fetchPriority="high" />
      </div>
      <header className="auth-header wrap">
        <Brand href="/" />
        <a className="account-back" href="/">Zpět na web</a>
      </header>
      <div className="account-auth-layout wrap">
        <div className="account-intro">
          <span className="eyebrow">AG Detailing · Stříbro</span>
          <p className="auth-title">Zákaznická zóna<span>.</span></p>
          <p>Rezervujte si termín a sledujte průběh zakázky.</p>
        </div>
        {loading ? (
          <div className="account-card account-pending" role="status" aria-label="Načítání účtu">
            <div className="route-progress" />
          </div>
        ) : <section className="account-card">
          <div className="account-card-heading" key={mode}>
            <span className="eyebrow">{authForms[mode].label}</span>
            <h1>{authForms[mode].title}<span>.</span></h1>
            {mode === 'update' && <p>Nastavte si nové heslo pro {authSession.user.email}.</p>}
            {mode === 'reset' && <p>Pošleme vám odkaz pro nastavení nového hesla.</p>}
          </div>
          <form className="account-form" onSubmit={handleAuth} key={mode === 'update' ? 'update' : 'auth'}>
            {mode === 'register' && <label>Jméno a příjmení<input name="full_name" autoComplete="name" placeholder="Vaše jméno" required /></label>}
            {mode !== 'update' && <label>E-mail<input type="email" name="email" autoComplete="email" placeholder="vas@email.cz" required /></label>}
            {mode !== 'reset' && <PasswordField key={mode} label={mode === 'update' ? 'Nové heslo' : 'Heslo'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />}
            {mode === 'update' && <PasswordField name="confirmPassword" label="Potvrzení hesla" />}
            {mode === 'login' && <button className="account-text-button" type="button" onClick={() => switchMode('reset')}>Zapomenuté heslo?</button>}
            {error && <p role="alert" className="account-alert account-error">{error}</p>}
            {message && <p role="status" className="account-alert account-success">{message}</p>}
            <button className="account-submit" type="submit" disabled={busy}>{busy ? 'Chvíli strpení…' : authForms[mode].action}</button>
          </form>
          <div className="account-switch">
            {mode === 'login' && <>Ještě nemáte účet? <button onClick={() => switchMode('register')}>Zaregistrovat se</button></>}
            {mode === 'register' && <>Už účet máte? <button onClick={() => switchMode('login')}>Přihlásit se</button></>}
            {mode === 'update' && <button disabled={busy} onClick={signOut}>Odhlásit se</button>}
            {mode === 'reset' && <button onClick={() => switchMode('login')}>Zpět na přihlášení</button>}
          </div>
          <p className="account-legal">Pokračováním souhlasíte se zpracováním údajů nezbytných pro vedení zákaznického účtu.</p>
        </section>}
      </div>
    </main>
  )

  return (
    <main className="account-dashboard">
      {loading && ready && <div className="route-progress" aria-label="Aktualizace přehledu" role="status" />}
      <header className="account-topbar">
        <Brand href="/" />
        <div className="account-top-actions">
          <span><UserRound size={15} /> {profile?.full_name || session.user.email}</span>
          <button onClick={signOut}>Odhlásit</button>
        </div>
      </header>
      <div className="account-content">
        <div className="account-welcome">
          <div><span className="account-kicker">{staff ? 'SPRÁVA PROVOZU' : 'ZÁKAZNICKÝ ÚČET'}</span><h1>{staff ? 'Přehled zakázek.' : <>Váš vůz.<br /><em>Aktuální stav.</em></>}</h1></div>
          {staff ? <p>Přehled přijatých žádostí a aktuální práce.</p> : ready && (
            <a className="button-primary" onClick={() => { if (!vehicles.length) setShowVehicleForm(true) }} href={vehicles.length ? '#rezervace' : '#garaz'}>
              {vehicles.length ? 'Rezervovat termín' : 'Přidat první vozidlo'}
            </a>
          )}
        </div>
        {error && <p className="account-alert account-error">{error}</p>}
        {message && <p className="account-alert account-success">{message}</p>}
        {!ready ? <div className="account-loading">Načítání přehledu…</div> : staff ? (
          <StaffDashboard profile={profile} bookings={bookings} vehicles={vehicles} services={services}
            customers={customers} team={team} updates={updates} busy={busy} onStatusChange={changeJobStatus}
            onClaim={claimJob} onAssign={assignJob} onReschedule={rescheduleJob} onRefresh={loadDashboard} onRoleChange={setUserRole} />
        ) : (
          <>
            <section className="account-section" id="garaz">
              <div className="account-section-title"><div><span>GARÁŽ</span><h2>Vaše vozidla</h2></div><button className="account-outline-button" aria-expanded={showVehicleForm} onClick={() => setShowVehicleForm(!showVehicleForm)}>{showVehicleForm ? 'Zavřít formulář' : 'Přidat vozidlo'}</button></div>
              {showVehicleForm && <form className="account-inline-form" onSubmit={addVehicle}>
                <input placeholder="Značka" value={vehicleForm.make} onChange={e => setVehicleForm({...vehicleForm,make:e.target.value})} required />
                <input placeholder="Model" value={vehicleForm.model} onChange={e => setVehicleForm({...vehicleForm,model:e.target.value})} required />
                <select aria-label="Rok výroby" value={vehicleForm.year} onChange={e => setVehicleForm({...vehicleForm,year:e.target.value})}><option value="">Rok výroby</option>{yearOptions.map(year => <option key={year} value={year}>{year}</option>)}</select>
                <input placeholder="SPZ (volitelné)" value={vehicleForm.registration} onChange={e => setVehicleForm({...vehicleForm,registration:e.target.value})} />
                <button className="account-submit" disabled={busy}>Uložit vozidlo</button>
              </form>}
              <div className="account-vehicle-grid">
                {vehicles.map(vehicle => <article className="account-vehicle" key={vehicle.id}><div><h3>{vehicle.make} {vehicle.model}</h3><p>{vehicle.year || 'Rok neuveden'} {vehicle.registration ? '· ' + vehicle.registration : ''}</p></div></article>)}
                {!vehicles.length && <p className="account-empty">Zatím nemáte přidané vozidlo.</p>}
              </div>
            </section>
            <section className="account-section" id="rezervace">
              <div className="account-section-title"><div><span>REZERVACE</span><h2>Požádat o termín</h2></div></div>
              {!vehicles.length && <a className="account-prerequisite" onClick={() => setShowVehicleForm(true)} href="#garaz">Nejdřív přidejte vozidlo do garáže</a>}
              <form className="account-booking-form" onSubmit={requestBooking}>
                <label>Vozidlo<select value={bookingForm.vehicle} onChange={e => setBookingForm({...bookingForm,vehicle:e.target.value})} required><option value="">Vyberte vozidlo</option>{vehicles.map(v => <option key={v.id} value={v.id}>{v.make} {v.model}</option>)}</select></label>
                <label>Služba<select value={bookingForm.service} onChange={e => setBookingForm({...bookingForm,service:e.target.value})} required><option value="">Vyberte službu</option>{services.map(s => <option key={s.id} value={s.id}>{s.name} · {Math.round(s.estimated_minutes / 60 * 10) / 10} h práce</option>)}</select></label>
                <label>Datum přistavení<input type="date" value={bookingForm.start.slice(0,10)} onChange={e => setBookingForm(current => ({...current,start:e.target.value ? `${e.target.value}T${current.start.slice(11,16) || '09:00'}` : ''}))} min={new Date().toLocaleDateString('en-CA')} required /></label>
                <label>Čas přistavení<input type="time" value={bookingForm.start.slice(11,16)} min={bookingForm.start.slice(0,10) === new Date().toLocaleDateString('en-CA') ? new Date().toTimeString().slice(0,5) : undefined} onChange={e => setBookingForm(current => ({...current,start:current.start.slice(0,10) ? `${current.start.slice(0,10)}T${e.target.value}` : current.start}))} required /></label>
                <label>Poznámka<textarea rows="2" placeholder="Doplňující informace k vozu nebo službě" value={bookingForm.note} onChange={e => setBookingForm({...bookingForm,note:e.target.value})} /></label>
                <button className="account-submit" disabled={busy || !vehicles.length || !services.length}>Odeslat žádost</button>
                {!services.length && <p className="account-hint">Služby zatím nejsou v systému nastavené.</p>}
              </form>
            </section>
            <section className="account-section">
              <div className="account-section-title"><div><span>HISTORIE A PRŮBĚH</span><h2>Vaše zakázky</h2></div></div>
              <div className="customer-booking-list">
                {bookings.map(booking => {
                  const update = newestUpdate[booking.id]
                  const currentStatus = booking.status === 'rescheduled'
                    ? (latestProgressStatus[booking.id] || 'confirmed')
                    : booking.status
                  const currentStep = progressSteps.indexOf(currentStatus)
                  const completed = currentStatus === 'completed'
                  const progressPercent = completed ? 100 : Math.max(0, currentStep) / (progressSteps.length - 1) * 100
                  return <article className="customer-booking" key={booking.id}>
                    <div className="customer-booking-head"><div><span className="account-kicker">{statusLabels[booking.status] || booking.status}</span><h3>{vehicles.find(v => v.id === booking.vehicle_id)?.make} {vehicles.find(v => v.id === booking.vehicle_id)?.model}</h3><p>{localDate(booking.start_at)} · Předpokládané dokončení: {localDate(booking.estimated_end_at)}</p></div><span className={`booking-status-dot ${booking.status === 'cancelled' ? 'is-cancelled' : completed ? 'is-complete' : ''}`} /></div>
                    {booking.status === 'cancelled' ? (
                      <div className="booking-exception">Tato zakázka byla zrušena. Pokud chcete domluvit nový termín, kontaktujte nás.</div>
                    ) : (
                      <>
                        {booking.status === 'rescheduled' && <div className="booking-exception">U zakázky se mění termín. Aktuální průběh níže vychází z posledního potvrzeného kroku.</div>}
                        <div className="booking-progress-visual">
                          <div className="booking-progress" role="progressbar" aria-label="Průběh zakázky" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progressPercent)}>
                            <div className="booking-progress-fill" style={{width: progressPercent + '%'}} />
                          </div>
                          <div className="booking-progress-steps">
                            {progressSteps.map((step, index) => (
                              <div className={`booking-progress-step ${index < currentStep ? 'is-done' : ''} ${index === currentStep ? 'is-current' : ''}`} key={step}>
                                <span className="booking-progress-node">{index + 1}</span>
                                <span className="booking-progress-label">{progressLabels[index]}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                    {update?.message && <p className="booking-update">{update.message}</p>}
                  </article>
                })}
                {!bookings.length && <p className="account-empty">Zatím nemáte žádné zakázky. O termín můžete požádat výše.</p>}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  )
}
