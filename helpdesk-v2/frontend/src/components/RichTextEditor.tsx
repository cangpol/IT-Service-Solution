import { promptDialog } from '../dialog'
import { useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import {
  Bold, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, LucideIcon, Quote, Redo2, Underline, Undo2,
} from 'lucide-react'
import { apiUpload } from '../api/client'

/** Editor isi blog. `value` hanya dibaca saat mount: beri `key` baru untuk memuat artikel lain. */
export default function RichTextEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  const editor = useEditor({
    extensions: [StarterKit.configure({ link: { openOnClick: false } }), Image],
    content: value,
    editorProps: { attributes: { class: 'post-body rte-body', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Isi artikel' } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
  })

  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive('bold'), italic: e?.isActive('italic'), underline: e?.isActive('underline'),
      h2: e?.isActive('heading', { level: 2 }), h3: e?.isActive('heading', { level: 3 }),
      bullet: e?.isActive('bulletList'), ordered: e?.isActive('orderedList'), quote: e?.isActive('blockquote'), link: e?.isActive('link'),
    }),
  })

  if (!editor) return null
  const chain = () => editor.chain().focus()

  const setLink = async () => {
    const url = await promptDialog('Tautan', 'Alamat tautan (kosongkan untuk menghapus)', editor.getAttributes('link').href ?? 'https://')
    if (url === null) return
    if (url.trim() === '') chain().unsetLink().run()
    else chain().extendMarkRange('link').setLink({ href: url.trim() }).run()
  }

  const insertImage = async (file: File | undefined) => {
    if (!file) return
    setError('')
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const { url } = await apiUpload<{ url: string }>('/api/admin/media', form)
      const alt = (await promptDialog('Keterangan gambar', 'Keterangan singkat (dibacakan untuk pembaca tunanetra)')) ?? ''
      chain().setImage({ src: url, alt }).run()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const buttons: Array<[string, LucideIcon, () => void, boolean | undefined]> = [
    ['Tebal', Bold, () => chain().toggleBold().run(), active?.bold],
    ['Miring', Italic, () => chain().toggleItalic().run(), active?.italic],
    ['Garis bawah', Underline, () => chain().toggleUnderline().run(), active?.underline],
    ['Judul bagian', Heading2, () => chain().toggleHeading({ level: 2 }).run(), active?.h2],
    ['Subjudul', Heading3, () => chain().toggleHeading({ level: 3 }).run(), active?.h3],
    ['Daftar poin', List, () => chain().toggleBulletList().run(), active?.bullet],
    ['Daftar nomor', ListOrdered, () => chain().toggleOrderedList().run(), active?.ordered],
    ['Kutipan', Quote, () => chain().toggleBlockquote().run(), active?.quote],
    ['Tautan', Link2, setLink, active?.link],
    ['Sisipkan gambar', ImagePlus, () => fileInput.current?.click(), undefined],
    ['Urungkan', Undo2, () => chain().undo().run(), undefined],
    ['Ulangi', Redo2, () => chain().redo().run(), undefined],
  ]

  return (
    <div className="rte">
      <div className="rte-bar" role="toolbar" aria-label="Format isi artikel">
        {buttons.map(([label, Icon, action, on]) => (
          <button key={label} type="button" title={label} aria-label={label} aria-pressed={on} className={on ? 'on' : ''} disabled={uploading} onClick={action}>
            <Icon size={18} aria-hidden />
          </button>
        ))}
      </div>
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => insertImage(e.target.files?.[0])} />
      <EditorContent editor={editor} />
      {uploading && <p className="small muted" role="status">Mengunggah gambar...</p>}
      {error && <div className="alert error" role="alert">{error}</div>}
    </div>
  )
}
