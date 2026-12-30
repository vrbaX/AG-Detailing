import { useLayoutEffect, useRef } from 'react'

export default function ReservationCloseDialog({ request, open, bookingLabel, busy, statusChanged, onDismiss, onConfirm }) {
  const dialogRef = useRef(null)
  const backRef = useRef(null)
  const confirmed = useRef(false)
  const cancel = request.status === 'cancelled'
  useLayoutEffect(() => {
    if (!open) return undefined
    confirmed.current = false
    const dialog = dialogRef.current
    dialog.showModal()
    backRef.current.focus()
    return () => {
      dialog.close()
      // A confirmed change can remove or disable the originating control.
      const target = !confirmed.current && request.trigger.isConnected && !request.trigger.disabled
        ? request.trigger : document.getElementById('zakazky')
      target?.focus({ preventScroll: true })
    }
  }, [open, request])
  return (
    <dialog ref={dialogRef} className="reservation-close-dialog" aria-labelledby="reservation-close-title"
      aria-describedby="reservation-close-booking reservation-close-description"
      onCancel={(event) => { event.preventDefault(); onDismiss() }}>
      <div className="reservation-close-dialog__content">
        <p className="reservation-close-dialog__eyebrow" id="reservation-close-booking">{bookingLabel}</p>
        <h2 id="reservation-close-title">{cancel ? 'Opravdu zrušit rezervaci?' : 'Opravdu uzavřít rezervaci?'}</h2>
        <p id="reservation-close-description">
          {busy ? 'Počkejte, než se přehled aktualizuje.' : statusChanged ? 'Stav rezervace se mezitím změnil. Vraťte se do přehledu a zkontrolujte ji.' :
            cancel ? 'Rezervaci označíte jako zrušenou. Najdete ji v historii zakázek.' :
            'Rezervaci označíte jako dokončenou. Najdete ji v historii zakázek.'}
        </p>
        <div className="reservation-close-dialog__actions">
          <button type="button" ref={backRef} className="account-outline-button" onClick={onDismiss}>Zpět</button>
          <button type="button" className="button-primary" disabled={busy || statusChanged} onClick={() => {
            if (confirmed.current) return
            confirmed.current = true
            onConfirm()
          }}>{cancel ? 'Ano, zrušit rezervaci' : 'Ano, uzavřít rezervaci'}</button>
        </div>
      </div>
    </dialog>
  )
}
