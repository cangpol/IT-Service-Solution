import { ReactNode, useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'

/** Jendela form (<dialog> bawaan: fokus terkunci, Esc menutup). Render hanya saat terbuka; `onClose` mengosongkan state pemanggil. */
export default function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog
      ref={ref}
      className={`modal${wide ? ' wide' : ''}`}
      aria-labelledby={titleId}
      onClose={onClose}
      // Klik latar menutup; jendela lebar (editor) tidak, agar tulisan tidak hilang tak sengaja.
      onClick={(e) => !wide && e.target === ref.current && ref.current?.close()}
    >
      <div className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="modal-x" aria-label="Tutup" onClick={() => ref.current?.close()}><X size={20} aria-hidden /></button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  )
}
