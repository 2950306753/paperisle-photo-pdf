import { useEffect, useRef, useState } from 'react'
import type { jsPDF as JsPDFInstance } from 'jspdf'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Download,
  FileImage,
  FileText,
  GripVertical,
  ImagePlus,
  Layers3,
  LoaderCircle,
  LockKeyhole,
  Maximize2,
  Plus,
  RotateCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import './App.css'

type PageSize = 'a4' | 'letter' | 'original'
type Orientation = 'auto' | 'portrait' | 'landscape'
type FitMode = 'contain' | 'cover'
type MarginSize = 'none' | 'small' | 'large'

type Photo = {
  id: string
  file: File
  url: string
  width: number
  height: number
  rotation: number
}

type ToastState = { type: 'success' | 'error'; message: string } | null

const MAX_FILES = 100
const MAX_FILE_SIZE = 30 * 1024 * 1024
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const formatBytes = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const loadPhoto = (file: File): Promise<Photo> => {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      resolve({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        url,
        width: image.naturalWidth,
        height: image.naturalHeight,
        rotation: 0,
      })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`无法读取 ${file.name}`))
    }
    image.src = url
  })
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

function App() {
  const [photos, setPhotos] = useState<Photo[]>([])
  const photosRef = useRef<Photo[]>([])
  const [pageSize, setPageSize] = useState<PageSize>('a4')
  const [orientation, setOrientation] = useState<Orientation>('auto')
  const [fitMode, setFitMode] = useState<FitMode>('contain')
  const [margin, setMargin] = useState<MarginSize>('small')
  const [quality, setQuality] = useState(86)
  const [fileName, setFileName] = useState('我的照片集')
  const [dragging, setDragging] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [toast, setToast] = useState<ToastState>(null)
  const [adding, setAdding] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    photosRef.current = photos
  }, [photos])

  useEffect(() => {
    return () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url))
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreviewId(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const addFiles = async (incoming: File[]) => {
    if (exporting || adding) return
    const remaining = MAX_FILES - photosRef.current.length
    if (remaining <= 0) {
      setToast({ type: 'error', message: `一次最多处理 ${MAX_FILES} 张照片` })
      return
    }

    const candidates = incoming.slice(0, remaining)
    const valid = candidates.filter((file) => {
      if (!ACCEPTED_TYPES.includes(file.type)) return false
      return file.size <= MAX_FILE_SIZE
    })
    const rejectedCount = candidates.length - valid.length
    if (incoming.length > remaining || rejectedCount > 0) {
      setToast({ type: 'error', message: '已跳过不支持的文件；仅接受 JPG、PNG、WebP，单张不超过 30 MB' })
    }
    if (!valid.length) return

    setAdding(true)
    const loaded: Photo[] = []
    for (const file of valid) {
      try {
        loaded.push(await loadPhoto(file))
      } catch {
        setToast({ type: 'error', message: `${file.name} 无法读取，已跳过` })
      }
    }
    setPhotos((current) => [...current, ...loaded])
    setAdding(false)
  }

  const removePhoto = (id: string) => {
    setPhotos((current) => {
      const target = current.find((photo) => photo.id === id)
      if (target) URL.revokeObjectURL(target.url)
      return current.filter((photo) => photo.id !== id)
    })
    if (previewId === id) setPreviewId(null)
  }

  const clearPhotos = () => {
    photos.forEach((photo) => URL.revokeObjectURL(photo.url))
    setPhotos([])
    setPreviewId(null)
  }

  const rotatePhoto = (id: string) => {
    setPhotos((current) => current.map((photo) => (
      photo.id === id ? { ...photo, rotation: (photo.rotation + 90) % 360 } : photo
    )))
  }

  const movePhoto = (id: string, direction: -1 | 1) => {
    setPhotos((current) => {
      const index = current.findIndex((photo) => photo.id === id)
      const nextIndex = index + direction
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current
      const next = [...current]
      ;[next[index], next[nextIndex]] = [next[nextIndex], next[index]]
      return next
    })
  }

  const dropPhoto = (targetId: string) => {
    if (!dragId || dragId === targetId) return
    setPhotos((current) => {
      const from = current.findIndex((photo) => photo.id === dragId)
      const to = current.findIndex((photo) => photo.id === targetId)
      if (from < 0 || to < 0) return current
      const next = [...current]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
    setDragId(null)
  }

  const renderPhoto = async (photo: Photo) => {
    const image = new Image()
    image.src = photo.url
    await image.decode()
    const quarterTurns = photo.rotation % 180 !== 0
    const sourceWidth = quarterTurns ? image.naturalHeight : image.naturalWidth
    const sourceHeight = quarterTurns ? image.naturalWidth : image.naturalHeight
    const scale = Math.min(1, 3200 / Math.max(sourceWidth, sourceHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(sourceWidth * scale))
    canvas.height = Math.max(1, Math.round(sourceHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法创建图片画布')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.translate(canvas.width / 2, canvas.height / 2)
    context.rotate((photo.rotation * Math.PI) / 180)
    const drawScale = Math.min(
      1,
      3200 / Math.max(image.naturalWidth, image.naturalHeight),
    )
    context.drawImage(
      image,
      (-image.naturalWidth * drawScale) / 2,
      (-image.naturalHeight * drawScale) / 2,
      image.naturalWidth * drawScale,
      image.naturalHeight * drawScale,
    )
    return { data: canvas.toDataURL('image/jpeg', quality / 100), width: sourceWidth, height: sourceHeight }
  }

  const exportPdf = async () => {
    if (!photos.length || exporting) return
    setExporting(true)
    setProgress(0)
    try {
      const { jsPDF } = await import('jspdf')
      let doc: JsPDFInstance | null = null
      for (let index = 0; index < photos.length; index += 1) {
        const photo = photos[index]
        const rendered = await renderPhoto(photo)
        let pageWidth = 595.28
        let pageHeight = 841.89
        if (pageSize === 'letter') [pageWidth, pageHeight] = [612, 792]
        if (pageSize === 'original') {
          pageWidth = (rendered.width * 72) / 96
          pageHeight = (rendered.height * 72) / 96
        } else {
          const landscape = orientation === 'landscape'
            || (orientation === 'auto' && rendered.width > rendered.height)
          if (landscape) [pageWidth, pageHeight] = [pageHeight, pageWidth]
        }

        if (!doc) doc = new jsPDF({ orientation: pageWidth > pageHeight ? 'landscape' : 'portrait', unit: 'pt', format: [pageWidth, pageHeight], compress: true })
        else doc.addPage([pageWidth, pageHeight], pageWidth > pageHeight ? 'landscape' : 'portrait')

        const marginPt = margin === 'none' ? 0 : margin === 'small' ? 24 : 48
        const availableWidth = Math.max(1, pageWidth - marginPt * 2)
        const availableHeight = Math.max(1, pageHeight - marginPt * 2)
        const ratio = fitMode === 'contain'
          ? Math.min(availableWidth / rendered.width, availableHeight / rendered.height)
          : Math.max(availableWidth / rendered.width, availableHeight / rendered.height)
        const width = rendered.width * ratio
        const height = rendered.height * ratio
        doc.addImage(rendered.data, 'JPEG', (pageWidth - width) / 2, (pageHeight - height) / 2, width, height, undefined, 'FAST')
        setProgress(Math.round(((index + 1) / photos.length) * 100))
        await nextFrame()
      }
      const safeName = fileName.trim().replace(/[\\/:*?"<>|]/g, '-') || '我的照片集'
      doc?.save(`${safeName}.pdf`)
      setToast({ type: 'success', message: `PDF 已生成，共 ${photos.length} 页` })
    } catch (error) {
      setToast({ type: 'error', message: error instanceof Error ? `导出失败：${error.message}` : '导出失败，请减少照片数量后重试' })
    } finally {
      setExporting(false)
    }
  }

  const totalBytes = photos.reduce((sum, photo) => sum + photo.file.size, 0)
  const previewPhoto = photos.find((photo) => photo.id === previewId)
  const previewIndex = previewPhoto ? photos.findIndex((photo) => photo.id === previewPhoto.id) : -1

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="纸屿首页">
          <span className="brand-mark"><Layers3 size={23} strokeWidth={1.8} /></span>
          <span>纸屿</span>
          <span className="brand-en">PAPERISLE</span>
        </a>
        <div className="header-note"><LockKeyhole size={15} /> 本地处理，照片不会上传</div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="eyebrow"><span /> PHOTO TO PDF, MADE SIMPLE</div>
          <h1>把照片，装进一份 PDF。</h1>
          <p>批量转换、自由排序、按需排版。无需注册，没有水印，<br className="desktop-break" />你的照片始终只属于你。</p>
          <div className="hero-points">
            <span><Check size={14} /> 完全免费</span>
            <span><Check size={14} /> 不上传服务器</span>
            <span><Check size={14} /> 支持 100 张照片</span>
          </div>
        </section>

        <section className="workspace" aria-label="照片转 PDF 工作区">
          <div className="workspace-main">
            <div className="panel-heading">
              <div>
                <span className="step-number">01</span>
                <div><h2>添加照片</h2><p>{photos.length ? `已选择 ${photos.length} 张，共 ${formatBytes(totalBytes)}` : '按你想要的顺序，整理每一页'}</p></div>
              </div>
              {photos.length > 0 && (
                <button className="text-button danger-text" onClick={clearPhotos} disabled={exporting}><Trash2 size={15} /> 清空</button>
              )}
            </div>

            <input
              ref={fileInputRef}
              className="visually-hidden"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(event) => {
                void addFiles(Array.from(event.target.files || []))
                event.target.value = ''
              }}
            />

            {photos.length === 0 ? (
              <button
                className={`dropzone ${dragging ? 'is-dragging' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
                onDragOver={(event) => event.preventDefault()}
                onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false) }}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragging(false)
                  void addFiles(Array.from(event.dataTransfer.files))
                }}
              >
                <span className="upload-illustration">
                  <span className="paper paper-back" />
                  <span className="paper paper-front"><FileImage size={31} strokeWidth={1.5} /></span>
                  <span className="upload-badge"><Plus size={18} strokeWidth={2.5} /></span>
                </span>
                <strong>{adding ? '正在读取照片…' : '把照片拖到这里'}</strong>
                <span>或 <u>从设备中选择</u></span>
                <small>JPG、PNG、WebP · 单张最大 30 MB</small>
              </button>
            ) : (
              <>
                <div
                  className={`compact-dropzone ${dragging ? 'is-dragging' : ''}`}
                  onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
                  onDragOver={(event) => event.preventDefault()}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => { event.preventDefault(); setDragging(false); void addFiles(Array.from(event.dataTransfer.files)) }}
                >
                  <button onClick={() => fileInputRef.current?.click()} disabled={adding || exporting}>
                    {adding ? <LoaderCircle className="spin" size={18} /> : <ImagePlus size={18} />}
                    {adding ? '正在读取…' : '继续添加照片'}
                  </button>
                  <span>拖拽照片可排序，点击缩略图可预览</span>
                </div>
                <div className="photo-grid">
                  {photos.map((photo, index) => (
                    <article
                      key={photo.id}
                      className={`photo-card ${dragId === photo.id ? 'is-dragged' : ''}`}
                      draggable={!exporting}
                      onDragStart={() => setDragId(photo.id)}
                      onDragEnd={() => setDragId(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => { event.stopPropagation(); dropPhoto(photo.id) }}
                    >
                      <button className="thumbnail" onClick={() => setPreviewId(photo.id)} aria-label={`预览第 ${index + 1} 页：${photo.file.name}`}>
                        <img src={photo.url} alt={photo.file.name} style={{ transform: `rotate(${photo.rotation}deg)` }} />
                        <span className="preview-icon"><Maximize2 size={16} /></span>
                      </button>
                      <span className="page-badge">{String(index + 1).padStart(2, '0')}</span>
                      <span className="drag-handle" title="拖拽排序"><GripVertical size={16} /></span>
                      <div className="photo-actions">
                        <button onClick={() => rotatePhoto(photo.id)} title="顺时针旋转 90°" aria-label="旋转照片"><RotateCw size={15} /></button>
                        <button onClick={() => removePhoto(photo.id)} title="移除照片" aria-label="移除照片"><X size={16} /></button>
                      </div>
                      <div className="photo-meta"><span title={photo.file.name}>{photo.file.name}</span><small>{formatBytes(photo.file.size)}</small></div>
                    </article>
                  ))}
                  <button className="add-photo-card" onClick={() => fileInputRef.current?.click()} disabled={adding || exporting}>
                    <Plus size={24} /><span>添加照片</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <aside className="settings-panel">
            <div className="panel-heading settings-heading">
              <div><span className="step-number">02</span><div><h2>导出设置</h2><p>让每一页都恰到好处</p></div></div>
              <Settings2 size={19} />
            </div>

            <div className="setting-group">
              <label htmlFor="page-size">纸张大小</label>
              <div className="select-wrap"><select id="page-size" value={pageSize} onChange={(event) => setPageSize(event.target.value as PageSize)} disabled={exporting}><option value="a4">A4（210 × 297 mm）</option><option value="letter">Letter（216 × 279 mm）</option><option value="original">匹配照片尺寸</option></select><ChevronDown size={16} /></div>
            </div>

            {pageSize !== 'original' && (
              <div className="setting-group">
                <label>页面方向</label>
                <div className="segmented three-columns">
                  {([['auto', '自动'], ['portrait', '纵向'], ['landscape', '横向']] as const).map(([value, label]) => <button key={value} className={orientation === value ? 'active' : ''} onClick={() => setOrientation(value)} disabled={exporting}>{label}</button>)}
                </div>
              </div>
            )}

            <div className="setting-group">
              <label>照片适应方式</label>
              <div className="segmented">
                <button className={fitMode === 'contain' ? 'active' : ''} onClick={() => setFitMode('contain')} disabled={exporting}>完整显示</button>
                <button className={fitMode === 'cover' ? 'active' : ''} onClick={() => setFitMode('cover')} disabled={exporting}>填满页面</button>
              </div>
              <p className="field-hint">{fitMode === 'contain' ? '保留整张照片，空白处填充为白色' : '裁切部分边缘，让照片铺满页面'}</p>
            </div>

            <div className="setting-group">
              <label>页面边距</label>
              <div className="margin-options">
                {([['none', '无边距'], ['small', '适中'], ['large', '宽边距']] as const).map(([value, label]) => (
                  <button key={value} className={margin === value ? 'active' : ''} onClick={() => setMargin(value)} disabled={exporting}><span className={`margin-icon margin-${value}`} /><span>{label}</span></button>
                ))}
              </div>
            </div>

            <div className="setting-group quality-group">
              <div className="label-row"><label htmlFor="quality">图片质量</label><strong>{quality}%</strong></div>
              <input id="quality" type="range" min="40" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} disabled={exporting} style={{ '--range-progress': `${(quality - 40) / 60 * 100}%` } as React.CSSProperties} />
              <div className="range-labels"><span>文件更小</span><span>画质更高</span></div>
            </div>

            <div className="setting-group">
              <label htmlFor="file-name">文件名称</label>
              <div className="filename-input"><input id="file-name" value={fileName} onChange={(event) => setFileName(event.target.value)} maxLength={80} disabled={exporting} /><span>.pdf</span></div>
            </div>

            <button className="export-button" onClick={() => void exportPdf()} disabled={!photos.length || exporting || adding}>
              {exporting ? <LoaderCircle className="spin" size={20} /> : <Download size={20} />}
              <span>{exporting ? `正在生成 ${progress}%` : '生成并下载 PDF'}</span>
              {!exporting && <ArrowRight size={18} />}
            </button>
            {exporting && <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>}
            <p className="export-note"><ShieldCheck size={14} /> 文件仅在你的浏览器中生成</p>
          </aside>
        </section>

        <section className="benefits" aria-label="产品特点">
          <article><span><Zap size={21} /></span><div><h3>快速，不必等待上传</h3><p>无需网络传输，照片在本地直接转换，导入后即可导出。</p></div></article>
          <article><span><LockKeyhole size={21} /></span><div><h3>私密，从始至终</h3><p>不经过服务器，不保存副本。关闭页面，照片随即清除。</p></div></article>
          <article><span><Sparkles size={21} /></span><div><h3>干净，只留下内容</h3><p>没有水印，没有页数限制，也没有隐藏的付费门槛。</p></div></article>
        </section>
      </main>

      <footer><span className="footer-brand"><Layers3 size={16} /> 纸屿</span><span>让简单的工具，认真做好一件事。</span><span>LOCAL · FREE · PRIVATE</span></footer>

      {previewPhoto && (
        <div className="preview-backdrop" role="dialog" aria-modal="true" aria-label="照片预览" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewId(null) }}>
          <div className="preview-dialog">
            <div className="preview-topbar"><div><span>第 {previewIndex + 1} 页</span><strong>{previewPhoto.file.name}</strong></div><button onClick={() => setPreviewId(null)} aria-label="关闭预览"><X size={20} /></button></div>
            <div className="preview-canvas"><img src={previewPhoto.url} alt={previewPhoto.file.name} style={{ transform: `rotate(${previewPhoto.rotation}deg)` }} /></div>
            <div className="preview-toolbar">
              <div><button onClick={() => movePhoto(previewPhoto.id, -1)} disabled={previewIndex === 0}><ArrowLeft size={16} /> 前移</button><button onClick={() => movePhoto(previewPhoto.id, 1)} disabled={previewIndex === photos.length - 1}>后移 <ArrowRight size={16} /></button></div>
              <button onClick={() => rotatePhoto(previewPhoto.id)}><RotateCw size={16} /> 旋转</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`toast ${toast.type}`} role="status">{toast.type === 'success' ? <Check size={18} /> : <FileText size={18} />}<span>{toast.message}</span><button onClick={() => setToast(null)} aria-label="关闭提示"><X size={15} /></button></div>}
    </div>
  )
}

export default App
