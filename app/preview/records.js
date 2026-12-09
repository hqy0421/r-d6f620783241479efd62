import { caption, describeField, compareValues } from '../catalog/dictionary.js'

export function validateFilter(key, candidate) {
  const field = describeField(key)
  if (!field || candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, reason: 'Expected a filter value.' }
  }
  if (field.kind === 'enum') {
    if (Object.keys(candidate).length !== 1 || !Object.hasOwn(candidate, 'equal')) {
      return { ok: false, reason: 'A category filter takes one value.' }
    }
    if (typeof candidate.equal !== 'string' || !Object.hasOwn(field.labels, candidate.equal)) {
      return { ok: false, reason: 'Category is outside the dictionary.' }
    }
    return { ok: true, filter: { key, equal: candidate.equal } }
  }
  if (field.kind !== 'amount') return { ok: false, reason: 'Field cannot be filtered.' }
  const keys = Object.keys(candidate)
  if (!keys.length || keys.some(name => name !== 'min' && name !== 'max')) {
    return { ok: false, reason: 'Choose a lower or upper bound.' }
  }
  for (const name of keys) {
    const n = candidate[name]
    if (!Number.isSafeInteger(n) || n < field.minimum || n > field.maximum) {
      return { ok: false, reason: 'Bound is outside the dictionary range.' }
    }
  }
  const min = candidate.min ?? field.minimum
  const max = candidate.max ?? field.maximum
  if (max < min) return { ok: false, reason: 'Upper bound is below lower bound.' }
  return { ok: true, filter: { key, min, max } }
}

export function matches(row, filter) {
  const value = row[filter.key]
  if (Object.hasOwn(filter, 'equal')) return value === filter.equal
  return value !== null && value >= filter.min && value <= filter.max
}

export function filterCaption(filter, model) {
  const field = model.fields.get(filter.key)
  if (Object.hasOwn(filter, 'equal')) {
    return field.label + ' = ' + caption(describeField(filter.key), filter.equal, field.format)
  }
  return field.label + ' ∈ [' + filter.min + ', ' + filter.max + ']'
}

export function selectRows(collection, filters, order) {
  const active = [...filters.values()]
  const rows = collection.rows().filter(row => active.every(filter => matches(row, filter)))
  if (!order) return rows
  const definition = describeField(order.key)
  const sign = order.direction === 'desc' ? -1 : 1
  rows.sort((left, right) => {
    const a = left[order.key]
    const b = right[order.key]
    if (a === null && b !== null) return 1
    if (b === null && a !== null) return -1
    const result = sign * compareValues(definition, a, b)
    return result || compareValues(describeField('accession'), left.accession, right.accession)
  })
  return rows
}

export function cellsFor(row, keys, model) {
  return keys.map(key => {
    const field = model.fields.get(key)
    const definition = describeField(key)
    return {
      key,
      label: field.label,
      text: caption(definition, row[key], field.format),
      missing: row[key] === null
    }
  })
}

export function slicePage(items, requested, size) {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const number = Math.min(Math.max(1, requested), pages)
  const offset = (number - 1) * size
  return {
    items: items.slice(offset, offset + size),
    number, pages, total: items.length,
    first: items.length ? offset + 1 : 0,
    last: Math.min(offset + size, items.length),
    previous: number > 1,
    next: number < pages
  }
}
