import { describeField, fieldKeys } from '../catalog/dictionary.js'
import { addUnique } from './checks.js'

export function readFields(value, checks) {
  const rows = checks.list(value, '/fields', 1, fieldKeys().length)
  const fields = new Map()
  const labels = new Set()
  for (const [index, row] of rows.entries()) {
    const path = '/fields/' + index
    const required = ['key', 'uses']
    const optional = ['label', 'format']
    if (!checks.record(row, path, required, optional)) continue
    const key = checks.choice(row.key, path + '/key', fieldKeys())
    const definition = describeField(key)
    if (!definition) continue
    const label = Object.hasOwn(row, 'label') ? checks.title(row.label, path + '/label') : definition.title
    if (labels.has(label)) checks.issue(path, 'duplicate-label', 'Two fields share the label ' + label + '.')
    labels.add(label)
    const format = Object.hasOwn(row, 'format')
      ? checks.choice(row.format, path + '/format', definition.formats)
      : definition.formats[0]
    const uses = checks.choices(row.uses, path + '/uses', definition.uses, 1)
    const field = { key, label, format, uses }
    addUnique(fields, key, field, checks, path + '/key', 'Field')
  }
  return fields
}

export function canUse(fields, key, use) {
  const field = fields.get(key)
  return Boolean(field && field.uses.includes(use))
}

export function requireUse(fields, key, use, path, checks) {
  if (typeof key !== 'string' || !fields.has(key)) {
    checks.issue(path, 'unbound', 'Expected a declared field.')
    return false
  }
  if (!canUse(fields, key, use)) {
    checks.issue(path, 'field-use', key + ' does not permit ' + use + '.')
    return false
  }
  return true
}

export function readColumns(raw, path, fields, checks) {
  const items = checks.list(raw, path, 1, fieldKeys().length)
  const result = []
  for (const [index, key] of items.entries()) {
    const at = path + '/' + index
    if (!requireUse(fields, key, 'show', at, checks)) continue
    if (result.includes(key)) checks.issue(at, 'repeat-column', 'Column already selected.')
    else result.push(key)
  }
  return result
}
