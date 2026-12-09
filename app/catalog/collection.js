import { describeField, fieldKeys, knownValue, caption } from './dictionary.js'
import { register } from '../../data/collection.js'

const layout = ['accession', 'name', 'zone', 'stage', 'medium', 'pieces', 'weight']

export class Collection {
  #rows = new Map()
  #counts = new Map()

  constructor(entries = register) {
    const fields = layout.map(describeField)
    for (const field of fields) this.#counts.set(field.key, new Map())
    for (const tuple of entries) {
      if (tuple.length !== layout.length) throw new Error('Invalid accession register width.')
      const row = {}
      for (const [index, field] of fields.entries()) {
        const value = tuple[index]
        if (!knownValue(field, value)) throw new Error('Invalid register value for ' + field.key)
        row[field.key] = value
        const counts = this.#counts.get(field.key)
        counts.set(value, (counts.get(value) ?? 0) + 1)
      }
      if (this.#rows.has(row.accession)) throw new Error('Duplicate accession number.')
      this.#rows.set(row.accession, Object.freeze(row))
    }
  }

  rows() {
    return [...this.#rows.values()]
  }

  get size() {
    return this.#rows.size
  }

  distribution(key) {
    const field = describeField(key)
    if (!field) return []
    const counts = this.#counts.get(key)
    if (field.kind === 'enum') {
      return Object.entries(field.labels).map(([value, label]) => ({
        value, label, count: counts.get(value) ?? 0
      }))
    }
    return [...counts.entries()].map(([value, count]) => ({
      value,
      count,
      label: caption(field, value, field.formats[0])
    }))
  }

  inventory() {
    return fieldKeys().map(key => {
      const field = describeField(key)
      const counts = this.#counts.get(key)
      const missing = counts.get(null) ?? 0
      let range = null
      if (field.kind === 'amount') {
        const measured = [...counts.keys()].filter(value => value !== null)
        if (measured.length) range = [Math.min(...measured), Math.max(...measured)]
      }
      return {
        key, kind: field.kind, title: field.title,
        distinct: counts.size - (missing > 0 ? 1 : 0),
        measured: this.size - missing,
        missing,
        range
      }
    })
  }
}
