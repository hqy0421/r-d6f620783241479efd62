import { childPath } from '../reader/source.js'

export class Checks {
  constructor(index) {
    this.index = index
    this.issues = []
  }

  issue(path, code, message, key = false) {
    if (this.issues.length >= 80) return
    const span = this.index.locate(path, key)
    const point = this.index.source.point(span.start)
    this.issues.push({ path, code, message, ...span, ...point })
  }

  record(value, path, required, optional = []) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      this.issue(path, 'object', 'Expected an object.')
      return false
    }
    const names = new Set([...required, ...optional])
    for (const key of Object.keys(value)) {
      if (!names.has(key)) this.issue(childPath(path, key), 'unknown', 'Unknown member: ' + key, true)
    }
    for (const key of required) {
      if (!Object.hasOwn(value, key)) this.issue(path, 'missing', 'Missing member: ' + key)
    }
    return true
  }

  list(value, path, minimum, maximum) {
    if (!Array.isArray(value)) {
      this.issue(path, 'list', 'Expected a list.')
      return []
    }
    if (value.length < minimum || value.length > maximum) {
      this.issue(path, 'length', 'List length must be between ' + minimum + ' and ' + maximum + '.')
    }
    return value.slice(0, maximum)
  }

  title(value, path) {
    if (typeof value !== 'string' || value.length === 0 || value.length > 64) {
      this.issue(path, 'label', 'Label must contain 1 to 64 characters.')
      return ''
    }
    if (value.trim() !== value || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(value)) {
      this.issue(path, 'label-text', 'Use a visible label without surrounding whitespace.')
    }
    return value
  }

  id(value, path) {
    if (typeof value === 'string' && /^[a-z][a-z0-9-]{0,23}$/.test(value)) return value
    this.issue(path, 'identifier', 'Use a lowercase identifier of up to 24 characters.')
    return ''
  }

  integer(value, path, minimum, maximum) {
    if (Number.isSafeInteger(value) && value >= minimum && value <= maximum) return value
    this.issue(path, 'integer', 'Expected an integer from ' + minimum + ' to ' + maximum + '.')
    return minimum
  }

  choice(value, path, choices) {
    if (choices.includes(value)) return value
    this.issue(path, 'choice', 'Choose one of ' + choices.join(', ') + '.')
    return null
  }

  choices(value, path, choices, minimum = 0) {
    const items = this.list(value, path, minimum, choices.length)
    const found = new Set()
    for (const [index, item] of items.entries()) {
      const member = childPath(path, index)
      if (!this.choice(item, member, choices)) continue
      if (found.has(item)) this.issue(member, 'repeated', 'Duplicate list entry: ' + item)
      found.add(item)
    }
    return [...found]
  }
}

export function addUnique(map, key, value, checks, path, kind) {
  if (!key) return
  if (map.has(key)) checks.issue(path, 'duplicate-id', kind + ' already declared: ' + key)
  else map.set(key, value)
}
