import { normalizeDocument } from '../contract/encode.js'
import { action, element, notice, rowOf } from './elements.js'

function archiveName(title) {
  const clean = title.normalize('NFC').replace(/[<>:"/\\|?*]/g, '-').replace(/[. ]+$/, '')
  return (clean.trim() || 'schema-fence') + '.json'
}

function saveFile(name, text) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = element('a')
  link.href = url
  link.download = name
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  }
}

export class DocumentTransfer {
  constructor(workspace) {
    this.workspace = workspace
    this.root = element('div', 'transfer')
    this.message = element('div')
    this.save = action('下载已审查配置', () => this.download())
    this.copy = action('复制配置文本', () => this.copyText())
    this.root.append(rowOf(this.save, this.copy), this.message)
    this.revision = null
  }

  notify(text, problem = false) {
    this.message.replaceChildren(notice(text, problem))
  }

  prepare() {
    if (!this.workspace.current()) {
      this.notify('下载或复制前须审查当前文档。', true)
      return null
    }
    const result = normalizeDocument(this.workspace.text)
    if (!result.ok) {
      this.notify('当前文档无法输出。', true)
      return null
    }
    return result
  }

  download() {
    const result = this.prepare()
    if (!result) return
    try {
      saveFile(archiveName(result.model.title), result.text)
      this.notify('已向浏览器提交配置下载。')
    } catch {
      this.notify('该浏览器未能启动配置下载。', true)
    }
  }

  async copyText() {
    const result = this.prepare()
    if (!result) return
    const revision = this.workspace.revision
    try {
      await navigator.clipboard.writeText(result.text)
      if (revision === this.workspace.revision) this.notify('已复制当前配置。')
    } catch {
      if (revision === this.workspace.revision) {
        this.notify('浏览器未允许写入剪贴板，可从原文选中并复制。', true)
      }
    }
  }

  refresh() {
    if (this.revision !== this.workspace.revision) this.message.replaceChildren()
    this.revision = this.workspace.revision
    const ready = this.workspace.current()
    this.save.disabled = !ready
    this.copy.disabled = !ready || !navigator.clipboard
  }
}
