import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiFetch, KpiReport } from '../api/client'

export default function ReportsPage() {
  const [days, setDays] = useState(30)
  const { data } = useQuery<KpiReport>({
    queryKey: ['kpi', days],
    queryFn: () => apiFetch<KpiReport>(`/api/reports/kpi?days=${days}`),
  })

  return (
    <div>
      <div className="row between" style={{ marginBottom: 14 }}>
        <h1 style={{ margin: 0 }}>Laporan KPI Layanan &amp; Infrastruktur IT</h1>
        <div className="row no-print">
          <select style={{ width: 'auto' }} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>7 hari terakhir</option>
            <option value={30}>30 hari terakhir</option>
            <option value={90}>90 hari terakhir</option>
            <option value={365}>1 tahun terakhir</option>
          </select>
          <a className="btn sm ghost" href={`/api/reports/export?days=${days}`}>Ekspor CSV</a>
          <button className="btn sm ghost" onClick={() => window.print()}>Cetak Laporan KPI</button>
        </div>
      </div>

      <div className="grid g3">
        <div className="stat"><b>{data?.total ?? '-'}</b><span>Tiket masuk (non-spam)</span></div>
        <div className="stat"><b>{data?.resolved ?? '-'}</b><span>Tiket selesai diperbaiki</span></div>
        <div className="stat"><b>{data ? `${data.active_backlog} (${data.active_breached} lewat SLA)` : '-'}</b><span>Backlog aktif saat ini</span></div>
        <div className="stat"><b>{data?.mtta_hours !== null && data?.mtta_hours !== undefined ? `${data.mtta_hours} jam` : '-'}</b><span>MTTA (rata-rata respons awal)</span></div>
        <div className="stat"><b>{data?.mttr_hours !== null && data?.mttr_hours !== undefined ? `${data.mttr_hours} jam` : '-'}</b><span>MTTR bersih (tanpa waktu jeda)</span></div>
        <div className="stat"><b>{data?.csat_avg !== null && data?.csat_avg !== undefined ? `${data.csat_avg} / 5` : '-'}</b><span>CSAT rata-rata</span></div>
      </div>
    </div>
  )
}
