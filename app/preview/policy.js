import { canUse } from '../contract/fields.js'
import { describeField } from '../catalog/dictionary.js'

export class ViewPolicy {
  constructor(model, view) {
    this.model = model
    this.view = view
  }

  get columns() {
    return this.view.columns.map(key => this.model.fields.get(key))
  }

  permits(action) {
    return this.view.actions.includes(action)
  }

  eligible(use) {
    return this.view.columns.filter(key => canUse(this.model.fields, key, use))
  }

  allows(action, use, key) {
    return this.permits(action) && this.eligible(use).includes(key)
  }

  sorting() {
    if (!this.permits('sort')) return []
    return this.eligible('order').map(key => ({
      key, label: this.model.fields.get(key).label
    }))
  }

  filtering(collection) {
    if (!this.permits('filter')) return []
    return this.eligible('filter').map(key => {
      const descriptor = describeField(key)
      const label = this.model.fields.get(key).label
      if (descriptor.kind === 'enum') {
        return { key, label, kind: descriptor.kind, choices: collection.distribution(key) }
      }
      return {
        key, label, kind: descriptor.kind, unit: descriptor.unit,
        minimum: descriptor.minimum, maximum: descriptor.maximum
      }
    })
  }

  detailKeys() {
    return this.permits('inspect') ? this.eligible('detail') : []
  }

  summary() {
    const result = []
    for (const field of this.columns) {
      const operations = ['show']
      if (this.allows('filter', 'filter', field.key)) operations.push('filter')
      if (this.allows('sort', 'order', field.key)) operations.push('sort')
      if (this.allows('inspect', 'detail', field.key)) operations.push('inspect')
      if (field.key === this.view.groupBy) operations.push('group')
      if (field.key === this.view.measure?.key) operations.push('sum')
      result.push({ key: field.key, label: field.label, operations })
    }
    return result
  }
}
