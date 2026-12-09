import { ViewPolicy } from './policy.js'
import { Ledger } from './ledger.js'
import { validateFilter, filterCaption, selectRows, cellsFor, slicePage } from './records.js'

const success = () => ({ ok: true })
const denied = reason => ({ ok: false, reason })

export class PreviewSession {
  constructor(model, collection) {
    this.model = model
    this.collection = collection
    this.activate(model.start)
  }

  activate(id) {
    const view = this.model.views.get(id)
    if (!view) return denied('View is not in the active document.')
    this.view = view
    this.policy = new ViewPolicy(this.model, view)
    this.filters = new Map()
    this.order = view.order ? { ...view.order } : null
    this.resetLocation()
    return success()
  }

  resetLocation() {
    this.page = 1
    this.group = null
    this.selected = null
  }

  rows() {
    return selectRows(this.collection, this.filters, this.order)
  }

  ledger() {
    if (this.view.kind !== 'ledger') return null
    return new Ledger(this.rows(), this.model, this.view)
  }

  setFilter(key, value) {
    if (!this.policy.allows('filter', 'filter', key)) return denied('Filter is not enabled for this field.')
    const result = validateFilter(key, value)
    if (!result.ok) return result
    this.filters.set(key, result.filter)
    this.resetLocation()
    return success()
  }

  clearFilter(key) {
    if (!this.filters.has(key)) return denied('This field has no active filter.')
    this.filters.delete(key)
    this.resetLocation()
    return success()
  }

  sort(key, direction) {
    if (!this.policy.allows('sort', 'order', key)) return denied('Sort is not enabled for this field.')
    if (direction !== 'asc' && direction !== 'desc') return denied('Unknown sort direction.')
    this.order = { key, direction }
    this.resetLocation()
    return success()
  }

  openGroup(key) {
    const ledger = this.ledger()
    if (!ledger || !ledger.memberRows(key).length) return denied('Group cannot be opened.')
    this.group = key
    this.page = 1
    this.selected = null
    return success()
  }

  closeGroup() {
    if (this.group === null) return denied('No member list is open.')
    this.resetLocation()
    return success()
  }

  visiblePage() {
    if (this.view.kind === 'ledger') {
      const ledger = this.ledger()
      if (this.group !== null) return ledger.memberPage(this.group, this.page)
      return slicePage(ledger.summaries(), this.page, this.view.pageSize)
    }
    const page = slicePage(this.rows(), this.page, this.view.pageSize)
    return {
      ...page,
      items: page.items.map(row => ({
        id: row.accession,
        cells: cellsFor(row, this.view.columns, this.model)
      }))
    }
  }

  goTo(number) {
    const { pages } = this.visiblePage()
    if (!Number.isInteger(number) || number < 1 || number > pages) return denied('Page is outside this result.')
    this.page = number
    this.selected = null
    return success()
  }

  inspect(id) {
    if (!this.policy.detailKeys().length) return denied('Item details are not available.')
    if (this.view.kind === 'ledger' && this.group === null) return denied('Open a group first.')
    const visible = this.visiblePage().items.some(item => item.id === id)
    if (!visible) return denied('Item is outside the current page.')
    this.selected = id
    return success()
  }

  detail() {
    if (this.selected === null) return null
    const row = this.rows().find(item => item.accession === this.selected)
    const keys = this.policy.detailKeys()
    if (!row || !keys.length) return null
    return { id: row.accession, cells: cellsFor(row, keys, this.model) }
  }

  snapshot() {
    const memberList = this.group !== null
    const ledger = this.view.kind === 'ledger'
    const page = this.visiblePage()
    const groupLabel = memberList ? this.ledger().groups.get(this.group).label : null
    const columns = this.policy.columns.map(({ key, label }) => ({ key, label }))
    const groups = ledger && !memberList
    const viewOptions = [...this.model.views.values()].map(({ id, title }) => ({ id, title }))
    return {
      title: this.model.title,
      view: this.view.id,
      viewTitle: this.view.title,
      views: viewOptions,
      columns,
      groups, groupLabel,
      metric: groups ? this.ledger().metricTitle() : null,
      page,
      detail: this.detail(),
      canInspect: !groups && this.policy.detailKeys().length > 0,
      sorts: this.policy.sorting(),
      order: this.order && { ...this.order },
      filterOptions: this.policy.filtering(this.collection),
      filters: [...this.filters.values()].map(filter => ({
        key: filter.key, label: filterCaption(filter, this.model)
      })),
      permissions: this.policy.summary()
    }
  }
}
