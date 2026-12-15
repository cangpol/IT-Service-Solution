import { Announcement } from '../api/client'

export default function Announcements({ items }: { items?: Announcement[] }) {
  return (
    <>
      {items?.map((a) => (
        <div key={a.id} className={`alert ${a.severity === 'critical' ? 'error' : ''}`} role="status">
          <b>{a.title}</b>
          <div className="small">{a.message}</div>
        </div>
      ))}
    </>
  )
}
