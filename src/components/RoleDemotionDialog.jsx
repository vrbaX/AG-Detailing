import { useLayoutEffect, useRef } from 'react'

export default function RoleDemotionDialog({ request, open, busy, stale, onDismiss, onConfirm }) {
  const dialogRef = useRef(null)
  const backRef = useRef(null)
  const accepted = useRef(false)
  useLayoutEffect(() => {
    if (!open) return undefined
    accepted.current = false
    const dialog = dialogRef.current
    dialog.showModal()
    backRef.current.focus()
    return () => {
      dialog.close()
      const origin = request.trigger
      const target = origin.isConnected && !origin.disabled && !accepted.current
        ? origin : document.getElementById('tym-a-opravneni')
      target?.focus({ preventScroll: true })
    }
  }, [open, request])
  return (
    <dialog ref={dialogRef} className="reservation-close-dialog" aria-labelledby="demote-title"
      aria-describedby="demote-account demote-info"
      onCancel={event => { event.preventDefault(); onDismiss() }}>
      <div className="reservation-close-dialog__content">
        <p className="reservation-close-dialog__eyebrow" id="demote-account">{request.person.full_name || request.person.email || 'Zaměstnanec'}</p>
        <h2 id="demote-title">Změnit roli na zákazníka?</h2>
        <p id="demote-info">{stale ? 'Přiřazení zakázek nebo role účtu se mezitím změnily. Vraťte se zpět a zkontrolujte přehled.' :
          <>Počet otevřených zakázek: <strong>{request.jobs.length}</strong>. Zaměstnanec ztratí přístup do dílny. Otevřené zakázky se vrátí do správy administrátora. Potvrzené si může převzít jiný zaměstnanec. Termíny, stav i historie zůstanou zachované.</>}</p>
        <div className="reservation-close-dialog__actions">
          <button type="button" ref={backRef} className="account-outline-button" onClick={onDismiss}>Zpět</button>
          <button type="button" className="button-primary" disabled={busy || stale} onClick={() => {
            if (accepted.current) return
            accepted.current = true
            onConfirm()
          }}>Předat zakázky a změnit roli</button>
        </div>
      </div>
    </dialog>
  )
}
