export const statusLabels = {
  pending: 'Čeká na potvrzení',
  confirmed: 'Termín potvrzen',
  in_progress: 'Práce probíhá',
  quality_check: 'Závěrečná kontrola',
  ready_for_pickup: 'Připraveno k vyzvednutí',
  completed: 'Dokončeno',
  cancelled: 'Zrušeno',
  rescheduled: 'Změna termínu',
}

// Match staff_update_booking_status. Employees can only advance their own work.
const employeeActions = {
  confirmed: { status: 'in_progress', label: 'Zahájit práci' },
  in_progress: { status: 'quality_check', label: 'Zahájit kontrolu' },
  quality_check: { status: 'ready_for_pickup', label: 'Připravit k vyzvednutí' },
  ready_for_pickup: { status: 'completed', label: 'Dokončit zakázku' },
}

export function nextJobAction(booking, profile) {
  if (profile.role === 'admin' && booking.status === 'pending') {
    return { status: 'confirmed', label: 'Potvrdit termín' }
  }
  if (profile.role === 'employee' && booking.assigned_employee_id === profile.id) {
    return employeeActions[booking.status]
  }
}
