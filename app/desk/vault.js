import { reviewDocument } from '../contract/review.js'

const prefix = 'schema-fence.copy.v1.'
const limit = 12

function fail(reason) {
  return { ok: false, reason }
}

function validName(name) {
  return typeof name === 'string' &&
    name.length > 0 && name.length <= 32 &&
    name.trim() === name && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(name)
}

function encodeName(name) {
  return prefix + encodeURIComponent(name)
}

function decodeCopy(raw, name) {
  if (typeof raw !== 'string' || raw.length > 200000) return fail('Stored copy is missing or oversized.')
  let envelope
  try {
    envelope = JSON.parse(raw)
  } catch {
    return fail('Stored copy has an unreadable envelope.')
  }
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) return fail('Invalid copy envelope.')
  if (Object.keys(envelope).sort().join(',') !== 'name,saved,text,version') return fail('Unknown copy format.')
  if (envelope.version !== 1 || envelope.name !== name || !validName(envelope.name)) {
    return fail('Stored copy has a different identity.')
  }
  if (!Number.isSafeInteger(envelope.saved) || envelope.saved < 0 || envelope.saved > 8640000000000000) {
    return fail('Stored copy has an invalid date.')
  }
  if (typeof envelope.text !== 'string' || envelope.text.length > 32768) return fail('Invalid copy document.')
  return { ok: true, entry: envelope }
}

export class CopyVault {
  constructor(storage, clock = Date.now) {
    this.storage = storage
    this.clock = clock
  }

  names() {
    const names = []
    for (let index = 0; index < this.storage.length; index++) {
      const key = this.storage.key(index)
      if (typeof key !== 'string' || !key.startsWith(prefix)) continue
      try {
        const name = decodeURIComponent(key.slice(prefix.length))
        if (validName(name) && encodeName(name) === key) names.push(name)
      } catch {
        continue
      }
    }
    return names.sort()
  }

  list() {
    try {
      const entries = this.names().map(name => {
        const result = decodeCopy(this.storage.getItem(encodeName(name)), name)
        if (!result.ok) return { name, damaged: true, reason: result.reason }
        const { entry } = result
        return { name, damaged: false, saved: entry.saved, length: entry.text.length }
      })
      return { ok: true, entries }
    } catch {
      return fail('Cannot read local copies in this browser.')
    }
  }

  load(name) {
    if (!validName(name)) return fail('Choose a valid copy name.')
    try {
      return decodeCopy(this.storage.getItem(encodeName(name)), name)
    } catch {
      return fail('Cannot read the selected copy.')
    }
  }

  save(name, text) {
    if (!validName(name)) return fail('Copy name must have 1–32 visible characters.')
    if (typeof text !== 'string' || text.length > 32768) return fail('Copy document is oversized.')
    const review = reviewDocument(text)
    if (!review.ok) return fail('Only a valid document can enter the library.')
    try {
      const key = encodeName(name)
      if (this.storage.getItem(key) !== null) return fail('A copy with this name already exists.')
      if (this.names().length >= limit) return fail('The library holds up to 12 copies.')
      const entry = { version: 1, name, saved: this.clock(), text }
      this.storage.setItem(key, JSON.stringify(entry))
      return { ok: true, entry }
    } catch {
      return fail('Cannot write to local storage.')
    }
  }

  remove(name) {
    if (!validName(name)) return fail('Invalid copy name.')
    try {
      const key = encodeName(name)
      if (this.storage.getItem(key) === null) return fail('Copy has already been removed.')
      this.storage.removeItem(key)
      return { ok: true }
    } catch {
      return fail('Cannot remove this copy.')
    }
  }

  describe(name) {
    const result = this.load(name)
    if (!result.ok) return result
    const review = reviewDocument(result.entry.text)
    if (!review.ok) return fail('Saved document does not satisfy its contract.')
    const model = review.model
    return {
      ok: true,
      name,
      title: model.title,
      version: model.version,
      fields: [...model.fields.keys()],
      views: [...model.views.values()].map(view => view.title),
      saved: result.entry.saved
    }
  }
}
