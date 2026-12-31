import { useMemo, useState } from 'react'
import RoleDemotionDialog from './RoleDemotionDialog'
import ReservationCloseDialog from './ReservationCloseDialog'
import CompanyInquiries from './CompanyInquiries'
import ReservationCalendar from './ReservationCalendar'
import { Appear, Presence, RollingNumber } from './Motion'
import { useGlide } from '../lib/motion'
import { animateChange } from '../lib/navigation'
import { nextJobAction, statusLabels as labels } from '../lib/bookingStatus'
import { groupJobsByDay, relativeDay } from '../lib/dayPlan'
import { displayTime } from '../lib/reservationCalendar'
import { customerAsks, formatPhone, needsConsent, requestLabels } from '../lib/bookingRequests'
import { StaffMessage, StaffRequest } from './BookingRequest'

const statuses = Object.keys(labels)
const roleLabels = { customer: 'Zákazník', employee: 'Zaměstnanec', admin: 'Admin' }
const isClosed = (booking) => ['completed', 'cancelled'].includes(booking.status)
const vehicleName = (booking, vehicle) =>
  [vehicle?.make, vehicle?.model].filter(Boolean).join(' ') || booking.guest_vehicle || 'Vozidlo'
const date = (value, timeZone) =>
  value
    ? new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(value))
    : 'Není stanoveno'

function JobCard({
  booking,
  vehicle,
  customer,
  service,
  employee,
  employees,
  updates = [],
  profile,
  day,
  open,
  onToggle,
  busy,
  refreshing,
  onStatusChange,
  onClaim,
  onAssign,
  onReschedule,
  request,
  selfService,
  onAnswer,
  onRelease,
  onMessage,
}) {
  const admin = profile.role === 'admin'
  // The customer's request comes before the next step.
  const asks = customerAsks(request)
  const next = asks ? null : nextJobAction(booking, profile)
  const mine = booking.assigned_employee_id === profile.id
  const canMessage = selfService && booking.customer_id && (admin || mine)
  const canRelease = selfService && !admin && mine && booking.status === 'confirmed'
  const closed = isClosed(booking)
  const canClaim = profile.role === 'employee' && booking.status === 'confirmed' && !booking.assigned_employee_id
  const rescheduledMine = !admin && booking.status === 'rescheduled' && booking.assigned_employee_id === profile.id
  const phone = booking.guest_phone || customer?.phone
  const email = booking.guest_email || customer?.email
  const [showDateEditor, setShowDateEditor] = useState(false)
  const [savingDate, setSavingDate] = useState(false)
  const [closeRequest, setCloseRequest] = useState(null)
  function requestStatus(status, trigger) {
    if (busy || status === booking.status) return
    if (admin && (status === 'completed' || status === 'cancelled')) {
      setCloseRequest({ status, previousStatus: booking.status, trigger })
      return
    }
    onStatusChange(booking, status)
  }
  const lastDateChange = updates.find(
    (item) => item.booking_id === booking.id && item.message?.includes('změnil termín přistavení'),
  )
  const assignedEmployeeName = booking.assigned_employee_id
    ? employee?.full_name ||
      employees.find((person) => person.id === booking.assigned_employee_id)?.full_name ||
      'Zaměstnanec – profil se načítá'
    : null
  const assignment = assignedEmployeeName ||
    (!closed && !['pending', 'confirmed'].includes(booking.status) ? 'Ve správě administrátora' : closed ? '' : 'Bez přiřazení')
  async function saveReschedule() {
    setSavingDate(true)
    const saved = await onReschedule(booking.id, newDate, newTime)
    if (saved) setShowDateEditor(false)
    setSavingDate(false)
  }
  const initialDate = new Date(booking.start_at)
  const toDateInput = (value) =>
    `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  const toTimeInput = (value) =>
    `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
  const [newDate, setNewDate] = useState(toDateInput(initialDate))
  const [newTime, setNewTime] = useState(toTimeInput(initialDate))
  return (
    <article className="staff-booking staff-job-card" id={`zakazka-${booking.id}`} tabIndex={-1} aria-labelledby={`vozidlo-${booking.id}`} data-status={booking.status}>
      <p className="staff-booking-when">
        <time dateTime={booking.start_at}>{displayTime(booking.start_at, day) || 'Bez termínu'}</time>
        {booking.estimated_end_at && <small>do {displayTime(booking.estimated_end_at, day)}</small>}
      </p>
      <div className="staff-booking-main">
        <h4 id={`vozidlo-${booking.id}`}>{vehicleName(booking, vehicle)}</h4>
        <p>{service?.name || 'Služba'}</p>
        <p>{customer?.full_name || booking.guest_name || 'Zákazník'}</p>
      </div>
      <div className="staff-booking-state">
        <span key={booking.status} className={`staff-status status-${booking.status}`}>{labels[booking.status] || booking.status}</span>
        {admin && <small key={booking.assigned_employee_id || 'none'}>{assignment}</small>}
        {needsConsent(request) && <small className="staff-booking-waiting">{requestLabels.new_date}</small>}
      </div>
      <div className="staff-booking-actions">
        {next && (
          <button
            className="account-submit"
            type="button"
            disabled={busy}
            onClick={(event) => requestStatus(next.status, event.currentTarget)}
          >
            {next.label}
          </button>
        )}
        {canClaim && (
          <button className="account-submit" type="button" onClick={() => onClaim(booking.id)} disabled={busy}>
            Převzít zakázku
          </button>
        )}
        {!admin && booking.status === 'pending' && (
          <span className="staff-job-locked">Čeká na potvrzení administrátorem</span>
        )}
        <button type="button" className="account-outline-button" aria-expanded={open} aria-controls={`detail-${booking.id}`}
          aria-label={`${open ? 'Skrýt detail' : 'Detail'}: ${vehicleName(booking, vehicle)}`} onClick={onToggle}>
          {open ? 'Skrýt detail' : 'Detail'}
        </button>
      </div>
      <StaffRequest request={request} admin={admin} busy={busy || refreshing} onAnswer={onAnswer}
        onCancel={(asked, trigger) => setCloseRequest({ status: 'cancelled', previousStatus: booking.status, trigger, asked })} />
      <Appear when={open}><div className="staff-booking-detail" id={`detail-${booking.id}`}>
        <dl>
          <div><dt>Číslo zakázky</dt><dd>#{booking.id.slice(0, 8).toUpperCase()}</dd></div>
          {vehicle?.registration && <div><dt>SPZ</dt><dd>{vehicle.registration}</dd></div>}
          {phone && <div><dt>Telefon</dt><dd><a className="contact-link" href={`tel:${phone.replace(/\s/g, '')}`}>{formatPhone(phone)}</a></dd></div>}
          {email && <div><dt>E-mail</dt><dd><a className="contact-link" href={`mailto:${encodeURIComponent(email).replace('%40', '@')}`}>{email}</a></dd></div>}
          <div><dt>Přistavení</dt><dd>{date(booking.start_at, 'Europe/Prague')}</dd></div>
          <div><dt>Odhad dokončení</dt><dd>{date(booking.estimated_end_at, 'Europe/Prague')}</dd></div>
          {booking.customer_note && <div className="staff-booking-note"><dt>Poznámka zákazníka</dt><dd>{booking.customer_note}</dd></div>}
          {lastDateChange && <div className="staff-booking-note"><dt>Poslední změna termínu</dt>
            <dd>{lastDateChange.message} <small>{date(lastDateChange.created_at, 'Europe/Prague')}</small>
              {request?.last.kind === 'new_date' && request.last.state === 'accepted' && <small>Zákazník nový termín přijal.</small>}</dd></div>}
        </dl>
        {(admin || rescheduledMine || canMessage || canRelease) && <div className="staff-booking-controls">
        {admin && (
          <>
            {!closed && employees.length > 0 && (
              <label>
                Přiřazený zaměstnanec
                <select
                  value={booking.assigned_employee_id || ''}
                  onChange={(e) => onAssign(booking.id, e.target.value)}
                  disabled={busy}
                >
                  <option value="" disabled={!['pending', 'confirmed'].includes(booking.status)}>
                    Bez přiřazení
                  </option>
                  {employees.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.full_name || 'Zaměstnanec'}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Stav zakázky
              <select value={booking.status} onChange={(e) => requestStatus(e.target.value, e.currentTarget)} disabled={busy}>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {labels[status]}
                  </option>
                ))}
              </select>
            </label>
            {!closed && (
              <button type="button" className="account-outline-button reservation-close-trigger"
                disabled={busy || refreshing} aria-haspopup="dialog" onClick={(event) => requestStatus('completed', event.currentTarget)}>
                Uzavřít rezervaci
              </button>
            )}
            {['pending', 'confirmed', 'rescheduled'].includes(booking.status) && (
              <div className="staff-reschedule">
                <button
                  type="button"
                  className="account-outline-button"
                  aria-expanded={showDateEditor}
                  disabled={busy}
                  onClick={() => {
                    setNewDate(toDateInput(initialDate))
                    setNewTime(toTimeInput(initialDate))
                    setShowDateEditor(!showDateEditor)
                  }}
                >
                  {showDateEditor ? 'Zavřít změnu termínu' : 'Změnit termín'}
                </button>
                <Appear when={showDateEditor}>
                  <form
                    className="staff-reschedule-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      saveReschedule()
                    }}
                  >
                    <label>
                      Nové datum
                      <input
                        type="date"
                        min={toDateInput(new Date())}
                        value={newDate}
                        onChange={(e) => setNewDate(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Nový čas
                      <input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} required />
                    </label>
                    <button className="account-submit" disabled={busy}>
                      {savingDate ? 'Ukládám…' : 'Uložit nový termín'}
                    </button>
                    <small>Délka služby a časová rezerva se přepočítají automaticky.{selfService && booking.customer_id && ' Zákazník nový termín potvrdí ve svém účtu.'}</small>
                  </form>
                </Appear>
              </div>
            )}
          </>
        )}
        {rescheduledMine && (
          <label>
            Stav po změně termínu
            <select value={booking.status} disabled={busy} onChange={(e) => onStatusChange(booking, e.target.value)}>
              {['rescheduled', 'in_progress', 'quality_check', 'ready_for_pickup', 'completed'].map((status) => (
                <option key={status} value={status}>
                  {labels[status]}
                </option>
              ))}
            </select>
          </label>
        )}
        {canMessage && <StaffMessage busy={busy} onSend={(text) => onMessage(booking.id, text)} />}
        {canRelease && <button type="button" className="account-outline-button" disabled={busy} onClick={() => onRelease(booking.id)}>Vrátit do nabídky</button>}
        </div>}
      </div></Appear>
      <Presence value={admin && closeRequest}>{(request, open) => (
        <ReservationCloseDialog
          request={request}
          open={open}
          bookingLabel={`${vehicleName(booking, vehicle)} · ${booking.start_at ? date(booking.start_at, 'Europe/Prague') + ' (čas v Praze)' : 'Termín není stanoven'} · #${booking.id.slice(0, 8).toUpperCase()}`}
          busy={open && (busy || refreshing)}
          statusChanged={open && booking.status !== request.previousStatus}
          onDismiss={() => setCloseRequest(null)}
          onConfirm={() => {
            setCloseRequest(null)
            if (busy || refreshing || booking.status !== request.previousStatus) return
            if (request.asked) onAnswer(request.asked, true)
            else onStatusChange(booking, request.status)
          }}
        />
      )}</Presence>
    </article>
  )
}

export default function StaffDashboard({
  profile,
  bookings,
  vehicles,
  services,
  customers,
  team,
  updates = [],
  inquiries,
  onInquiryResolve,
  busy,
  onStatusChange,
  onClaim,
  onAssign,
  onReschedule,
  onRefresh,
  loading,
  onRoleChange,
  loadMonth,
  calendarRevision,
  requests,
  onAnswer,
  onRelease,
  onMessage,
}) {
  const admin = profile?.role === 'admin'
  const [searchTerm, setSearchTerm] = useState('')
  const [searchScope, setSearchScope] = useState('all')
  const [queueChoice, setQueueChoice] = useState(null)
  const [roleNotice, setRoleNotice] = useState(null)
  const [demotion, setDemotion] = useState(null)
  const [opened, setOpened] = useState(() => new Set())
  const queueList = useGlide()
  const teamList = useGlide()
  const openAssignments = useMemo(() => {
    const byEmployee = new Map()
    for (const booking of bookings) {
      if (!booking.assigned_employee_id || isClosed(booking)) continue
      if (!byEmployee.has(booking.assigned_employee_id)) byEmployee.set(booking.assigned_employee_id, [])
      byEmployee.get(booking.assigned_employee_id).push(booking.id)
    }
    return byEmployee
  }, [bookings])
  const employees = useMemo(() => team.filter((p) => p.role === 'employee'), [team])
  const available = useMemo(
    () => bookings.filter((b) => b.status === 'confirmed' && !b.assigned_employee_id),
    [bookings],
  )
  const mine = useMemo(() => bookings.filter((b) => b.assigned_employee_id === profile?.id), [bookings, profile?.id])
  const normalize = (value) =>
    String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('cs-CZ')
  const normalizedSearch = normalize(searchTerm.trim())
  const searchTokens = normalizedSearch.split(/\s+/).filter(Boolean)
  const matches = (...values) => {
    if (!searchTokens.length) return true
    const haystack = normalize(values.filter(Boolean).join(' '))
    const compactHaystack = haystack.replace(/[^a-z0-9]/g, '')
    return searchTokens.every(
      (token) =>
        haystack.includes(token) ||
        (/^[0-9+\s().-]+$/.test(token) && compactHaystack.includes(token.replace(/\D/g, ''))),
    )
  }
  const filteredTeam = useMemo(
    () => team.filter((person) => matches(person.full_name, person.email, person.phone, person.role, roleLabels[person.role], person.id)),
    [team, normalizedSearch],
  )
  const filteredBookings = useMemo(
    () =>
      bookings.filter((booking) => {
        const vehicle = vehicles.find((item) => item.id === booking.vehicle_id)
        const customer = customers[booking.customer_id]
        const service = services.find((item) => item.id === booking.service_id)
        const employee = team.find((item) => item.id === booking.assigned_employee_id)
        return matches(
          booking.id,
          booking.id.slice(0, 8),
          vehicle?.make,
          vehicle?.model,
          vehicle?.registration,
          booking.guest_vehicle,
          booking.guest_name,
          booking.guest_phone,
          booking.guest_email,
          customer?.full_name,
          customer?.email,
          customer?.phone,
          service?.name,
          employee?.full_name,
          booking.status,
          labels[booking.status],
        )
      }),
    [bookings, vehicles, customers, services, team, normalizedSearch],
  )
  const visibleTeam = normalizedSearch ? filteredTeam : team.filter((person) => person.role !== 'admin')
  const mineOpen = mine.filter((b) => !isClosed(b))
  const mineClosed = mine.filter(isClosed)
  const needsAnswer = (b) => !isClosed(b) && (b.status === 'pending' || customerAsks(requests?.get(b.id)))
  const pending = bookings.filter(needsAnswer)
  const active = bookings.filter((b) => !isClosed(b) && !needsAnswer(b))
  const priority = admin ? pending[0] || active[0] : mineOpen[0] || available[0]
  const priorityVehicle = priority && vehicles.find((v) => v.id === priority.vehicle_id)
  const priorityService = priority && services.find((s) => s.id === priority.service_id)
  const priorityTitle = admin
    ? (pending.length ? 'Žádost k vyřízení' : 'Další otevřená zakázka')
    : (mineOpen.length ? 'Vaše další zakázka' : 'Zakázka k převzetí')
  // Each queue is derived from the same authorized rows as the original workspace.
  const groups = admin ? [
    { id: 'all', label: 'Všechny', jobs: filteredBookings, empty: 'Zatím tu nejsou žádné zakázky.', hint: 'Nové rezervace zákazníků se zobrazí automaticky.' },
    { id: 'pending', label: 'K vyřízení', jobs: filteredBookings.filter(needsAnswer), empty: 'Žádná žádost nečeká na vyřízení.', hint: 'Potvrzené termíny najdete mezi otevřenými zakázkami.' },
    { id: 'active', label: 'Otevřené', jobs: filteredBookings.filter((b) => !isClosed(b) && !needsAnswer(b)), empty: 'Žádné otevřené zakázky.', hint: 'Po potvrzení žádosti zde můžete přiřadit zaměstnance a sledovat průběh práce.' },
    { id: 'history', label: 'Historie', jobs: filteredBookings.filter(isClosed), empty: 'Historie je zatím prázdná.', hint: 'Sem se ukládají dokončené a zrušené zakázky.' },
  ] : [
    { id: 'mine', label: 'Moje práce', jobs: mineOpen, empty: 'Nemáte žádnou otevřenou zakázku.', hint: 'Ve skupině K převzetí najdete potvrzené zakázky bez přiřazeného zaměstnance.' },
    { id: 'available', label: 'K převzetí', jobs: available, empty: 'Žádná zakázka není volná.', hint: 'Jakmile tým potvrdí nepřiřazenou rezervaci, můžete ji zde převzít.' },
    { id: 'history', label: 'Moje historie', jobs: mineClosed, empty: 'Zatím žádné uzavřené zakázky.', hint: 'Zde najdete své dokončené i zrušené zakázky.' },
  ]
  const initialQueue = admin ? (normalizedSearch ? 'all' : pending.length ? 'pending' : active.length ? 'active' : 'all')
    : mineOpen.length ? 'mine' : available.length ? 'available' : mineClosed.length ? 'history' : 'mine'
  const queue = groups.find((group) => group.id === (queueChoice || initialQueue)) || groups[0]
  const metrics = admin
    ? [['K vyřízení', pending.length], ['Otevřené zakázky', active.length], ['K vyzvednutí', active.filter((b) => b.status === 'ready_for_pickup').length]]
    : [['Moje otevřené', mineOpen.length], ['Volné zakázky', available.length], ['Moje dokončené', mineClosed.filter((b) => b.status === 'completed').length]]
  const getEmployee = (id) => team.find((p) => p.id === id)
  const planJobs = useMemo(() => bookings.map((booking) => ({
    ...booking,
    vehicleName: vehicleName(booking, vehicles.find((item) => item.id === booking.vehicle_id)),
    serviceName: services.find((item) => item.id === booking.service_id)?.name,
    waiting: !isClosed(booking) && requestLabels[requests?.get(booking.id)?.open?.kind],
  })), [bookings, vehicles, services, requests])
  function toggleJob(id) {
    setOpened((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }
  const job = (b, day) => (
    <JobCard
      key={b.id}
      booking={b}
      day={day}
      open={opened.has(b.id)}
      onToggle={() => toggleJob(b.id)}
      vehicle={vehicles.find((v) => v.id === b.vehicle_id)}
      customer={customers[b.customer_id]}
      service={services.find((s) => s.id === b.service_id)}
      employee={getEmployee(b.assigned_employee_id)}
      employees={employees}
      profile={profile}
      busy={busy}
      refreshing={loading}
      onStatusChange={onStatusChange}
      onClaim={onClaim}
      onAssign={onAssign}
      onReschedule={onReschedule}
      updates={updates}
      request={requests?.get(b.id)}
      selfService={Boolean(requests)}
      onAnswer={onAnswer}
      onRelease={onRelease}
      onMessage={onMessage}
    />
  )
  async function changeRole(person, role, confirmedJobs = null) {
    setRoleNotice({ id: person.id, kind: 'pending', text: 'Ukládám změnu role…' })
    const result = await onRoleChange(person.id, role, confirmedJobs)
    setRoleNotice({ id: person.id, name: person.full_name || person.email || 'Účet', handedOff: confirmedJobs, ...result })
  }
  function selectRole(person, role, trigger) {
    const assigned = openAssignments.get(person.id)
    if (person.role === 'employee' && role === 'customer' && assigned?.length) {
      setRoleNotice(null)
      setDemotion({ person, trigger, jobs: [...assigned].sort() })
    } else changeRole(person, role)
  }
  const currentJobs = demotion && (openAssignments.get(demotion.person.id) || [])
  const staleDemotion = demotion && (getEmployee(demotion.person.id)?.role !== 'employee' ||
    currentJobs.length !== demotion.jobs.length || currentJobs.some(id => !demotion.jobs.includes(id)))
  const roleFeedback = roleNotice && (
    <div className="staff-role-feedback">
      <p className={`account-alert ${roleNotice.kind === 'success' ? 'account-success' : roleNotice.kind === 'pending' ? '' : 'account-error'}`}
        role={['error', 'blocked'].includes(roleNotice.kind) ? 'alert' : 'status'}>
        {roleNotice.name ? `${roleNotice.name}: ` : ''}{roleNotice.text}
      </p>
      {roleNotice.kind === 'success' && roleNotice.handedOff && <button type="button" className="account-text-button" onClick={() => {
        setSearchTerm(''); setSearchScope('bookings'); setQueueChoice('all')
        requestAnimationFrame(() => {
          const first = document.getElementById(`zakazka-${roleNotice.handedOff[0]}`) || document.getElementById('zakazky')
          first?.focus({ preventScroll: true })
          first?.scrollIntoView({ block: 'start' })
        })
      }}>Přejít na přehled zakázek</button>}
    </div>
  )
  function reveal(id) {
    requestAnimationFrame(() => {
      const element = document.getElementById(id)
      element?.focus({ preventScroll: true })
      element?.scrollIntoView({ block: 'start' })
    })
  }
  // Let an explicit shortcut reveal its target even when search is active.
  function openJob(id) {
    const booking = bookings.find((item) => item.id === id)
    if (!booking) return
    setSearchTerm('')
    if (admin) setSearchScope('bookings')
    setQueueChoice(isClosed(booking) ? 'history' : admin ? (needsAnswer(booking) ? 'pending' : 'active')
      : booking.assigned_employee_id === profile.id ? 'mine' : 'available')
    setOpened((current) => new Set(current).add(id))
    reveal(`zakazka-${id}`)
  }
  function openPriority() {
    if (priority) openJob(priority.id)
    else {
      setSearchTerm('')
      setSearchScope('accounts')
      reveal('tym-a-opravneni')
    }
  }
  function changeSearch(value) {
    setSearchTerm(value)
    setQueueChoice(null)
  }
  return (
    <>
      <div className="account-welcome staff-welcome">
        <div>
          <span className="eyebrow">{admin ? 'Vedení provozu' : 'Zaměstnanecká zóna'}</span>
          <h1>{admin ? 'Přehled dílny' : 'Moje směna'}<span>.</span></h1>
        </div>
        <div className="account-actions">
          <a className="account-outline-button" href="#kalendar-rezervaci">Kalendář rezervací</a>
          {admin && <a className="account-outline-button" href="#firemni-poptavky">Firemní poptávky</a>}
          <button className="account-outline-button" type="button" onClick={onRefresh} disabled={busy || loading}>
            {loading ? 'Aktualizuji…' : 'Obnovit přehled'}
          </button>
        </div>
      </div>
      <section className="staff-overview" aria-label="Provozní přehled">
        <div className="staff-brief">
          <span className="eyebrow">{priority ? priorityTitle : 'Stav dílny'}</span>
          <h2>{priority ? vehicleName(priority, priorityVehicle) : admin ? 'Žádné otevřené zakázky' : 'Žádná práce k převzetí'}</h2>
          {priority ? (
            <p className="staff-brief-detail">{priorityService?.name || 'Servisní zakázka'} · {date(priority.start_at)}</p>
          ) : (
            <p>{admin ? 'Nové žádosti se tu objeví po odeslání rezervace. Mezitím můžete spravovat účty týmu.' : 'Nemáte přiřazenou práci a žádná zakázka zatím nečeká na převzetí.'}</p>
          )}
          {(priority || admin) && (
            <button type="button" className="button-primary" onClick={openPriority}>
              {priority ? (admin && needsAnswer(priority) ? 'Otevřít žádost' : 'Otevřít zakázku') : 'Zobrazit účty'}
            </button>
          )}
        </div>
        <div className="staff-metrics-grid" aria-label="Souhrn zakázek">
          {metrics.map(([label, count]) => (
            <article key={label}><span>{label}</span><strong><RollingNumber value={count} /></strong></article>
          ))}
        </div>
      </section>
      <Presence value={admin && demotion}>{(request, open) => <RoleDemotionDialog request={request} open={open}
        busy={open && (busy || loading)} stale={open && staleDemotion}
        onDismiss={() => setDemotion(null)}
        onConfirm={() => {
          if (busy || loading || staleDemotion) return
          setDemotion(null)
          changeRole(request.person, 'customer', request.jobs)
        }} />}</Presence>
      <ReservationCalendar profile={profile} jobs={planJobs} employees={employees} loadMonth={loadMonth} refreshKey={calendarRevision} onOpen={openJob} />
      {admin && (
        <section className="account-section staff-search-section">
          <div className="staff-search-field">
            <label htmlFor="staff-search" className="staff-search-label">Hledat v dílně</label>
            <div className="staff-search-control">
            <input
              id="staff-search"
              type="search"
              value={searchTerm}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Hledat účet nebo zakázku"
            />
            <button type="button" className="staff-search-clear" inert={!searchTerm} onClick={() => changeSearch('')} aria-label="Vymazat hledání">
              Vymazat
            </button>
          </div>
          </div>
          <div className="staff-search-tabs" role="group" aria-label="Rozsah vyhledávání">
            {[
              { id: 'all', label: 'Vše', count: visibleTeam.length + filteredBookings.length },
              { id: 'accounts', label: 'Účty', count: visibleTeam.length },
              { id: 'bookings', label: 'Zakázky', count: filteredBookings.length },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={searchScope === tab.id ? 'is-active' : ''}
                onClick={() => animateChange('swap', () => setSearchScope(tab.id))}
                aria-pressed={searchScope === tab.id}
              >
                {tab.label}
                <b>{tab.count}</b>
              </button>
            ))}
          </div>
        </section>
      )}
      {(!admin || searchScope !== 'accounts') && (
        <section id="zakazky" tabIndex={-1} className="account-section staff-queue-panel">
          <div className="account-section-title"><h2>{admin ? 'Zakázky' : 'Pracovní zakázky'}</h2></div>
          <div className="staff-queue-tabs" role="group" aria-label="Zobrazit zakázky">
            {groups.map((group) => (
              <button key={group.id} type="button" className={queue.id === group.id ? 'is-active' : ''}
                aria-pressed={queue.id === group.id} aria-controls="staff-queue-list" onClick={() => animateChange('swap', () => setQueueChoice(group.id))}>
                {group.label} <b>{group.jobs.length}</b>
              </button>
            ))}
          </div>
          <div className="staff-booking-list" ref={queueList} id="staff-queue-list" aria-label={queue.label}>
            {queue.jobs.length ? groupJobsByDay(queue.jobs, queue.id === 'history').flatMap((group) => [
              <h3 className="staff-day" key={group.day}>{group.day ? relativeDay(group.day) : 'Bez termínu'}</h3>,
              ...group.jobs.map((item) => job(item, group.day)),
            ]) : (
              <div className="account-empty staff-queue-empty">
                <strong>{normalizedSearch ? 'Žádná odpovídající zakázka.' : queue.empty}</strong>
                <p>{normalizedSearch ? 'Zkuste jiné jméno, číslo zakázky nebo stav.' : queue.hint}</p>
              </div>
            )}
          </div>
        </section>
      )}
      {admin && <CompanyInquiries inquiries={inquiries} busy={busy || loading} onResolve={onInquiryResolve} />}
      {admin && searchScope !== 'bookings' && (
        <section id="tym-a-opravneni" tabIndex={-1} className="account-section staff-directory">
          <div className="account-section-title">
            <h2>
              {normalizedSearch ? 'Nalezené účty' : 'Tým a oprávnění'}&nbsp;<b>{visibleTeam.length}</b>
            </h2>
          </div>
          <p className="staff-section-description">Při změně zaměstnance na zákazníka můžete předat jeho otevřené zakázky zpět do správy dílny.</p>
          <Appear when={roleNotice && !visibleTeam.some(person => person.id === roleNotice.id)}>{roleFeedback}</Appear>
          <div className="staff-team-list" ref={teamList}>
            {visibleTeam.map((person) => (
              <article className="staff-team-row" key={person.id}>
                <div className="staff-team-person">
                  <div>
                    <strong>{person.full_name || 'Bez uvedeného jména'}</strong>
                    <small>
                      {[person.email, person.phone].filter(Boolean).join(' · ') || 'Kontakt není uveden'}
                    </small>
                  </div>
                </div>
                {person.role !== 'admin' ? (
                  <label className="staff-role-control">
                    <span>Role</span>
                    <select
                      value={person.role}
                      aria-label={`Role účtu: ${person.full_name || person.email || person.id}`}
                      onChange={(e) => selectRole(person, e.target.value, e.currentTarget)}
                      disabled={busy || loading}
                    >
                      <option value="customer">Zákazník</option>
                      <option value="employee">Zaměstnanec</option>
                    </select>
                  </label>
                ) : (
                  <span className="staff-admin-label">Admin</span>
                )}
                <Appear when={roleNotice?.id === person.id}>{roleFeedback}</Appear>
              </article>
            ))}
            {!visibleTeam.length && (
              <p className="account-empty">
                {normalizedSearch ? 'Žádný účet neodpovídá hledání.' : 'Zatím zde nejsou další zákaznické účty.'}
              </p>
            )}
          </div>
        </section>
      )}
    </>
  )
}
