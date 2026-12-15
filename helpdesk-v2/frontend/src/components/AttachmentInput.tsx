export default function AttachmentInput({ onChange }: { onChange: (files: File[]) => void }) {
  return (
    <div className="field">
      <label htmlFor="files">Lampiran (JPG, PNG, WEBP, PDF, TXT, LOG; maks. 5 MB per file)</label>
      <input id="files" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.log" onChange={(e) => onChange(Array.from(e.target.files ?? []))} />
    </div>
  )
}
