import { AlertTriangle, Info, Megaphone } from 'lucide-react'
import { Announcement } from '../api/client'

const ICONS = { critical: AlertTriangle, warning: Megaphone, info: Info } as const

export default function Announcements({ items }: { items?: Announcement[] }) {
  return (
    <>
      {items?.map((a) => {
        const Icon = ICONS[a.severity as keyof typeof ICONS] ?? Info
        return (
          <div key={a.id} className={`notice sev-${a.severity}`} role="status">
            <Icon size={20} aria-hidden />
            <div><b>{a.title}</b><div className="small">{a.message}</div></div>
          </div>
        )
      })}
    </>
  )
}
