import '../portal.css'
import { Brand } from './Navbar'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, UserRound } from 'lucide-react'
import { getSupabase, supabaseConfigured } from '../lib/supabase'
import { accountCallback, clearAuthLink, readAuthLink } from '../lib/authLinks'
import { statusLabels } from '../lib/bookingStatus'
import StaffDashboard from './StaffDashboard'
import ReservationCalendar from './ReservationCalendar'
import { animateChange } from '../lib/navigation'

const accountRedirect = accountCallback(import.meta.env.VITE_SITE_URL)
const authForms = {
  login: { label: 'Vítejte zpět', title: 'Přihlášení', action: 'Přihlásit se' },
  register: { label: 'Nový účet', title: 'Registrace', action: 'Vytvořit účet' },
  reset: { label: 'Obnova přístupu', title: 'Obnovit heslo', action: 'Odeslat odkaz' },
  update: { label: 'Obnova přístupu', title: 'Nové heslo', action: 'Uložit heslo' },
}
const roleLabels = { customer: 'Zákazník', employee: 'Zaměstnanec', admin: 'Admin' }
// A vehicle awaiting collection matters more than a later appointment.
const bookingPriority = ['ready_for_pickup', 'quality_check', 'in_progress', 'rescheduled', 'confirmed', 'pending']

function priorityBooking(bookings) {
  return bookings.reduce((best, item) => {
    const rank = bookingPriority.indexOf(item.status)
    if (rank < 0) return best
    if (!best) return item
    const bestRank = bookingPriority.indexOf(best.status)
    const start = value => value ? new Date(value).getTime() : Infinity
    return (rank < bestRank || (rank === bestRank && start(item.start_at) < start(best.start_at))) ? item : best
  }, null)
}

const expiredLink = 'Odkaz už není platný. Nechte si poslat nový odkaz pro obnovu hesla.'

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
  if (context === 'profile') return 'Nepodařilo se načíst profil účtu. Obnovte stránku nebo se znovu přihlaste.'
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

// The workshop calendar uses only the staff-authorized, contact-free projection, never queue rows.
async function loadReservationMonth(from, until, signal) {
  const { data, error } = await fetchAllRows(() => {
    const query = getSupabase().rpc('staff_reservation_calendar', { p_from: from, p_until: until })
      .order('start_at').order('estimated_end_at').order('status').order('service_name')
    return signal ? query.abortSignal(signal) : query
  })
  if (error) throw error
  return data
}

function PasswordField({ label, name = 'password', autoComplete = 'new-password', children }) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const action = `${visible ? 'Skrýt' : 'Zobrazit'} ${label.toLowerCase()}`
  const Icon = visible ? EyeOff : Eye

  return (
    <div className="password-field">
      <div className="password-label"><label htmlFor={id}>{label}</label>{children}</div>
      <div className="password-control">
        <input id={id} type={visible ? 'text' : 'password'} name={name}
          autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          placeholder={autoComplete === 'current-password' ? 'Vaše heslo' : 'Minimálně 8 znaků'}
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
  const bookingIntent = new URLSearchParams(location.search).get('rezervace') === '1'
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
  const authHeading = useRef(null)
  function switchMode(next) {
    animateChange('form', () => {
      setMode(next)
      setError('')
      setMessage('')
      requestAnimationFrame(() => authHeading.current?.focus({ preventScroll: true }))
    })
  }
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [profile, setProfile] = useState(null)
  const [vehicles, setVehicles] = useState([])
  const [services, setServices] = useState([])
  const [bookings, setBookings] = useState([])
  const [calendarRevision, setCalendarRevision] = useState(0)
  const [updates, setUpdates] = useState([])
  const [customers, setCustomers] = useState({})
  const [team, setTeam] = useState([])
  const [vehicleForm, setVehicleForm] = useState({ make: '', model: '', year: '', registration: '' })
  const [bookingForm, setBookingForm] = useState({ vehicle: '', service: '', date: '', time: '', note: '' })
  const [yearOptions] = useState(() => Array.from({ length: new Date().getFullYear() - 1885 }, (_, index) => String(new Date().getFullYear() + 1 - index)))
  const [showVehicleForm, setShowVehicleForm] = useState(false)
  const [feedbackTarget, setFeedbackTarget] = useState('')
  const [focusBooking, setFocusBooking] = useState(false)

  function bookVehicle(vehicle, service) {
    setBookingForm(current => ({ ...current, vehicle, service: service || current.service }))
    setFocusBooking(true)
  }

  useEffect(() => {
    if (!focusBooking || !ready || !vehicles.length) return
    const section = document.getElementById('rezervace')
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
    setFocusBooking(false)
  }, [focusBooking, ready, vehicles.length])

  useEffect(() => {
    if (!message || !session) return undefined
    const timeout = window.setTimeout(() => setMessage(''), 4500)
    return () => window.clearTimeout(timeout)
  }, [message, session])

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
    if (profile.role !== 'customer') return
    bookingOpened.current = true
    const target = location.hash.slice(1) || (bookingIntent ? 'rezervace' : '')
    if (!['rezervace', 'garaz', 'zakazky'].includes(target)) return
    const section = document.getElementById(target === 'rezervace' && !vehicles.length ? 'garaz' : target)
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }, [ready, profile, vehicles.length, bookingIntent])

  useEffect(() => {
    if (!session?.user || profile?.id !== session.user.id || !['admin', 'employee'].includes(profile.role)) return undefined
    const channel = supabase.channel(`staff-bookings-${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        loadDashboard()
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [session?.user?.id, profile?.id, profile?.role])

  useEffect(() => {
    if (!session?.user) {
      bookingOpened.current = false
      setReadyFor(null)
      setShowVehicleForm(false)
      setFeedbackTarget('')
      setFocusBooking(false)
      setBookingForm({ vehicle: '', service: '', date: '', time: '', note: '' })
      setVehicleForm({ make: '', model: '', year: '', registration: '' })
      setProfile(null)
      setVehicles([])
      setBookings([])
      return
    }
    loadDashboard()
    return () => { dashboardRequest.current++ }
  }, [session?.user?.id])

  function hideStaffWorkspace() {
    // Never paint a customer view with rows retained from the former staff role.
    setReadyFor(null)
    setBookings([]); setVehicles([]); setUpdates([]); setCustomers({}); setTeam([])
    setError(''); setMessage('')
  }

  async function loadDashboard() {
    const request = ++dashboardRequest.current
    setLoading(true)
    setError('')
    const userId = session.user.id
    const { data: profileData, error: profileError } = await supabase
      .from('profiles').select('id, full_name, phone, role').eq('id', userId).single()
    if (request !== dashboardRequest.current) return
    if (['admin', 'employee'].includes(profile?.role) && profile.role !== profileData?.role) hideStaffWorkspace()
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
    setBookingForm(current => ({
      ...current,
      vehicle: vehicleData?.some(v => v.id === current.vehicle) ? current.vehicle : vehicleData?.[0]?.id || '',
      service: serviceData?.some(s => s.id === current.service) ? current.service : serviceData?.[0]?.id || '',
    }))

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
      setCalendarRevision(value => value + 1)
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
    setFeedbackTarget('garaz')
    const { data: vehicle, error: insertError } = await supabase.from('vehicles').insert({
      owner_id: session.user.id,
      make: vehicleForm.make.trim(),
      model: vehicleForm.model.trim(),
      year: vehicleForm.year ? Number(vehicleForm.year) : null,
      registration: vehicleForm.registration.trim() || null,
    }).select('id').single()
    if (insertError) setError(getFriendlyError(insertError, 'vehicle'))
    else {
      setVehicleForm({ make: '', model: '', year: '', registration: '' })
      setShowVehicleForm(false)
      await loadDashboard()
      setFeedbackTarget('rezervace')
      setMessage('Vozidlo bylo přidáno.')
      bookVehicle(vehicle.id)
    }
    setBusy(false)
  }

  async function requestBooking(event) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    setFeedbackTarget('rezervace')
    const { date: selectedDate, time: selectedTime } = bookingForm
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
      setMessage('Žádost jsme přijali. Termín vám ještě potvrdíme.')
      setBookingForm(current => ({ ...current, date: '', time: '', note: '' }))
      await loadDashboard()
    }
    setBusy(false)
  }

  async function changeJobStatus(booking, status) {
    setBusy(true); setError(''); setMessage('')
    const { error: updateError } = await supabase.rpc('staff_update_booking_status', {
      p_booking_id: booking.id, p_status: status, p_message: statusLabels[status],
    })
    if (updateError) setError(getFriendlyError(updateError, 'booking'))
    else {
      await loadDashboard()
      setMessage(statusLabels[status] + '.')
    }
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
    else { setMessage(employeeId ? 'Zakázka byla přiřazena zaměstnanci.' : 'Zakázka byla uvolněna do nabídky.'); await loadDashboard() }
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

  async function setUserRole(userId, role, confirmedJobs = null) {
    setBusy(true); setError(''); setMessage('')
    try {
      const { error } = confirmedJobs && role === 'customer'
        ? await supabase.rpc('admin_demote_employee', { p_user_id: userId, p_expected_booking_ids: confirmedJobs })
        : await supabase.rpc('admin_set_user_role', { p_user_id: userId, p_role: role })
      if (error) {
        const reason = String(error.message || '').toLowerCase()
        if (reason.includes('reassign or complete') || reason.includes('assignments changed') || reason.includes('not an active employee')) {
          await loadDashboard()
          return { kind: 'blocked', text: 'Přiřazení zakázek se změnilo. Zkontrolujte přehled a zvolte roli znovu.' }
        }
        if (reason.includes('only administrators') || reason.includes('their own role') || reason.includes('administrator roles cannot')) {
          return { kind: 'error', text: 'Tuto roli nelze změnit. Spravovat zákazníky a zaměstnance může pouze administrátor.' }
        }
        if (reason.includes('user profile not found')) return { kind: 'error', text: 'Účet už není dostupný. Obnovte přehled.' }
        if (error.code === '42501' || /fetch|network/.test(reason)) return { kind: 'error', text: getFriendlyError(error) }
        return { kind: 'error', text: 'Změnu role se nepodařilo uložit. Obnovte přehled a zkuste to znovu.' }
      }
      // The server accepted the change. Update the row without resetting the admin’s filters.
      setTeam(current => current.map(person => person.id === userId ? { ...person, role } : person))
      await loadDashboard()
      return { kind: 'success', text: `Nová role: ${roleLabels[role]}.` }
    } catch {
      return { kind: 'error', text: 'Změnu se nepodařilo ověřit. Zkontrolujte připojení a obnovte přehled.' }
    } finally { setBusy(false) }
  }

  async function signOut() {
    await supabase.auth.signOut({ scope: 'local' })
    window.dispatchEvent(new Event('ag:home'))
  }

  // The account label comes from this session’s loaded profile, never a guess during sign-in.
  const currentProfile = profile && profile.id === session?.user?.id ? profile : null
  const roleLabel = Object.hasOwn(roleLabels, currentProfile?.role) ? roleLabels[currentProfile.role] : null
  const staff = ['admin', 'employee'].includes(currentProfile?.role)
  useEffect(() => {
    if (!ready || !staff) return undefined
    // Losing an assignment can also remove the row from Realtime. Use the existing
    // calendar refresh to recheck this user's role without disturbing active forms.
    const { id, role } = currentProfile
    let disposed = false
    let checking = false
    let lastCheck = 0
    let lastCalendarCheck = Date.now()
    async function refreshVisibleCalendar() {
      const now = Date.now()
      if (checking || document.visibilityState !== 'visible' || now - lastCheck < 1_000) return
      lastCheck = now
      checking = true
      try {
        const { data, error } = await supabase.from('profiles').select('role').eq('id', id).single()
        if (disposed) return
        if ((!error && data?.role !== role) || error?.code === 'PGRST116') {
          hideStaffWorkspace()
          await loadDashboard()
        } else if (now - lastCalendarCheck >= 10_000) {
          lastCalendarCheck = now
          setCalendarRevision(value => value + 1)
        }
      } catch {
        // A temporary outage is not a role change. Retry on the next visible refresh.
      } finally { checking = false }
    }
    const timer = window.setInterval(refreshVisibleCalendar, 60_000)
    document.addEventListener('visibilitychange', refreshVisibleCalendar)
    window.addEventListener('focus', refreshVisibleCalendar)
    return () => {
      disposed = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshVisibleCalendar)
      window.removeEventListener('focus', refreshVisibleCalendar)
    }
  }, [ready, staff, currentProfile?.id, currentProfile?.role, supabase])
  const featuredBooking = useMemo(() => currentProfile?.role === 'customer' ? priorityBooking(bookings) : null, [currentProfile?.role, bookings])
  const featuredVehicle = featuredBooking && vehicles.find(vehicle => vehicle.id === featuredBooking.vehicle_id)
  const featuredService = featuredBooking && services.find(service => service.id === featuredBooking.service_id)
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
        {!supabaseConfigured ? (
          <section className="account-card account-card-heading">
            <span className="eyebrow">Zákaznický účet</span>
            <h1>Přihlášení není dostupné<span>.</span></h1>
            <p>Chybí připojení k databázi. Přihlášení bude dostupné po nastavení projektu.</p>
            <a className="button-primary" href={bookingIntent ? '/rezervace?zpusob=web' : '/'}>{bookingIntent ? 'Rezervovat bez účtu' : 'Zpět na úvod'}</a>
          </section>
        ) : loading ? (
          <div className="account-card account-pending" role="status" aria-label="Načítání účtu">
            <div className="route-progress" />
          </div>
        ) : <section className="account-card">
          <div className="account-card-heading" key={mode}>
            <span className="eyebrow">{bookingIntent && ['login', 'register'].includes(mode) ? 'Rezervace termínu' : authForms[mode].label}</span>
            <h1 ref={authHeading} tabIndex={-1}>{authForms[mode].title}<span>.</span></h1>
            {bookingIntent && mode === 'login' && <p>Pro rezervaci účet nepotřebujete. Po přihlášení můžete využít uložená vozidla.</p>}
            {bookingIntent && mode === 'login' && <a className="button-primary" href="/rezervace?zpusob=web">Rezervovat bez účtu</a>}
            {mode === 'update' && <p>Nastavte si nové heslo pro {authSession.user.email}.</p>}
            {mode === 'reset' && <p>Pošleme vám odkaz pro nastavení nového hesla.</p>}
          </div>
          <form className="account-form" onSubmit={handleAuth} key={mode === 'update' ? 'update' : 'auth'}>
            {mode === 'register' && <label>Jméno a příjmení<input name="full_name" autoComplete="name" placeholder="Vaše jméno" required /></label>}
            {mode !== 'update' && <label>E-mail<input type="email" name="email" autoComplete="email" placeholder="vas@email.cz" required /></label>}
            {mode !== 'reset' && <PasswordField key={mode} label={mode === 'update' ? 'Nové heslo' : 'Heslo'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}>
              {mode === 'login' && <button className="account-text-button" type="button" disabled={busy} onClick={() => switchMode('reset')}>Zapomenuté heslo?</button>}
            </PasswordField>}
            {mode === 'update' && <PasswordField name="confirmPassword" label="Potvrzení hesla" />}
            {error && <p role="alert" className="account-alert account-error">{error}</p>}
            {message && <p role="status" className="account-alert account-success">{message}</p>}
            <button className="account-submit" type="submit" disabled={busy}>{busy ? 'Chvíli strpení…' : authForms[mode].action}</button>
            <button type="button" className="account-outline-button account-switch" disabled={busy}
              onClick={mode === 'update' ? signOut : () => switchMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Vytvořit účet' : mode === 'update' ? 'Odhlásit se' : 'Zpět na přihlášení'}
            </button>
          </form>
          <p className="account-legal">Pokračováním souhlasíte se zpracováním údajů nezbytných pro vedení zákaznického účtu.</p>
        </section>}
      </div>
    </main>
  )

  const feedback = (error || message) && (
    <div className={error ? 'account-alert account-error' : 'account-alert account-success'}>
      <span role={error ? 'alert' : 'status'}>{error || message}</span>
      <button type="button" onClick={() => { setError(''); setMessage('') }}>Zavřít</button>
    </div>
  )
  const addingVehicle = showVehicleForm || !vehicles.length
  const selectedService = services.find(service => service.id === bookingForm.service)
  const today = new Date().toLocaleDateString('en-CA')
  return (
    <main className="account-dashboard">
      {loading && ready && <div className="route-progress" aria-label="Aktualizace přehledu" role="status" />}
      <header className="account-topbar">
        <Brand href="/" />
        <div className="account-top-actions">
          <div className="account-identity">
            <UserRound size={16} aria-hidden="true" />
            <span className="account-identity-name">{currentProfile?.full_name || session.user.email}</span>
          </div>
          {ready && <div className="account-role-badge">
            <small className="account-role-label">Typ účtu</small>
            <strong>{roleLabel || 'Neověřeno'}</strong>
          </div>}
          <button onClick={signOut}>Odhlásit</button>
        </div>
      </header>
      <div className="account-content">
        {(staff || !feedbackTarget || (feedbackTarget === 'rezervace' && !vehicles.length)) && feedback && <div className="account-notice">{feedback}</div>}
        {!ready ? <div className="account-loading" role="status">Načítání přehledu…</div> : !roleLabel ? (
          <section className="account-section account-profile-unavailable">
            <h1>Přehled není dostupný</h1>
            <p>Nepodařilo se ověřit typ účtu.</p>
            <button type="button" className="account-outline-button" onClick={loadDashboard} disabled={loading}>Načíst účet znovu</button>
          </section>
        ) : staff ? (
          <StaffDashboard profile={currentProfile} bookings={bookings} vehicles={vehicles} services={services}
            customers={customers} team={team} updates={updates} busy={busy} onStatusChange={changeJobStatus}
            onClaim={claimJob} onAssign={assignJob} onReschedule={rescheduleJob} onRoleChange={setUserRole} loading={loading} onRefresh={loadDashboard}>
            <ReservationCalendar key={currentProfile.id} role={currentProfile.role} loadMonth={loadReservationMonth} refreshKey={calendarRevision} />
          </StaffDashboard>
        ) : (
          <>
            <div className="account-welcome">
              <div>
                <span className="eyebrow">AG Detailing · Stříbro</span>
                <h1>Můj účet<span>.</span></h1>
                <p className="account-welcome-note">{!vehicles.length ? 'Uložte svůj vůz a vyberte si termín péče.' :
                  featuredBooking ? 'Sledujte stav zakázky nebo naplánujte další péči.' : 'Vyberte vůz z garáže a domluvte si další péči.'}</p>
              </div>
              <div className="account-actions">
                <a className="button-primary" href={vehicles.length ? '#rezervace' : '#garaz'}>
                  {vehicles.length ? 'Rezervovat termín' : 'Přidat první vozidlo'}
                </a>
                {bookings.length > 0 && <a className="account-outline-button" href="#zakazky">Moje zakázky</a>}
              </div>
            </div>
            {featuredBooking && <section className="account-highlight" aria-labelledby="featured-booking-title">
              <div className="account-highlight__body">
                <span className="eyebrow">Aktuální zakázka</span>
                <h2 id="featured-booking-title">{featuredVehicle ? `${featuredVehicle.make} ${featuredVehicle.model}` : (featuredService?.name || 'Péče o vůz')}</h2>
                <p>{[featuredVehicle && featuredService?.name, featuredBooking.start_at && localDate(featuredBooking.start_at)].filter(Boolean).join(' · ')}</p>
              </div>
              <span className={`staff-status status-${featuredBooking.status}`}>{statusLabels[featuredBooking.status]}</span>
              <a className="account-text-button" href={`#zakazka-${featuredBooking.id}`}>Detail zakázky</a>
            </section>}
            <div className="customer-workspace">
              <section className="account-section" id="garaz" tabIndex={-1}>
                <div className="account-section-title">
                  <h2>Moje garáž</h2>
                  {vehicles.length > 0 && <button className="account-outline-button" aria-expanded={addingVehicle}
                    disabled={busy} onClick={() => {
                      if (feedbackTarget === 'garaz') setError('')
                      setShowVehicleForm(!showVehicleForm)
                    }}>
                    {addingVehicle ? 'Zavřít formulář' : 'Přidat vozidlo'}
                  </button>}
                </div>
                {!vehicles.length && <p className="account-hint">Pro rezervaci termínu nejprve uložte svůj vůz.</p>}
                {addingVehicle && <form className="account-inline-form" onSubmit={addVehicle}>
                  <label>Značka<input placeholder="Škoda" value={vehicleForm.make} onChange={e => setVehicleForm({...vehicleForm,make:e.target.value})} required pattern=".*\S.*" /></label>
                  <label>Model<input placeholder="Octavia" value={vehicleForm.model} onChange={e => setVehicleForm({...vehicleForm,model:e.target.value})} required pattern=".*\S.*" /></label>
                  <label>Rok výroby<select value={vehicleForm.year} onChange={e => setVehicleForm({...vehicleForm,year:e.target.value})}><option value="">Neuvedeno</option>{yearOptions.map(year => <option key={year} value={year}>{year}</option>)}</select></label>
                  <label>SPZ (volitelné)<input placeholder="1P2 3456" value={vehicleForm.registration} onChange={e => setVehicleForm({...vehicleForm,registration:e.target.value})} /></label>
                  {feedbackTarget === 'garaz' && feedback}
                  <button className="account-submit" disabled={busy}>{busy && feedbackTarget === 'garaz' ? 'Ukládám…' : 'Uložit vozidlo'}</button>
                </form>}
                <div className="account-vehicle-grid">
                  {vehicles.map(vehicle => <article className="account-vehicle" key={vehicle.id}>
                    <div>
                      <h3>{vehicle.make} {vehicle.model}</h3>
                      <p>{[vehicle.year, vehicle.registration].filter(Boolean).join(' · ')}</p>
                    </div>
                    <button type="button" className="account-text-button" disabled={busy}
                      aria-label={`Rezervovat pro ${vehicle.make} ${vehicle.model} ${vehicle.registration || ''}`}
                      onClick={() => bookVehicle(vehicle.id)}>Rezervovat</button>
                  </article>)}
                </div>
              </section>
              {vehicles.length > 0 && <section className="account-section" id="rezervace" tabIndex={-1}>
                <div className="account-section-title"><h2>Nová rezervace</h2></div>
                <form className="account-booking-form" onSubmit={requestBooking}>
                  <label>Vozidlo
                    <select value={bookingForm.vehicle} onChange={e => setBookingForm({...bookingForm, vehicle: e.target.value})} required>
                      <option value="">Vyberte vozidlo</option>
                      {vehicles.map(v => <option key={v.id} value={v.id}>{v.make} {v.model}{v.registration && ' · ' + v.registration}</option>)}
                    </select>
                  </label>
                  <label className="booking-service">
                    <span>Služba
                      {selectedService && <span className="service-duration">
                        {new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 }).format(selectedService.estimated_minutes / 60)} h práce
                      </span>}
                    </span>
                    <select value={bookingForm.service} onChange={e => setBookingForm({...bookingForm, service: e.target.value})} required>
                      <option value="">Vyberte službu</option>
                      {services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}
                    </select>
                  </label>
                  <label>Datum přistavení
                    <input type="date" min={today} value={bookingForm.date} required
                      onChange={e => setBookingForm({...bookingForm, date: e.target.value, time: bookingForm.time || '09:00'})} />
                  </label>
                  <label>Čas přistavení
                    <input type="time" value={bookingForm.time} required
                      min={bookingForm.date === today ? new Date().toTimeString().slice(0,5) : undefined}
                      onChange={e => setBookingForm({...bookingForm, time: e.target.value})} />
                  </label>
                  <label>Poznámka<textarea rows="2" placeholder="Doplňující informace k vozu nebo službě" value={bookingForm.note} onChange={e => setBookingForm({...bookingForm,note:e.target.value})} /></label>
                  {feedbackTarget === 'rezervace' && feedback}
                  <button className="account-submit" disabled={busy || !services.length}>
                    {busy && feedbackTarget === 'rezervace' ? 'Odesílám…' : 'Odeslat žádost'}
                  </button>
                  {!services.length && <p className="account-hint">Služby zatím nejsou v systému nastavené.</p>}
                </form>
              </section>}
            </div>
            <section className="account-section" id="zakazky" tabIndex={-1}>
              <div className="account-section-title">
                <h2>Moje zakázky <b>{bookings.length}</b></h2>
                <button className="account-outline-button" disabled={busy || loading}
                  onClick={() => { setFeedbackTarget(''); loadDashboard() }}>Obnovit přehled</button>
              </div>
              <div className="customer-booking-list">
                {bookings.map(booking => {
                  const update = newestUpdate[booking.id]
                  const vehicle = vehicles.find(v => v.id === booking.vehicle_id)
                  const service = services.find(s => s.id === booking.service_id)
                  const currentStatus = booking.status === 'rescheduled'
                    ? (latestProgressStatus[booking.id] || 'confirmed')
                    : booking.status
                  const currentStep = progressSteps.indexOf(currentStatus)
                  const completed = currentStatus === 'completed'
                  const progressPercent = completed ? 100 : Math.max(0, currentStep) / (progressSteps.length - 1) * 100
                  return <article className="customer-booking" id={`zakazka-${booking.id}`} tabIndex={-1} key={booking.id}>
                    <div className="customer-booking-head">
                      <div>
                        <span className={`staff-status status-${booking.status}`}>{statusLabels[booking.status] || booking.status}</span>
                        <h3>{vehicle ? `${vehicle.make} ${vehicle.model}` : 'Vozidlo'}</h3>
                        {service && <p>{service.name}</p>}
                        <p>Přistavení {localDate(booking.start_at)} · Odhad dokončení {localDate(booking.estimated_end_at)}</p>
                      </div>
                      {(completed || booking.status === 'cancelled') && vehicle && service &&
                        <button className="account-outline-button" disabled={busy}
                          onClick={() => bookVehicle(vehicle.id, service.id)}>Rezervovat znovu</button>}
                    </div>
                    {booking.status !== 'cancelled' && (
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
                    {update?.message && update.message !== statusLabels[booking.status] && <p className="booking-update">{update.message}</p>}
                  </article>
                })}
                {!bookings.length && <p className="account-empty">Zatím nemáte žádné zakázky.</p>}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  )
}
