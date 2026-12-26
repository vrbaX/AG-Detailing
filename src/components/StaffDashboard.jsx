import { useMemo, useState } from 'react'
import { nextJobAction, statusLabels as labels } from '../lib/bookingStatus'

const statuses = Object.keys(labels)
const date = (value) =>
  value
    ? new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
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
  busy,
  onStatusChange,
  onClaim,
  onAssign,
  onReschedule,
}) {
  const admin = profile.role === 'admin'
  const next = nextJobAction(booking, profile)
  const closed = ['completed', 'cancelled'].includes(booking.status)
  const canClaim = profile.role === 'employee' && booking.status === 'confirmed' && !booking.assigned_employee_id
  const [showDateEditor, setShowDateEditor] = useState(false)
  const [savingDate, setSavingDate] = useState(false)
  const lastDateChange = updates.find(
    (item) => item.booking_id === booking.id && item.message?.includes('změnil termín přistavení'),
  )
  const assignedEmployeeName = booking.assigned_employee_id
    ? employee?.full_name ||
      employees.find((person) => person.id === booking.assigned_employee_id)?.full_name ||
      'Zaměstnanec – profil se načítá'
    : null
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
    <article className="staff-booking staff-job-card">
      <div className="staff-booking-main">
        <div className="staff-booking-heading">
          <span className={`staff-status status-${booking.status}`}>{labels[booking.status] || booking.status}</span>
          <span className="staff-booking-id">#{booking.id.slice(0, 8).toUpperCase()}</span>
        </div>
        <h3>{vehicle ? `${vehicle.make} ${vehicle.model}` : booking.guest_vehicle || 'Vozidlo'}</h3>
        <div className="staff-booking-meta">
          <span>{customer?.full_name || booking.guest_name || 'Zákazník'}</span>
          {booking.guest_phone && <a className="contact-link" href={`tel:${booking.guest_phone}`}>{booking.guest_phone}</a>}
          {booking.guest_email && <a className="contact-link" href={`mailto:${encodeURIComponent(booking.guest_email).replace('%40', '@')}`}>{booking.guest_email}</a>}
          {customer?.phone && <span>{customer.phone}</span>}
          <span>{service?.name || 'Služba'}</span>
        </div>
        <div className="staff-booking-times">
          <span>
            Přistavení <b>{date(booking.start_at)}</b>
          </span>
          <span>
            Odhad dokončení <b>{date(booking.estimated_end_at)}</b>
          </span>
        </div>
        {booking.customer_note && <p className="staff-booking-note">Poznámka zákazníka · {booking.customer_note}</p>}
        <p className="staff-assignment-line">
          {booking.assigned_employee_id ? `Přiřazeno: ${assignedEmployeeName}` : 'Zatím nepřiřazeno'}
        </p>
        {lastDateChange && (
          <div className="staff-date-change">
            <span>
              <b>Poslední změna termínu</b>
              <small>
                {date(lastDateChange.created_at)} · {lastDateChange.message}
              </small>
            </span>
          </div>
        )}
      </div>
      <div className="staff-booking-controls">
        {next && (
          <button
            className="account-submit"
            type="button"
            disabled={busy}
            onClick={() => onStatusChange(booking, next.status)}
          >
            {next.label}
          </button>
        )}
        {canClaim && (
          <button className="account-submit" type="button" onClick={() => onClaim(booking.id)} disabled={busy}>
            Převzít zakázku
          </button>
        )}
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
              <select value={booking.status} onChange={(e) => onStatusChange(booking, e.target.value)} disabled={busy}>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {labels[status]}
                  </option>
                ))}
              </select>
            </label>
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
                {showDateEditor && (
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
                    <small>Délka služby a časová rezerva se přepočítají automaticky.</small>
                  </form>
                )}
              </div>
            )}
          </>
        )}
        {!admin && booking.status === 'rescheduled' && booking.assigned_employee_id === profile.id && (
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
        {!admin && booking.status === 'pending' && (
          <span className="staff-job-locked">Čeká na potvrzení administrátorem</span>
        )}
      </div>
    </article>
  )
}

function JobSection({ id, title, jobs, renderJob, description, empty }) {
  return (
    <section id={id} tabIndex={-1} className="account-section">
      <div className="account-section-title">
        <h2>
          {title} <b>{jobs.length}</b>
        </h2>
      </div>
      {description && <p className="staff-section-description">{description}</p>}
      <div className="staff-booking-list">
        {jobs.length ? jobs.map(renderJob) : <p className="account-empty">{empty}</p>}
      </div>
    </section>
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
  busy,
  onStatusChange,
  onClaim,
  onAssign,
  onReschedule,
  onRefresh,
  loading,
  onRoleChange,
}) {
  const admin = profile?.role === 'admin'
  const [searchTerm, setSearchTerm] = useState('')
  const [searchScope, setSearchScope] = useState('all')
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
    () => team.filter((person) => matches(person.full_name, person.email, person.phone, person.role, person.id)),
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
  const pending = filteredBookings.filter((b) => b.status === 'pending')
  const otherJobs = filteredBookings.filter((b) => b.status !== 'pending')
  const getEmployee = (id) => team.find((p) => p.id === id)
  const job = (b) => (
    <JobCard
      key={b.id}
      booking={b}
      vehicle={vehicles.find((v) => v.id === b.vehicle_id)}
      customer={customers[b.customer_id]}
      service={services.find((s) => s.id === b.service_id)}
      employee={getEmployee(b.assigned_employee_id)}
      employees={employees}
      profile={profile}
      busy={busy}
      onStatusChange={onStatusChange}
      onClaim={onClaim}
      onAssign={onAssign}
      onReschedule={onReschedule}
      updates={updates}
    />
  )
  function showJobs() {
    if (searchScope === 'accounts') setSearchScope('all')
    requestAnimationFrame(() => {
      const section = document.getElementById('zakazky')
      section?.focus({ preventScroll: true })
      section?.scrollIntoView()
    })
  }
  return (
    <>
      <div className="account-welcome">
        <div>
          <span className="eyebrow">{admin ? 'Administrace' : 'Moje práce'}</span>
          <h1>
            Přehled zakázek<span>.</span>
          </h1>
        </div>
        <div className="account-actions">
          <button className="button-primary" type="button" onClick={showJobs}>
            {admin ? 'Spravovat zakázky' : 'Zobrazit zakázky'}
          </button>
          {!admin && mine.length > 0 && (
            <a className="account-outline-button" href="#moje-zakazky">
              Moje zakázky
            </a>
          )}
          <button className="account-outline-button" type="button" onClick={onRefresh} disabled={busy || loading}>
            Obnovit přehled
          </button>
        </div>
      </div>
      <div className="staff-metrics-grid">
        <article>
          <span>Čeká na potvrzení</span>
          <strong>{bookings.filter((b) => b.status === 'pending').length}</strong>
        </article>
        <article>
          <span>Volné zakázky</span>
          <strong>{available.length}</strong>
        </article>
        <article>
          <span>Rozpracované</span>
          <strong>
            {bookings.filter((b) => ['in_progress', 'quality_check', 'ready_for_pickup'].includes(b.status)).length}
          </strong>
        </article>
        <article>
          <span>Dokončené</span>
          <strong>{bookings.filter((b) => b.status === 'completed').length}</strong>
        </article>
      </div>
      {admin && (
        <section className="account-section staff-search-section">
          <div className="staff-search-control">
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Hledat účet nebo zakázku"
              aria-label="Hledat v účtech a zakázkách"
            />
            {searchTerm && (
              <button type="button" onClick={() => setSearchTerm('')} aria-label="Vymazat hledání">
                Vymazat
              </button>
            )}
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
                onClick={() => setSearchScope(tab.id)}
                aria-pressed={searchScope === tab.id}
              >
                {tab.label}
                <b>{tab.count}</b>
              </button>
            ))}
          </div>
        </section>
      )}
      {admin && searchScope !== 'accounts' && (
        <>
          <JobSection
            id="zakazky"
            title="Nové žádosti"
            jobs={pending}
            renderJob={job}
            description="Potvrďte termín pro celý tým nebo zakázku rovnou přiřaďte."
            empty={normalizedSearch ? 'Žádná odpovídající nová žádost.' : 'Žádné nové žádosti k vyřízení.'}
          />
          <JobSection
            title="Ostatní zakázky"
            jobs={otherJobs}
            renderJob={job}
            description="Odebráním zaměstnance se potvrzená zakázka vrátí do nabídky týmu."
            empty={normalizedSearch ? 'Žádná odpovídající zakázka.' : 'Zatím nejsou žádné zakázky.'}
          />
        </>
      )}
      {!admin && (
        <>
          <JobSection
            id="zakazky"
            title="Dostupné zakázky"
            jobs={available}
            renderJob={job}
            empty="Momentálně nejsou k dispozici žádné volné zakázky."
          />
          <JobSection
            id="moje-zakazky"
            title="Moje zakázky"
            jobs={mine}
            renderJob={job}
            empty="Zatím nemáte převzatou žádnou zakázku."
          />
        </>
      )}
      {admin && searchScope !== 'bookings' && (
        <section className="account-section">
          <div className="account-section-title">
            <h2>
              {normalizedSearch ? 'Nalezené účty' : 'Tým a oprávnění'}&nbsp;<b>{visibleTeam.length}</b>
            </h2>
          </div>
          <p className="staff-section-description">Před odebráním zaměstnance přeřaďte jeho aktivní zakázky.</p>
          <div className="staff-team-list">
            {visibleTeam.map((person) => (
              <article className="staff-team-row" key={person.id}>
                <div className="staff-team-person">
                  <div>
                    <strong>{person.full_name || 'Bez uvedeného jména'}</strong>
                    <small>
                      {person.email || 'E-mail neuveden'} · {person.phone || 'Telefon neuveden'} ·{' '}
                      {person.role === 'admin'
                        ? 'Administrátor'
                        : person.role === 'employee'
                          ? 'Zaměstnanec'
                          : 'Zákazník'}
                    </small>
                  </div>
                </div>
                {person.role !== 'admin' ? (
                  <label className="staff-role-control">
                    <span>Role</span>
                    <select
                      value={person.role}
                      onChange={(e) => onRoleChange(person.id, e.target.value)}
                      disabled={busy}
                    >
                      <option value="customer">Zákazník</option>
                      <option value="employee">Zaměstnanec</option>
                    </select>
                  </label>
                ) : (
                  <span className="staff-admin-label">Administrátor</span>
                )}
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
