import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiFetch, CountRow, KpiReport, PRIORITY_LABELS, STATUS_LABELS, TYPE_LABELS } from '../api/client'

const daysAgo = (n: number) => new Date(Date.now() + 7 * 3600e3 - n * 86400e3).toISOString().slice(0, 10)

function Breakdown({ title, rows, labels }: { title: string; rows: CountRow[]; labels?: Record<string, string> }) {
  const max = Math.max(1, ...rows.map((r) => r.total))
  return (
    <div className="card">
      <h2>{title}</h2>
      {rows.length === 0 && <p className="muted">Tidak ada data.</p>}
      {rows.map((r) => (
        <div key={r.label} className="barrow">
          <span>{labels?.[r.label] ?? r.label}</span>
          <progress max={max} value={r.total} />
          <b>{r.total}</b>
        </div>
      ))}
    </div>
  )
}

export default function ReportsPage() {
  const [from, setFrom] = useState(() => daysAgo(30))
  const [to, setTo] = useState(() => daysAgo(0))
  const qs = new URLSearchParams(Object.entries({ from, to }).filter(([, v]) => v))
  const { data, error } = useQuery<KpiReport>({
    queryKey: ['kpi', qs.toString()],
    queryFn: () => apiFetch(`/api/reports/kpi?${qs}`),
  })

  const hours = (v?: number | null) => (v == null ? '-' : `${v} jam`)
  const pct = (v?: number | null) => (v == null ? '-' : `${v}%`)
  const stats: Array<[string, string]> = data
    ? [
        [String(data.total), 'Tiket masuk (non-spam)'],
        [`${data.resolved} / ${data.closed}`, 'Diperbaiki / Ditutup'],
        [`${data.active_backlog} (${data.active_breached} lewat SLA)`, 'Backlog aktif saat ini'],
        [hours(data.mtta_hours), 'MTTA (rata-rata respons awal)'],
        [hours(data.mttr_hours), 'MTTR bersih (tanpa waktu jeda)'],
        [`${pct(data.sla_response)} / ${pct(data.sla_resolution)}`, 'SLA respons / penyelesaian'],
        [`${pct(data.reopen_rate)} (${data.reopen_count})`, 'Tingkat dibuka kembali'],
        [data.csat_avg == null ? '-' : `${data.csat_avg} / 5`, `CSAT (${data.csat_count} penilaian)`],
        [pct(data.kb_helpful_rate), `Efektivitas artikel (${data.kb_votes} suara)`],
      ]
    : []

  return (
    <div>
      <div className="row between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ margin: 0 }}>Laporan KPI Layanan &amp; Infrastruktur IT</h1>
          <p className="small muted" style={{ margin: 0 }}>Periode {from} s.d. {to}</p>
        </div>
        <div className="row no-print">
          <input type="date" aria-label="Dari" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" aria-label="Sampai" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          <a className="btn sm ghost" href={`/api/reports/export?${qs}`}>Ekspor CSV</a>
          <button className="btn sm ghost" onClick={() => window.print()}>Cetak Laporan KPI</button>
        </div>
      </div>
      {error && <div className="alert error" role="alert">{error.message}</div>}

      <div className="grid g3" style={{ marginBottom: 16 }}>
        {stats.map(([value, label]) => <div key={label} className="stat"><b>{value}</b><span>{label}</span></div>)}
      </div>

      {data && (
        <>
          <div className="card">
            <h2>Kinerja Tim IT (periode terpilih)</h2>
            <table>
              <thead><tr><th>Teknisi</th><th>Tiket aktif</th><th>Diselesaikan</th><th>Kepatuhan SLA</th><th>Rata-rata MTTR</th></tr></thead>
              <tbody>
                {data.technicians.map((t) => (
                  <tr key={t.name}>
                    <td><b>{t.name}</b></td>
                    <td>{t.active}</td>
                    <td>{t.resolved}</td>
                    <td>{t.resolved ? `${Math.round((t.sla_met / t.resolved) * 1000) / 10}%` : '-'}</td>
                    <td>{hours(t.mttr_hours)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid g2">
            <Breakdown title="Per status" rows={data.by_status} labels={STATUS_LABELS} />
            <Breakdown title="Per kategori" rows={data.by_category} />
            <Breakdown title="Hotspot lokasi kampus" rows={data.by_location} />
            <Breakdown title="Aset IT paling bermasalah" rows={data.by_asset} />
            <Breakdown title="Jenis tiket" rows={data.by_type} labels={TYPE_LABELS} />
            <Breakdown title="Jenis pelapor" rows={data.by_reporter} labels={{ dosen: 'Dosen', umum: 'Umum' }} />
            <Breakdown title="Per prioritas" rows={data.by_priority} labels={PRIORITY_LABELS} />
          </div>
        </>
      )}
    </div>
  )
}
