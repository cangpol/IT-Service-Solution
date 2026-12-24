import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Trash2, UploadCloud } from 'lucide-react'

function Previews({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  const urls = useMemo(() => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')), [files])
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls])
  return (
    <div className="thumbs">
      {files.map((f, i) => (
        <figure key={`${f.name}-${i}`}>
          {urls[i] && <img src={urls[i]} alt={f.name} />}
          {!urls[i] && <FileText size={28} aria-hidden />}
          <figcaption className="small">{f.name} ({Math.round(f.size / 1024)} KB)</figcaption>
          <button type="button" className="btn sm ghost" aria-label={`Hapus ${f.name}`} onClick={() => onRemove(i)}><Trash2 size={14} aria-hidden />Hapus</button>
        </figure>
      ))}
    </div>
  )
}

/** `files` diisi: tampilkan pratinjau (form lapor). Tanpa `files`: unggah langsung saat dipilih. */
export default function AttachmentInput({ onChange, files }: { onChange: (files: File[]) => void; files?: File[] }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const pick = (list: FileList | null) => onChange(Array.from(list ?? []))
  return (
    <div className="field">
      <span className="lbl" id="files-label">Lampiran / foto kendala</span>
      <label
        className={`drop${over ? ' over' : ''}`}
        htmlFor="files"
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files) }}
      >
        <UploadCloud size={26} aria-hidden />
        <b>Pilih file atau seret ke sini</b>
        <span className="small muted">JPG, PNG, WEBP, PDF, TXT, LOG · maks. 5 MB per file, 10 file</span>
        <input
          ref={input}
          id="files"
          type="file"
          multiple
          aria-labelledby="files-label"
          accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.log"
          onChange={(e) => {
            pick(e.target.files)
            if (!files) e.target.value = ''
          }}
        />
      </label>
      {files && files.length > 0 && (
        <Previews
          files={files}
          onRemove={(i) => {
            onChange(files.filter((_, n) => n !== i))
            if (input.current) input.current.value = ''
          }}
        />
      )}
    </div>
  )
}
