import { describeField } from '../catalog/dictionary.js'
import { editableDocument } from '../contract/encode.js'
import { reviewDocument } from '../contract/review.js'

const allowedActions = {
  sheet: ['filter', 'sort', 'inspect'],
  ledger: ['filter', 'members', 'inspect']
}

function denied(reason) {
  return { ok: false, reason }
}

function replaceItem(items, index, replacement) {
  if (!Number.isInteger(index) || index < 0 || index >= items.length) {
    return false
  }
  items.splice(index, 1, replacement)
  return true
}

function move(items, index, delta) {
  const target = index + delta
  if (index < 0 || target < 0 || index >= items.length || target >= items.length) return false
  const [item] = items.splice(index, 1)
  items.splice(target, 0, item)
  return true
}

export class Composer {
  constructor(workspace) {
    if (!workspace.current()) throw new Error('Review is required before composing.')
    this.originalRevision = workspace.revision
    this.workspace = workspace
    this.draft = editableDocument(workspace.review.model)
    this.selectedView = 0
    this.review = null
    this.check()
  }

  get classic() {
    return this.draft.version === 1
  }

  get view() {
    return this.draft.views?.[this.selectedView] ?? null
  }

  check() {
    this.text = JSON.stringify(this.draft, null, 2) + '\n'
    this.review = reviewDocument(this.text)
    return this.review
  }

  change(action) {
    const changed = action()
    if (changed === false) return false
    this.check()
    return true
  }

  setTitle(title) {
    return this.change(() => { this.draft.title = title })
  }

  field(key) {
    return this.draft.fields?.find(field => field.key === key)
  }

  addField(key) {
    const descriptor = describeField(key)
    if (!descriptor || this.field(key) || this.classic) return false
    return this.change(() => {
      this.draft.fields.push({
        key,
        label: descriptor.title,
        format: descriptor.formats[0],
        uses: ['show']
      })
    })
  }

  updateField(key, changes) {
    if (!this.field(key)) return false
    return this.change(() => {
      const index = this.draft.fields.findIndex(field => field.key === key)
      const field = this.draft.fields[index]
      const next = { ...field }
      for (const property of ['label', 'format', 'uses']) {
        if (Object.hasOwn(changes, property)) next[property] = changes[property]
      }
      return replaceItem(this.draft.fields, index, next)
    })
  }

  removeField(key) {
    if (!this.field(key)) return false
    return this.change(() => {
      this.draft.fields = this.draft.fields.filter(field => field.key !== key)
    })
  }

  activeViews() {
    return this.draft.views?.map((view, index) => ({
      index,
      id: view.id,
      title: view.title,
      kind: view.kind
    })) ?? []
  }

  selectView(index) {
    if (this.classic || !Number.isInteger(index) || !this.draft.views[index]) return false
    this.selectedView = index
    return true
  }

  addView(kind) {
    if (this.classic || !Object.hasOwn(allowedActions, kind) || this.draft.views.length >= 8) return false
    return this.change(() => {
      let index = 1
      while (this.draft.views.some(view => view.id === 'view-' + index)) index++
      const id = 'view-' + index
      const columns = this.draft.fields.filter(field => field.uses.includes('show')).map(field => field.key)
      const view = { id, title: '新视图 ' + index, kind, columns, actions: [], pageSize: 4 }
      if (kind === 'ledger') {
        view.groupBy = this.draft.fields.find(field =>
          field.uses.includes('group') && columns.includes(field.key)
        )?.key ?? ''
        view.measure = { op: 'count' }
      }
      this.draft.views.push(view)
      this.selectedView = this.draft.views.length - 1
    })
  }

  updateView(changes) {
    if (!this.view) return false
    return this.change(() => {
      const view = { ...this.view, ...changes }
      return replaceItem(this.draft.views, this.selectedView, view)
    })
  }

  removeView() {
    if (!this.view || this.draft.views.length === 1) return false
    return this.change(() => {
      this.draft.views.splice(this.selectedView, 1)
      this.selectedView = Math.min(this.selectedView, this.draft.views.length - 1)
    })
  }

  setStart(id) {
    if (this.classic) return false
    return this.change(() => { this.draft.start = id })
  }

  setPageSize(size) {
    if (!this.classic) return this.updateView({ pageSize: size })
    return this.change(() => { this.draft.pageSize = size })
  }

  toggleColumn(key, enabled) {
    if (!describeField(key)) return false
    const columns = this.classic ? this.draft.columns : this.view.columns
    return this.change(() => {
      if (enabled && !columns.includes(key)) columns.push(key)
      if (!enabled && columns.includes(key)) columns.splice(columns.indexOf(key), 1)
    })
  }

  moveColumn(index, delta) {
    const columns = this.classic ? this.draft.columns : this.view.columns
    return this.change(() => move(columns, index, delta))
  }

  setActions(actions) {
    if (!this.view || actions.some(action => !allowedActions[this.view.kind].includes(action))) return false
    return this.updateView({ actions })
  }

  setOrder(order) {
    if (!this.view || this.view.kind !== 'sheet') return false
    return this.change(() => {
      if (order) this.view.order = order
      else delete this.view.order
    })
  }

  setMetric(metric) {
    if (this.view?.kind !== 'ledger') return false
    return this.updateView({ measure: metric })
  }

  availableActions() {
    return this.view ? [...allowedActions[this.view.kind]] : []
  }

  commit() {
    if (this.workspace.revision !== this.originalRevision) return denied('原文已修改，请重新开启编排。')
    if (!this.review.ok) return denied('编排含有未解决的契约问题。')
    this.workspace.edit(this.text, '配置编排')
    this.workspace.examine()
    return { ok: true }
  }
}
