import { successDialog } from '../dialog'
export type Role = 'superadmin' | 'admin' | 'technician' | 'dosen' | 'tendik' | 'user'

export const ROLE_LABELS: Record<Role, string> = {
  superadmin: 'Superadmin',
  admin: 'Admin',
  technician: 'Teknisi',
  dosen: 'Dosen',
  tendik: 'Tendik',
  user: 'User',
}

export interface User {
  id: number
  username: string
  email: string
  full_name: string
  identifier?: string | null
  department?: string | null
  phone?: string | null
  role: Role
  is_active: boolean
  force_password_reset: boolean
}

export interface Announcement {
  id: number
  title: string
  message: string
  severity: 'info' | 'warning' | 'critical'
  created_at: string
}

export interface KbArticle {
  id: number
  title: string
  category: string
  excerpt: string
  author?: string | null
  created_at: string
  body?: string
  body_format?: 'text' | 'html'
  views: number
  helpful_yes: number
  helpful_no: number
  updated_at?: string
}

export interface Category {
  id: number
  name: string
  description?: string | null
}

export interface AssetOption {
  id: number
  asset_tag: string
  name: string
  location: string
}

export interface HomeData {
  announcements: Announcement[]
  articles: KbArticle[]
  categories: Category[]
  assets: AssetOption[]
}

export interface Ticket {
  submit_ip?: string | null
  device_name?: string | null
  id: number
  ticket_number: string
  title: string
  description?: string
  category_id: number
  problem_id?: number | null
  ticket_type: 'incident' | 'service_request'
  urgency: string
  approval_status: string
  approved_by?: string | null
  priority: string
  status: string
  requester_user_id?: number | null
  requester_name: string
  requester_email?: string
  reporter_type: string
  location?: string | null
  asset_id?: number | null
  assigned_to?: number | null
  response_due_at?: string | null
  resolution_due_at?: string | null
  sla_paused_at?: string | null
  sla_paused_seconds?: number
  first_response_at?: string | null
  resolved_at?: string | null
  closed_at?: string | null
  created_at: string
}

export interface TicketBundle {
  source?: { ip: string | null; device_name: string | null; device_id: string | null } | null
  ticket: Ticket
  messages: Array<{
    id: number
    sender_name: string
    sender_type: string
    body: string
    is_internal: boolean
    created_at: string
  }>
  events: Array<{
    id: number
    actor_name: string
    event: string
    detail?: string | null
    created_at: string
  }>
  attachments: Array<{
    id: number
    original_name: string
    mime: string
    size: number
  }>
  feedback?: { rating: number; comment?: string | null } | null
  sla: string
  transitions: string[]
  needs_approval: boolean
  problem?: { id: number; problem_number: string; title: string; workaround?: string | null } | null
  asset?: { id: number; asset_tag: string; name: string; location: string } | null
  staff_list?: Array<{ id: number; full_name: string }>
  problems_list?: Array<{ id: number; problem_number: string; title: string }>
}

export interface Problem {
  id: number
  problem_number: string
  title: string
  status: string
  root_cause?: string | null
  workaround?: string | null
  permanent_fix?: string | null
  created_at: string
}

export interface KpiReport {
  from: string
  to: string
  total: number
  resolved: number
  closed: number
  active_backlog: number
  active_breached: number
  mtta_hours: number | null
  mttr_hours: number | null
  sla_response: number | null
  sla_resolution: number | null
  reopen_count: number
  reopen_rate: number | null
  csat_avg: number | null
  csat_count: number
  kb_helpful_rate: number | null
  kb_votes: number
  technicians: Array<{ name: string; active: number; resolved: number; sla_met: number; mttr_hours: number | null }>
  by_status: CountRow[]
  by_category: CountRow[]
  by_location: CountRow[]
  by_asset: CountRow[]
  by_type: CountRow[]
  by_reporter: CountRow[]
  by_priority: CountRow[]
}

export interface CountRow {
  label: string
  total: number
}

export interface TicketList {
  rows: Array<{ ticket: Ticket & { suspicious: boolean }; sla: string }>
  total: number
  page: number
  per_page: number
  counts: Record<string, number>
  suspicious: number
  lecturer_open: number
}

export const SLA_LABELS: Record<string, string> = {
  ok: 'Sesuai target',
  at_risk: 'Hampir lewat',
  breached: 'Melewati SLA',
  met: 'Terpenuhi',
  paused: 'Dijeda',
  none: '-',
}

export const TYPE_LABELS: Record<string, string> = {
  incident: 'Insiden / Gangguan',
  service_request: 'Permintaan Layanan',
}

export interface LaptopRequest {
  id: number
  request_number: string
  user_id?: number | null
  requester_name: string
  requester_email: string
  requester_identifier?: string | null
  department: string
  staff_type: string
  usage_type: string
  reason: string
  current_device?: string | null
  needed_by?: string | null
  status: 'submitted' | 'verified' | 'approved' | 'rejected' | 'cancelled'
  spec_tier?: string | null
  spec_cpu?: string | null
  spec_ram?: string | null
  spec_storage?: string | null
  spec_display?: string | null
  spec_gpu?: string | null
  spec_os?: string | null
  spec_other?: string | null
  spec_budget?: number | null
  admin_note?: string | null
  reviewed_by_name?: string | null
  verified_at?: string | null
  decided_at?: string | null
  letter_number?: string | null
  verify_code?: string | null
  signer_name?: string | null
  created_at: string
}

export interface LaptopSpec {
  id: number
  name: string
  cpu: string
  ram: string
  storage: string
  display: string
  gpu?: string | null
  os: string
  other?: string | null
  budget?: number | null
  is_active: boolean
}

export interface LaptopMeta {
  statuses: Array<{ key: string; label: string }>
  staff_types: Array<{ key: string; label: string }>
  usage_types: Array<{ key: string; label: string }>
}

export const LAPTOP_STATUS_LABELS: Record<string, string> = {
  submitted: 'Diajukan',
  verified: 'Spesifikasi diverifikasi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  cancelled: 'Dibatalkan',
}

export function labelOf(list: Array<{ key: string; label: string }> | undefined, key: string): string {
  return list?.find((x) => x.key === key)?.label ?? key
}

/** Lampiran untuk pelapor tanpa login; nomor & kode harus ditambahkan sebelum file. */
export function uploadByToken(ticketNumber: string, token: string, files: File[]) {
  const form = new FormData()
  form.append('ticket_number', ticketNumber)
  form.append('token', token)
  files.forEach((f) => form.append('files', f))
  return apiUpload('/api/track/attachments', form)
}

// Bukan tambah/ubah/hapus data: login, pencarian tiket, kirim ulang kode, voting, gambar editor, awal MFA.
const SILENT = /^\/api\/(auth\/|track$|track\/resend|laptop\/track$|laptop\/resend|kb\/\d+\/vote|admin\/media|account\/mfa\/setup)/

/** Pesan pop-up setelah data berhasil ditambah, diubah, atau dihapus; null = tanpa pop-up. */
export function successMessage(path: string, method: string, body?: unknown): string | null {
  if (method === 'GET' || SILENT.test(path)) return null
  if (method === 'DELETE') return 'Data berhasil dihapus.'
  if (/\/cancel$/.test(path)) return 'Permintaan berhasil dibatalkan.'
  if (/\/reply$/.test(path)) return 'Balasan berhasil dikirim.'
  if (/\/forward$/.test(path)) return 'Email berhasil diteruskan.'
  if (/\/reset$/.test(path)) return 'Password berhasil direset.'
  if (/attachments$|signature$/.test(path)) return 'File berhasil diunggah.'
  const edit = method !== 'POST'
    || (typeof body === 'string' && /"id":\d/.test(body))
    || /(profile|letter-settings|password|sla|mfa\/(enable|disable)|action|approve|review|spam|close|reopen|problem)$/.test(path)
  return edit ? 'Perubahan berhasil disimpan.' : 'Data berhasil ditambahkan.'
}

function notify(path: string, method: string, body?: unknown) {
  const message = successMessage(path, method, body)
  if (message) successDialog(message)
}

/** Unggah multipart (FormData): jangan set Content-Type agar browser mengisi boundary. */
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  const res = await fetch(path, { method: 'POST', credentials: 'include', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request gagal (${res.status})`)
  }
  notify(path, 'POST')
  return data as T
}

/** ID acak per browser, dipakai server untuk memblokir perangkat pengirim spam. */
function deviceId(): string {
  try {
    const id = localStorage.getItem('helpdesk_device') ?? crypto.randomUUID()
    localStorage.setItem('helpdesk_device', id)
    return id
  } catch {
    return '' // penyimpanan diblokir atau konteks tidak aman: kirim tanpa ID
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-Id': deviceId(),
      ...(init?.headers ?? {}),
    },
    ...init,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request gagal (${res.status})`)
  }
  notify(path, init?.method ?? 'GET', init?.body)
  return data as T
}

export const STATUS_LABELS: Record<string, string> = {
  open: 'Sedang diproses',
  in_progress: 'Sedang ditangani',
  pending: 'Menunggu pelapor/vendor',
  review: 'Menunggu persetujuan Admin',
  resolved: 'Sudah diperbaiki',
  closed: 'Tiket selesai',
  spam: 'Ditolak (spam)',
}

export const PRIORITY_LABELS: Record<string, string> = {
  low: 'Rendah',
  medium: 'Sedang',
  high: 'Tinggi',
  critical: 'Kritis',
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
