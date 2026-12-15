import { useEffect, useMemo, useRef } from 'react'

function Previews({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  const urls = useMemo(() => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')), [files])
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls])
  return (
    <div className="thumbs">
      {files.map((f, i) => (
        <figure key={`${f.name}-${i}`}>
          {urls[i] && <img src={urls[i]} alt={f.name} />}
          <figcaption className="small">{f.name} ({Math.round(f.size / 1024)} KB)</figcaption>
          <button type="button" className="btn sm ghost" onClick={() => onRemove(i)}>Hapus</button>
        </figure>
      ))}
    </div>
  )
}

/** `files` diisi: tampilkan pratinjau (form lapor). Tanpa `files`: unggah langsung saat dipilih. */
export default function AttachmentInput({ onChange, files }: { onChange: (files: File[]) => void; files?: File[] }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="field">
      <label htmlFor="files">Lampiran / foto kendala (JPG, PNG, WEBP, PDF, TXT, LOG; maks. 5 MB per file, 10 file)</label>
      <input
        ref={input}
        id="files"
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.log"
        onChange={(e) => {
          onChange(Array.from(e.target.files ?? []))
          if (!files) e.target.value = ''
        }}
      />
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
