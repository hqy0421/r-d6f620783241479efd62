import { describeField, caption } from '../catalog/dictionary.js'
import { cellsFor, slicePage } from './records.js'

export class Ledger {
  constructor(rows, model, view) {
    this.model = model
    this.view = view
    this.groups = new Map()
    const grouping = describeField(view.groupBy)
    for (const [key, label] of Object.entries(grouping.labels)) {
      this.groups.set(key, { key, label, rows: [], sum: 0, measured: 0 })
    }
    for (const row of rows) {
      const group = this.groups.get(row[view.groupBy])
      group.rows.push(row)
      if (view.measure.op === 'sum') {
        const amount = row[view.measure.key]
        if (amount !== null) {
          group.sum += amount
          group.measured++
        }
      }
    }
  }

  metricTitle() {
    const measure = this.view.measure
    if (measure.op === 'count') return '藏品记录数'
    const field = this.model.fields.get(measure.key)
    return field.label + '合计'
  }

  report(group) {
    const count = group.rows.length
    const measure = this.view.measure
    let value = count
    let text = String(count)
    let absent = 0
    if (measure.op === 'sum') {
      const descriptor = describeField(measure.key)
      const field = this.model.fields.get(measure.key)
      absent = count - group.measured
      value = group.measured ? group.sum : null
      text = caption(descriptor, value, field.format)
    }
    return {
      key: group.key, label: group.label, count,
      value, text, absent,
      open: count > 0 && this.view.actions.includes('members')
    }
  }

  summaries() {
    return [...this.groups.values()].map(group => this.report(group))
  }

  memberRows(key) {
    const group = this.groups.get(key)
    if (!group || !this.report(group).open) return []
    return group.rows
  }

  memberPage(key, number) {
    const page = slicePage(this.memberRows(key), number, this.view.pageSize)
    return {
      ...page,
      items: page.items.map(row => ({
        id: row.accession,
        cells: cellsFor(row, this.view.columns, this.model)
      }))
    }
  }
}
