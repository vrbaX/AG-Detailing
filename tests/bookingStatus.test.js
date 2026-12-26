import test from 'node:test'
import assert from 'node:assert/strict'
import { nextJobAction, statusLabels } from '../src/lib/bookingStatus.js'

const employee = { id: 'a', role: 'employee' }
const admin = { id: 'b', role: 'admin' }

test('only admins get a shortcut to confirm requests', () => {
  const request = { status: 'pending', assigned_employee_id: 'a' }
  assert.equal(nextJobAction(request, admin).status, 'confirmed')
  assert.equal(nextJobAction(request, employee), undefined)
})

test('employees only get the next step for their own active jobs', () => {
  const steps = ['confirmed', 'in_progress', 'quality_check', 'ready_for_pickup', 'completed']
  for (const status of Object.keys(statusLabels)) {
    const job = { status, assigned_employee_id: 'a' }
    const index = steps.indexOf(status)
    assert.equal(nextJobAction(job, employee)?.status, index < 0 ? undefined : steps[index + 1])
    assert.equal(nextJobAction(job, { ...employee, id: 'other' }), undefined)
    assert.equal(nextJobAction(job, { ...employee, role: 'customer' }), undefined)
    assert.equal(nextJobAction({ status }, employee), undefined)
  }
})
