// Pop-up pengganti window.confirm/prompt, memakai <dialog> bawaan (fokus terkunci, Esc menutup).
// Teks selalu dipasang lewat textContent agar data pengguna tidak pernah dibaca sebagai HTML.

type Tone = 'success' | 'ask' | 'danger'
const ICONS: Record<Tone, string> = { success: '✓', ask: '?', danger: '!' }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

/** Menutup dengan tombol utama menghasilkan 'ok'; Batal/Esc menghasilkan ''. */
function open(tone: Tone, title: string, message: string, okLabel: string, cancelLabel?: string, input?: HTMLInputElement) {
  const dialog = el('dialog', `popup ${tone}`)
  const form = el('form')
  form.method = 'dialog'
  const icon = el('span', 'popup-icon', ICONS[tone])
  icon.setAttribute('aria-hidden', 'true')
  const heading = el('h2', '', title)
  heading.id = `popup-${Math.random().toString(36).slice(2)}`
  dialog.setAttribute('aria-labelledby', heading.id)
  const actions = el('div', 'popup-actions')
  const ok = el('button', tone === 'danger' ? 'btn danger' : 'btn', okLabel)
  ok.value = 'ok'
  actions.append(ok)
  if (cancelLabel) {
    const cancel = el('button', 'btn ghost', cancelLabel)
    cancel.type = 'button'
    cancel.onclick = () => dialog.close('')
    actions.prepend(cancel)
  }
  form.append(icon, heading, el('p', '', message))
  if (input) {
    input.setAttribute('aria-label', message)
    form.append(input)
  }
  form.append(actions)
  dialog.append(form)
  document.body.append(dialog)
  const closed = new Promise<string>((resolve) =>
    dialog.addEventListener('close', () => {
      dialog.remove()
      resolve(dialog.returnValue)
    }),
  )
  dialog.showModal()
  // Tindakan berbahaya: fokus awal di Batal agar Enter tidak langsung menghapus.
  if (input) input.focus()
  else if (tone === 'danger') actions.querySelector('button')?.focus()
  return { dialog, closed }
}

export async function confirmDialog(title: string, message: string, okLabel = 'Ya, lanjutkan', danger = false) {
  return (await open(danger ? 'danger' : 'ask', title, message, okLabel, 'Batal').closed) === 'ok'
}

export const confirmDelete = (what: string, note = 'Tindakan ini tidak dapat dibatalkan.') =>
  confirmDialog('Hapus data?', `${what}. ${note}`, 'Ya, hapus', true)

/** Pengganti window.prompt: null bila dibatalkan. */
export async function promptDialog(title: string, message: string, value = '') {
  const input = el('input')
  input.type = 'text'
  input.value = value
  return (await open('ask', title, message, 'Simpan', 'Batal', input).closed) === 'ok' ? input.value : null
}

export function successDialog(message: string) {
  document.querySelectorAll<HTMLDialogElement>('dialog.popup.success').forEach((d) => d.close())
  const { dialog } = open('success', 'Berhasil', message, 'OK')
  setTimeout(() => dialog.open && dialog.close(), 2500)
}
