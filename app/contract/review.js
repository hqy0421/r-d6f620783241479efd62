import { readDocument } from '../reader/document.js'
import { fieldKeys, describeField } from '../catalog/dictionary.js'
import { Checks } from './checks.js'
import { readFields } from './fields.js'
import { readViews } from './views.js'

function readClassic(raw, checks) {
  checks.record(raw, '', ['version', 'title', 'columns', 'pageSize'])
  const title = checks.title(raw.title, '/title')
  const columns = checks.choices(raw.columns, '/columns', fieldKeys(), 1)
  const pageSize = checks.integer(raw.pageSize, '/pageSize', 1, 12)
  const fields = new Map()
  for (const key of columns) {
    const field = describeField(key)
    fields.set(key, { key, label: field.title, format: field.formats[0], uses: ['show'] })
  }
  const view = {
    id: 'list',
    kind: 'sheet',
    title,
    columns,
    pageSize,
    actions: [],
    order: null
  }
  return { version: 1, title, fields, views: new Map([['list', view]]), start: 'list' }
}

function readCurrent(raw, checks) {
  checks.record(raw, '', ['version', 'title', 'fields', 'views', 'start'])
  const title = checks.title(raw.title, '/title')
  const fields = readFields(raw.fields, checks)
  const views = readViews(raw.views, fields, checks)
  const start = checks.id(raw.start, '/start')
  if (start && !views.has(start)) checks.issue('/start', 'start-view', 'Starting view is not declared.')
  return { version: 2, title, fields, views, start }
}

export function reviewDocument(text) {
  const { value, index, issues } = readDocument(text)
  const source = index.source
  if (issues.length) return { ok: false, issues, source, model: null }
  const checks = new Checks(index)
  let model = null
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    checks.issue('', 'root', 'Configuration must be an object.')
  } else if (value.version === 1) {
    model = readClassic(value, checks)
  } else if (value.version === 2) {
    model = readCurrent(value, checks)
  } else {
    checks.issue('/version', 'version', 'Supported document versions are 1 and 2.')
  }
  const ok = checks.issues.length === 0
  return { ok, source, issues: checks.issues, model: ok ? model : null }
}
