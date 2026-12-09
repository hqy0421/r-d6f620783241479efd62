import { Collection } from '../catalog/collection.js'
import { reviewDocument } from '../contract/review.js'
import { compareContracts, contractCard } from '../contract/footprint.js'
import { PreviewSession } from '../preview/session.js'

function unavailable(reason) {
  return { ok: false, reason }
}

export class Workspace {
  constructor(text, vault, collection = new Collection()) {
    this.text = text
    this.vault = vault
    this.collection = collection
    this.revision = 0
    this.reviewedAt = null
    this.review = null
    this.preview = null
    this.origin = '编辑区'
  }

  edit(value, origin = '编辑区') {
    if (value === this.text && origin === this.origin) return false
    this.revision++
    this.origin = origin
    this.text = value
    this.preview = null
    this.review = null
    this.reviewedAt = null
    return true
  }

  examine() {
    this.review = reviewDocument(this.text)
    this.reviewedAt = this.revision
    if (!this.review.ok) this.preview = null
    return this.review
  }

  current() {
    return this.reviewedAt === this.revision && this.review?.ok === true
  }

  activate() {
    if (!this.current()) return unavailable('请先审查当前草稿。')
    this.preview = new PreviewSession(this.review.model, this.collection)
    return { ok: true }
  }

  close() {
    this.preview = null
  }

  status() {
    if (this.preview) return 'active'
    if (this.reviewedAt !== this.revision) return 'draft'
    return this.review.ok ? 'ready' : 'rejected'
  }

  summary() {
    return {
      revision: this.revision,
      status: this.status(),
      origin: this.origin,
      length: this.text.length,
      card: this.current() ? contractCard(this.review.model) : null,
      issues: this.review?.issues ?? []
    }
  }

  restore(name) {
    const result = this.vault.load(name)
    if (!result.ok) return result
    this.edit(result.entry.text, name)
    this.close()
    this.examine()
    return { ok: true, valid: this.current() }
  }

  save(name) {
    if (!this.current()) return unavailable('请先审查准备存档的草稿。')
    return this.vault.save(name, this.text)
  }

  compare(name) {
    if (!this.current()) return unavailable('请先审查当前草稿。')
    const copy = this.vault.load(name)
    if (!copy.ok) return copy
    const other = reviewDocument(copy.entry.text)
    if (!other.ok) return unavailable('存档的配置未通过契约检查。')
    return {
      ok: true,
      name,
      changes: compareContracts(other.model, this.review.model)
    }
  }

  command(name, args = {}) {
    const session = this.preview
    if (!session || !this.current()) return unavailable('预览尚未启用。')
    switch (name) {
      case 'view':
        return session.activate(args.id)
      case 'filter':
        return session.setFilter(args.key, args.value)
      case 'removeFilter':
        return session.clearFilter(args.key)
      case 'sort':
        return session.sort(args.key, args.direction)
      case 'group':
        return session.openGroup(args.key)
      case 'back':
        return session.closeGroup()
      case 'page':
        return session.goTo(args.number)
      case 'inspect':
        return session.inspect(args.id)
      case 'handoff':
        return { ok: true, record: session.handoff() }
      case 'dismiss':
        session.selected = null
        return { ok: true }
      default:
        return unavailable('未知的预览操作。')
    }
  }
}
