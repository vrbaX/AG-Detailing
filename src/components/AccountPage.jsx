import '../portal.css'
import { Brand } from './Navbar'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, UserRound } from 'lucide-react'
import { getSupabase, supabaseConfigured, verifiedUser, openEmailLink, changeRecoveredPassword, endRecovery, recoveryRemaining } from '../lib/supabase'
import { minPasswordLength, validNewPassword } from '../lib/session'
import DemoNotice from './DemoNotice'
import { Appear, Presence, RollingNumber } from './Motion'
import { useGlide } from '../lib/motion'
import { accountCallback } from '../lib/authLinks'
import { reservationLink } from '../lib/accountBooking'
import { statusLabels } from '../lib/bookingStatus'
import { CustomerJob, JobDetails } from './CustomerJob'
import { ContactDetails } from './BookingRequest'
import { needsConsent, requestsByBooking } from '../lib/bookingRequests'
import StaffDashboard from './StaffDashboard'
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

function finishRecovery(result) {
  sessionStorage.setItem('ag.recoveryResult', result)
  location.replace('/ucet')
}

function priorityBooking(bookings, requests) {
  // A changed date waiting for an answer comes first.
  const order = ['question', ...bookingPriority]
  const rankOf = item => order.indexOf(needsConsent(requests?.get(item.id)) ? 'question' : item.status)
  return bookings.reduce((best, item) => {
    const rank = rankOf(item)
    if (rank < 0) return best
    if (!best) return item
    const bestRank = rankOf(best)
    const start = value => value ? new Date(value).getTime() : Infinity
    return (rank < bestRank || (rank === bestRank && start(item.start_at) < start(best.start_at))) ? item : best
  }, null)
}

const signupNotice = 'Pokud lze účet založit, pošleme vám potvrzovací e-mail. Pokud už účet máte, přihlaste se nebo obnovte heslo.'
const sessionEnded = 'Platnost přihlášení skončila. Přihlaste se prosím znovu.'
const expiredLink = 'Odkaz už není platný. Nechte si poslat nový odkaz pro obnovu hesla.'

const isPast = booking => ['completed', 'cancelled'].includes(booking.status)

function getFriendlyError(error, context = 'general') {
  const message = String(error?.message || '').toLowerCase()
  if (error?.code === 'same_password') return 'Nové heslo se musí lišit od původního.'
  if (message.includes('invalid login credentials')) return 'Nesprávný e-mail nebo heslo. Zkontrolujte přihlašovací údaje a zkuste to znovu.'
  if (error?.code === 'invalid_credentials' || message.includes('email not confirmed')) return 'Nesprávný e-mail nebo heslo. Zkontrolujte přihlašovací údaje a zkuste to znovu.'
  if (message.includes('password') && (message.includes('weak') || message.includes('short') || message.includes('least'))) return 'Heslo nesplňuje bezpečnostní požadavky. Zvolte silnější heslo.'
  if (message.includes('invalid email') || message.includes('unable to validate email')) return 'Zadejte platnou e-mailovou adresu.'
  if (error?.status === 429 || message.includes('too many requests')) return 'Bylo provedeno příliš mnoho pokusů. Chvíli počkejte a zkuste to znovu.'
  if (message.includes('this time is no longer available') || message.includes('selected time is not available')) return 'Tento termín už není volný. Vyberte prosím jiný.'
  if (message.includes('choose a future start time')) return 'Vyberte datum a čas v budoucnosti.'
  if (message.includes('cannot reschedule a job after work has started')) return 'Termín již nelze změnit, protože práce na zakázce začala.'
  if (message.includes('answer the cancellation request first')) return 'Zákazník žádá o zrušení. Nejprve jeho žádost vyřiďte.'
  if (message.includes('booking date changed')) return 'Termín se mezitím změnil. Zkontrolujte nový a potvrďte ho znovu.'
  if (message.includes('request already answered')) return 'Žádost je už vyřízená. Zkontrolujte aktuální stav.'
  if (message.includes('request is already open')) return 'Jedna vaše žádost už čeká na odpověď dílny.'
  if (message.includes('can no longer be changed')) return 'Práce už začala, rezervaci nelze upravit. Zavolejte prosím do dílny.'
  if (message.includes('job is no longer available')) return 'Zakázka se mezitím změnila. Zkontrolujte přehled.'
  if (message.includes('future start time')) return 'Vyberte jiné budoucí datum a čas.'
  if (message.includes('service is unavailable')) return 'Vybraná služba už není dostupná. Obnovte stránku a vyberte jinou.'
  if (message.includes('vehicle not found')) return 'Vybrané vozidlo se nepodařilo najít. Obnovte stránku a zkuste to znovu.'
  if (error?.code === '23505') return 'Tento záznam už existuje.'
  if (error?.code === '23503') return 'Záznam nelze uložit, protože související údaje už nejsou dostupné.'
  if (error?.code === '42501' || message.includes('row-level security')) return 'K této akci nemáte oprávnění. Odhlaste se a znovu přihlaste; pokud problém přetrvá, kontaktujte správce.'
  if (message.includes('fetch') || message.includes('network')) return 'Nepodařilo se spojit se serverem. Zkontrolujte připojení a zkuste to znovu.'
  if (context === 'vehicle') return 'Vozidlo se nepodařilo uložit. Zkontrolujte údaje a zkuste to znovu.'
  if (context === 'booking') return 'Žádost o termín se nepodařilo odeslat. Zkontrolujte údaje a zkuste to znovu.'
  if (context === 'request') return 'Změnu se nepodařilo uložit. Obnovte přehled a zkuste to znovu.'
  if (context === 'profile') return 'Nepodařilo se načíst profil účtu. Obnovte stránku nebo se znovu přihlaste.'
  if (context === 'services') return 'Nepodařilo se načíst nabídku služeb. Obnovte stránku.'
  if (context === 'vehicles') return 'Nepodařilo se načíst vaše vozidla. Obnovte stránku.'
  return 'Něco se nepodařilo. Zkuste to prosím znovu.'
}

function localDate(value) {
  if (!value) return 'Termín zatím není stanoven'
  return new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Prague' }).format(new Date(value))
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
          placeholder={autoComplete === 'current-password' ? 'Vaše heslo' : `Minimálně ${minPasswordLength} znaků`}
          minLength={autoComplete === 'current-password' ? 1 : minPasswordLength} required />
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
  const bookingIntent = new URLSearchParams(location.search).get('rezervace') === '1' || location.hash === '#rezervace'
  const emailLink = useRef(null)
  const [recoveryUser, setRecoveryUser] = useState(null)
  const [supabase] = useState(getSupabase)
  const [authSession, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState('login')
  // Keep the dashboard and its data requests out of the password form.
  const session = mode === 'update' ? null : authSession
  const [readyFor, setReadyFor] = useState(null)
  const dashboardRequest = useRef(0)
  const anchorOpened = useRef(false)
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
  const [inquiries, setInquiries] = useState(null)
  // Null until the database offers requests. Their controls stay hidden meanwhile.
  const [requests, setRequests] = useState(null)
  const [vehicleForm, setVehicleForm] = useState({ make: '', model: '', year: '', registration: '' })
  const [yearOptions] = useState(() => Array.from({ length: new Date().getFullYear() - 1885 }, (_, index) => String(new Date().getFullYear() + 1 - index)))
  const [showVehicleForm, setShowVehicleForm] = useState(false)
  const [feedbackTarget, setFeedbackTarget] = useState('')
  const vehicleList = useGlide()
  const jobList = useGlide()
  const [detailId, setDetailId] = useState(null)
  const [detailForm, setDetailForm] = useState(null)
  function openDetails(id, form = null) {
    setDetailForm(form)
    setDetailId(id)
  }
  const [filter, setFilter] = useState(() => history.state?.jobFilter || 'all')

  function filterJobs(value) {
    animateChange('swap', () => setFilter(value))
    history.replaceState({ ...history.state, jobFilter: value }, '')
  }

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
    let revision = 0
    let initialized = false
    async function verifySession() {
      const current = ++revision
      const user = await verifiedUser(supabase)
      if (!active || current !== revision) return
      setSession(user ? { user } : null)
      setLoading(false)
    }
    function failed(reason) {
      if (!active) return
      setSession(null)
      setError(getFriendlyError(reason))
      setLoading(false)
    }
    async function restore() {
      emailLink.current ??= openEmailLink()
      const link = await emailLink.current
      if (!active) return
      if (link?.user) {
        setRecoveryUser(link.user)
        setMode('update')
        setLoading(false)
        return
      }
      initialized = true
      const result = sessionStorage.getItem('ag.recoveryResult')
      sessionStorage.removeItem('ag.recoveryResult')
      if (!link && result === 'vyprsela') {
        setMode('reset')
        setError(expiredLink)
      }
      if (link?.failed) {
        setMode(link.signup ? 'login' : 'reset')
        setError(link.signup ? 'Odkaz pro potvrzení e-mailu už není platný.' : expiredLink)
      } else if (link?.signup) {
        setMessage('E-mailová adresa byla potvrzena. Přihlaste se heslem.')
      }
      if (!link && result === 'hotovo') setMessage('Nové heslo bylo uloženo. Přihlaste se znovu.')
      if (!link && result === 'zkontrolovat') setError('Heslo bylo uloženo, ale odhlášení ostatních zařízení se nepodařilo ověřit.')
      await verifySession()
    }
    restore().catch(reason => { initialized = true; failed(reason) })
    const { data: listener } = supabase.auth.onAuthStateChange(event => {
      if (!active || !initialized || event === 'INITIAL_SESSION') return
      if (event === 'SIGNED_OUT') {
        revision++
        dashboardRequest.current++
        setSession(null)
        setMode('login')
        setMessage('')
        setLoading(false)
      } else if (['SIGNED_IN','USER_UPDATED','TOKEN_REFRESHED'].includes(event)) {
        queueMicrotask(() => verifySession().catch(failed))
      }
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [supabase])

  useEffect(() => {
    if (!recoveryUser) return
    const timeout = setTimeout(() => {
      endRecovery().catch(() => {})
      finishRecovery('vyprsela')
    }, Math.max(0, recoveryRemaining()))
    return () => clearTimeout(timeout)
  }, [recoveryUser])

  useEffect(() => {
    if (!ready || !profile || anchorOpened.current) return
    if (profile.role !== 'customer') return
    anchorOpened.current = true
    const target = location.hash.slice(1) || (bookingIntent ? 'rezervace' : '')
    if (!['rezervace', 'garaz', 'zakazky'].includes(target) && !target.startsWith('zakazka-')) return
    const section = document.getElementById(target)
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }, [ready, profile, bookingIntent])

  useEffect(() => {
    if (!session?.user || profile?.id !== session.user.id) return undefined
    const own = ['admin', 'employee'].includes(profile.role) ? {} : { filter: `customer_id=eq.${session.user.id}` }
    const channel = supabase.channel(`bookings-${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', ...own }, () => {
        loadDashboard()
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [session?.user?.id, profile?.id, profile?.role])

  useEffect(() => {
    if (!session?.user) {
      anchorOpened.current = false
      setDetailId(null)
      setReadyFor(null)
      setShowVehicleForm(false)
      setFeedbackTarget('')
      setVehicleForm({ make: '', model: '', year: '', registration: '' })
      setProfile(null)
      setVehicles([])
      setBookings([])
      setCustomers({}); setTeam([]); setServices([]); setUpdates([]); setRequests(null)
      return
    }
    loadDashboard()
    return () => { dashboardRequest.current++ }
  }, [session?.user?.id])

  function hideStaffWorkspace() {
    // Never paint a customer view with rows retained from the former staff role.
    setReadyFor(null)
    setBookings([]); setVehicles([]); setUpdates([]); setRequests(null); setCustomers({}); setTeam([])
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
    if (profileError || !profileData) {
      hideStaffWorkspace()
      setProfile(null)
      setLoading(false)
      if (profileError?.code === 'PGRST116' || profileError?.status === 401) {
        await supabase.auth.signOut({ scope: 'local' })
        setError(sessionEnded)
      } else {
        setReadyFor(userId)
        setError(getFriendlyError(profileError, 'profile'))
      }
      return
    }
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
    const staff = ['admin', 'employee'].includes(profileData?.role)
    const { data: bookingData, error: bookingError } = await fetchAllRows(() => {
      let query = supabase.from('bookings').select(staff
        ? 'id,customer_id,vehicle_id,service_id,start_at,estimated_end_at,status,assigned_employee_id,customer_note,guest_name,guest_phone,guest_email,guest_vehicle'
        : 'id,vehicle_id,service_id,start_at,estimated_end_at,status,customer_note').order('start_at', { ascending: staff }).order('id', { ascending: true })
      if (!staff) query = query.eq('customer_id', userId)
      return query
    })
    if (request !== dashboardRequest.current) return
    if (bookingError) setError('Zakázky se nepodařilo načíst. Obnovte přehled.')
    setBookings(bookingData || [])

    const ids = (bookingData || []).map(item => item.id)
    const { data: requestData } = await fetchAllRows(() => supabase.from('booking_requests')
      .select('id,booking_id,kind,state,previous_start_at,proposed_start_at,message,reply,created_at')
      .order('created_at', { ascending: false }).order('id', { ascending: true }))
    if (request !== dashboardRequest.current) return
    setRequests(requestData && requestsByBooking(requestData))
    // Only customers read the job history.
    if (ids.length && !staff) {
      const { data: updateData } = await supabase.from('job_updates').select('id,booking_id,status,message,visible_to_customer,created_at').in('booking_id', ids).order('created_at', { ascending: false })
      if (request !== dashboardRequest.current) return
      setUpdates(updateData || [])
    } else setUpdates([])

    if (profileData?.role === 'admin') {
      const { data: inquiryData } = await fetchAllRows(() => supabase.from('company_inquiries')
        .select('id,company,contact_name,phone,email,need,fleet_size,fleet_type,message,created_at,resolved_at')
        .order('created_at', { ascending: false }).order('id', { ascending: true }))
      if (request !== dashboardRequest.current) return
      setInquiries(inquiryData || null)
    } else setInquiries(null)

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
    const element = event.currentTarget
    const form = new FormData(element)
    const email = String(form.get('email') || '').trim()
    const password = String(form.get('password') || '')
    try {
      if (['register','update'].includes(mode) && !validNewPassword(password)) {
        setError('Použijte alespoň 15 znaků a nejvýše 72 bajtů. Některé znaky zabírají více bajtů.')
        return
      }
      if (mode === 'update') {
        if (password !== form.get('confirmPassword')) {
          setError('Hesla se neshodují. Zadejte je prosím znovu.')
          return
        }
        if (!await changeRecoveredPassword(recoveryUser.id, password)) {
          setError(expiredLink)
          return
        }
        element.reset()
        let revoked = true
        try { await endRecovery('global') } catch { revoked = false }
        await supabase.auth.signOut({ scope: 'local' })
        finishRecovery(revoked ? 'hotovo' : 'zkontrolovat')
      } else if (mode === 'register') {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: {
            data: { full_name: String(form.get('full_name') || '').trim() },
            emailRedirectTo: accountRedirect,
          },
        })
        if (error && !['user_already_exists','email_exists'].includes(error.code) &&
            !/already (been )?registered/i.test(error.message)) throw error
        element.reset()
        setMessage(signupNotice)
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: accountRedirect })
        if (error && error.code !== 'user_not_found') throw error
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
      await loadDashboard()
      setMessage('Vozidlo bylo přidáno.')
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

  // Resolves to an error text for the open form, or to '' once saved.
  async function saveChange(name, params, done) {
    setBusy(true); setError(''); setMessage(''); setFeedbackTarget('')
    const { error: changeError } = await supabase.rpc(name, params)
    const text = changeError ? getFriendlyError(changeError, 'request') : ''
    // A refusal often means the booking changed meanwhile, so show its current state.
    await loadDashboard()
    if (text) setError(text)
    else setMessage(done)
    setBusy(false)
    return text
  }
  const acceptDate = (booking, request) => saveChange('accept_booking_date',
    { p_booking_id: booking.id, p_start_at: request.proposed_start_at }, 'Nový termín je potvrzený.')
  const withdrawRequest = request => saveChange('withdraw_booking_request', { p_request_id: request.id }, 'Žádost jste vzali zpět.')
  const requestChange = (booking, form, start, text) => saveChange('request_booking_change', {
    p_booking_id: booking.id, p_kind: form === 'date' ? 'change_date' : 'cancel', p_local_start: start, p_message: text || null,
  }, form === 'date' ? 'Návrh termínu jsme předali dílně.' : 'Žádost o zrušení jsme předali dílně.')
  const saveNote = (booking, text) => saveChange('update_booking_note', { p_booking_id: booking.id, p_note: text }, 'Poznámka je uložená.')
  const answerRequest = async (request, accept, reply = '') => !await saveChange('admin_answer_booking_request',
    { p_request_id: request.id, p_accept: accept, p_reply: reply || null },
    !accept ? 'Žádost je zamítnutá.' : request.kind === 'cancel' ? 'Rezervace je zrušená.' : 'Termín navržený zákazníkem je potvrzený.')
  const releaseJob = id => saveChange('release_booking', { p_booking_id: id }, 'Zakázka je zpět v nabídce.')
  const messageCustomer = async (id, text) => !await saveChange('staff_send_message', { p_booking_id: id, p_message: text }, 'Zpráva je v účtu zákazníka.')

  async function saveContact(fullName, phone) {
    setBusy(true); setError(''); setMessage(''); setFeedbackTarget('')
    const { data, error: contactError } = await supabase.from('profiles')
      .update({ full_name: fullName, phone: phone || null }).eq('id', session.user.id).select('id')
    const failed = contactError || !data?.length ? getFriendlyError(contactError, 'request') : ''
    if (!failed) {
      await loadDashboard()
      setMessage('Kontakt je uložený.')
    }
    setBusy(false)
    return failed
  }

  async function claimJob(bookingId) {
    setBusy(true); setError(''); setMessage('')
    const { error: claimError } = await supabase.rpc('claim_booking', { p_booking_id: bookingId })
    if (claimError) setError(getFriendlyError(claimError, 'booking'))
    else { setMessage('Zakázka byla přiřazena k vašemu účtu.'); await loadDashboard() }
    setBusy(false)
  }

  async function resolveInquiry(id, resolved) {
    setBusy(true); setError(''); setMessage('')
    const { data, error: resolveError } = await supabase.from('company_inquiries')
      .update({ resolved_at: resolved ? new Date().toISOString() : null }).eq('id', id).select('id')
    if (resolveError || !data.length) setError(getFriendlyError(resolveError))
    else { setMessage(resolved ? 'Poptávka je vyřízená.' : 'Poptávka je zpět mezi novými.'); await loadDashboard() }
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
    setBusy(true)
    try {
      if (recoveryUser) {
        await endRecovery()
        location.replace('/ucet')
        return
      }
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
      window.dispatchEvent(new Event('ag:home'))
    } catch {
      if (recoveryUser) finishRecovery('vyprsela')
      else setError('Odhlášení na serveru se nepodařilo ověřit. Zavřete tuto kartu a zkontrolujte připojení.')
    } finally { setBusy(false) }
  }

  // The account label comes from this session’s loaded profile, never a guess during sign-in.
  const currentProfile = profile && profile.id === session?.user?.id ? profile : null
  const roleLabel = Object.hasOwn(roleLabels, currentProfile?.role) ? roleLabels[currentProfile.role] : null
  const staff = ['admin', 'employee'].includes(currentProfile?.role)
  useEffect(() => {
    if (!ready || !currentProfile) return undefined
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
        if ((!error && data?.role !== role) || error?.code === 'PGRST116' || error?.code === 'PGRST303') {
          hideStaffWorkspace()
          await loadDashboard()
        } else if (staff && now - lastCalendarCheck >= 10_000) {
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
  const featuredBooking = useMemo(() => currentProfile?.role === 'customer' ? priorityBooking(bookings, requests) : null, [currentProfile?.role, bookings, requests])
  const featuredStatus = needsConsent(requests?.get(featuredBooking?.id)) ? 'rescheduled' : featuredBooking?.status
  const featuredVehicle = featuredBooking && vehicles.find(vehicle => vehicle.id === featuredBooking.vehicle_id)
  const featuredService = featuredBooking && services.find(service => service.id === featuredBooking.service_id)
  const customerUpdates = useMemo(() => {
    const jobs = new Map()
    for (const update of updates) {
      if (!update.visible_to_customer) continue
      if (!jobs.has(update.booking_id)) jobs.set(update.booking_id, [])
      jobs.get(update.booking_id).push(update)
    }
    return jobs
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
          <p>Mějte své vozy, termíny a průběh péče na jednom místě.</p>
        </div>
        {!supabaseConfigured ? (
          <section className="account-card account-card-heading">
            <span className="eyebrow">Zákaznický účet</span>
            <h1>Přihlášení není dostupné<span>.</span></h1>
            <p>Chybí připojení k databázi. Přihlášení bude dostupné po nastavení projektu.</p>
            <a className="button-primary" href="/rezervace">Rezervovat bez účtu</a>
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
            {mode === 'update' && <p>Nastavte si nové heslo pouze pro svůj účet ({recoveryUser.email}).</p>}
            {mode === 'reset' && <p>Pošleme vám odkaz pro nastavení nového hesla.</p>}
          </div>
          <form method="post" className="account-form" onSubmit={handleAuth} aria-busy={busy} key={mode === 'update' ? 'update' : 'auth'}>
            {mode === 'register' && <label>Jméno a příjmení<input name="full_name" maxLength={100} pattern=".*\S.*" autoComplete="off" placeholder="Testovací jméno" required /></label>}
            {mode !== 'update' && <label>E-mail<input type="email" maxLength={254} name="email" autoComplete="email" placeholder="vas@email.cz" required /></label>}
            {mode !== 'reset' && <PasswordField key={mode} label={mode === 'update' ? 'Nové heslo' : 'Heslo'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}>
              {mode === 'login' && <button className="account-text-button" type="button" disabled={busy} onClick={() => switchMode('reset')}>Zapomenuté heslo?</button>}
            </PasswordField>}
            {mode === 'update' && <PasswordField name="confirmPassword" label="Potvrzení hesla" />}
            <DemoNotice account />
            <Appear key={'error-' + mode} when={error}><p role="alert" className="account-alert account-error">{error}</p></Appear>
            <Appear key={'message-' + mode} when={message}><p role="status" className="account-alert account-success">{message}</p></Appear>
            <button className="account-submit" type="submit" disabled={busy}>{busy ? 'Chvíli strpení…' : authForms[mode].action}</button>
            <button type="button" className="account-outline-button account-switch" disabled={busy}
              onClick={mode === 'update' ? signOut : () => switchMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Vytvořit účet' : mode === 'update' ? 'Odhlásit se' : 'Zpět na přihlášení'}
            </button>
          </form>
          {mode === 'login' && <a href="/rezervace" className="account-text-button account-guest-link">Rezervovat bez účtu</a>}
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
  const detail = detailId && bookings.find(job => job.id === detailId)
  const pastCount = bookings.filter(isPast).length
  const visibleJobs = filter === 'all' ? bookings : bookings.filter(job => isPast(job) === (filter === 'past'))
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
          <button disabled={busy} onClick={signOut}>Odhlásit</button>
        </div>
      </header>
      <div className="account-content">
        <Appear className="account-notice" when={(staff || !feedbackTarget || !roleLabel) && feedback}>{feedback}</Appear>
        {!ready ? <div className="account-loading" role="status">Načítání přehledu…</div> : !roleLabel ? (
          <section className="account-section account-profile-unavailable">
            <h1>Přehled není dostupný</h1>
            <p>Nepodařilo se ověřit typ účtu.</p>
            <button type="button" className="account-outline-button" onClick={loadDashboard} disabled={loading}>Načíst účet znovu</button>
          </section>
        ) : staff ? (
          <StaffDashboard profile={currentProfile} bookings={bookings} vehicles={vehicles} services={services}
            customers={customers} team={team} inquiries={inquiries} onInquiryResolve={resolveInquiry} busy={busy} onStatusChange={changeJobStatus}
            onClaim={claimJob} onAssign={assignJob} onReschedule={rescheduleJob} onRoleChange={setUserRole} loading={loading} onRefresh={loadDashboard}
            requests={requests} onAnswer={answerRequest} onRelease={releaseJob} onMessage={messageCustomer}
            loadMonth={loadReservationMonth} calendarRevision={calendarRevision} />
        ) : (
          <>
            <div className="account-welcome customer-welcome">
              <div>
                <span className="eyebrow">AG Detailing · Stříbro</span>
                <h1>Můj účet<span>.</span></h1>
              </div>
              <div className="account-actions">
                <a className="button-primary" id="rezervace" href={reservationLink()}>
                  Rezervovat termín
                </a>
                <a className="account-outline-button" href="#zakazky">Moje zakázky</a>
              </div>
            </div>
            {featuredBooking && <section className="account-highlight" aria-labelledby="featured-booking-title">
              <div className="account-highlight__body">
                <span className="eyebrow">Aktuální zakázka</span>
                <h2 id="featured-booking-title">{featuredVehicle ? `${featuredVehicle.make} ${featuredVehicle.model}` : (featuredService?.name || 'Péče o vůz')}</h2>
                {featuredVehicle && featuredService && <p>{featuredService.name}</p>}
              </div>
              <div className="account-next-time">
                {['in_progress', 'quality_check', 'ready_for_pickup'].includes(featuredBooking.status) ? <>
                  <span>Odhad dokončení</span>
                  <strong>{localDate(featuredBooking.estimated_end_at)}</strong>
                </> : <>
                  <span>Přistavení</span>
                  <strong>{localDate(featuredBooking.start_at)}</strong>
                </>}
              </div>
              <span key={featuredStatus} className={`staff-status status-${featuredStatus}`}>{statusLabels[featuredStatus]}</span>
              {needsConsent(requests?.get(featuredBooking.id))
                ? <a className="button-primary" href={`#zakazka-${featuredBooking.id}`} onClick={() => filter === 'past' && filterJobs('all')}>Odpovědět na změnu</a>
                : <button type="button" className="account-text-button" aria-haspopup="dialog"
                  onClick={() => openDetails(featuredBooking.id)}>Detail zakázky</button>}
            </section>}
            <Presence value={detail}>{(booking, open) => (
              <JobDetails booking={booking} open={open} updates={customerUpdates.get(booking.id) || []}
                vehicle={vehicles.find(item => item.id === booking.vehicle_id)}
                service={services.find(item => item.id === booking.service_id)}
                request={requests?.get(booking.id)} controls={requests !== null} form={detailForm} busy={busy}
                onRequest={requestChange} onNote={saveNote} onAccept={acceptDate} onWithdraw={withdrawRequest}
                onDismiss={() => setDetailId(null)} />
            )}</Presence>
            <div className="customer-workspace">
              <div className="customer-aside">
              <section className="account-section" id="garaz" tabIndex={-1}>
                <div className="account-section-title">
                  <h2>Moje garáž <b><RollingNumber value={vehicles.length} /></b></h2>
                  <button className="account-outline-button" aria-expanded={showVehicleForm}
                    disabled={busy} onClick={() => {
                      if (feedbackTarget === 'garaz') setError('')
                      setShowVehicleForm(!showVehicleForm)
                    }}>
                    {showVehicleForm ? 'Zavřít formulář' : 'Přidat vozidlo'}
                  </button>
                </div>
                <Appear when={feedbackTarget === 'garaz' && feedback}>{feedback}</Appear>
                <Appear when={!vehicles.length}><p className="account-hint">Vůz přidáte tady, nebo rovnou při rezervaci.</p></Appear>
                <Appear when={showVehicleForm}><form className="account-inline-form" onSubmit={addVehicle}>
                  <p>Ukázková garáž. Použijte pouze smyšlené údaje.</p>
                  <label>Značka<input maxLength={60} placeholder="Škoda" value={vehicleForm.make} onChange={e => setVehicleForm({...vehicleForm,make:e.target.value})} required pattern=".*\S.*" /></label>
                  <label>Model<input maxLength={60} placeholder="Octavia" value={vehicleForm.model} onChange={e => setVehicleForm({...vehicleForm,model:e.target.value})} required pattern=".*\S.*" /></label>
                  <label>Rok výroby<select value={vehicleForm.year} onChange={e => setVehicleForm({...vehicleForm,year:e.target.value})}><option value="">Neuvedeno</option>{yearOptions.map(year => <option key={year} value={year}>{year}</option>)}</select></label>
                  <label>SPZ (volitelné)<input maxLength={16} placeholder="DEMO" value={vehicleForm.registration} onChange={e => setVehicleForm({...vehicleForm,registration:e.target.value})} /></label>
                  <button className="account-submit" disabled={busy}>{busy && feedbackTarget === 'garaz' ? 'Ukládám…' : 'Uložit vozidlo'}</button>
                </form></Appear>
                <div className="account-vehicle-grid" ref={vehicleList}>
                  {vehicles.map(vehicle => <article className="account-vehicle" key={vehicle.id}>
                    <div>
                      <h3>{vehicle.make} {vehicle.model}</h3>
                      <p>{[vehicle.year, vehicle.registration].filter(Boolean).join(' · ')}</p>
                    </div>
                    <a className="account-text-button" href={reservationLink()} data-vehicle={vehicle.id}
                      aria-label={`Rezervovat pro ${vehicle.make} ${vehicle.model} ${vehicle.registration || ''}`}>Rezervovat</a>
                  </article>)}
                </div>
              </section>
              <ContactDetails profile={currentProfile} busy={busy} onSave={saveContact} />
              </div>
              <section className="account-section" id="zakazky" tabIndex={-1}>
                <div className="account-section-title">
                  <h2>Moje zakázky <b><RollingNumber value={bookings.length} /></b></h2>
                  <button className="account-outline-button" disabled={busy || loading}
                    onClick={() => { setFeedbackTarget(''); loadDashboard() }}>{loading ? 'Načítám…' : 'Obnovit'}</button>
                </div>
                {bookings.length > 0 && <div className="job-filters" role="group" aria-label="Filtr zakázek">
                  {[
                    ['all', 'Vše', bookings.length],
                    ['active', 'Aktivní', bookings.length - pastCount],
                    ['past', 'Historie', pastCount],
                  ].map(([value, label, count]) => (
                    <button type="button" key={value} aria-pressed={filter === value} onClick={() => filterJobs(value)}>
                      {label} <b>{count}</b>
                    </button>
                  ))}
                </div>}
                <div className="customer-booking-list" key={filter} ref={jobList}>
                  {visibleJobs.map(booking => (
                    <CustomerJob key={booking.id} booking={booking} past={isPast(booking)}
                      vehicle={vehicles.find(item => item.id === booking.vehicle_id)}
                      service={services.find(item => item.id === booking.service_id)}
                      updates={customerUpdates.get(booking.id) || []} request={requests?.get(booking.id)} busy={busy}
                      onDetails={openDetails} onAccept={acceptDate} onWithdraw={withdrawRequest} />
                  ))}
                  {!visibleJobs.length && <p className="account-empty" role="status">
                    {!bookings.length ? 'Tady uvidíte termíny a průběh péče o své vozy.' :
                      filter === 'active' ? 'Nemáte žádné aktivní zakázky.' : 'Zatím nemáte žádné uzavřené zakázky.'}
                  </p>}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
