import { requireUse, canUse, readColumns } from './fields.js'
import { addUnique } from './checks.js'

const kinds = ['sheet', 'ledger']
const common = ['id', 'title', 'kind', 'columns', 'actions', 'pageSize']
const sheetActions = ['filter', 'sort', 'inspect']
const ledgerActions = ['filter', 'members', 'inspect']

function readOrder(raw, path, view, fields, checks) {
  if (!checks.record(raw, path, ['key', 'direction'])) return null
  requireUse(fields, raw.key, 'order', path + '/key', checks)
  if (!view.columns.includes(raw.key)) checks.issue(path, 'sort-column', 'Sort key needs a visible column.')
  if (!view.actions.includes('sort')) checks.issue(path, 'sort-disabled', 'Sort action is missing.')
  const direction = checks.choice(raw.direction, path + '/direction', ['asc', 'desc'])
  return { key: raw.key, direction }
}

function readLedger(row, view, fields, checks, path) {
  const group = row.groupBy
  requireUse(fields, group, 'group', path + '/groupBy', checks)
  if (!view.columns.includes(group)) checks.issue(path + '/groupBy', 'group-column', 'Group column must be visible.')
  const measure = row.measure
  let metric = null
  if (checks.record(measure, path + '/measure', ['op'], ['key'])) {
    const op = checks.choice(measure.op, path + '/measure/op', ['count', 'sum'])
    if (op === 'sum') {
      requireUse(fields, measure.key, 'sum', path + '/measure/key', checks)
      metric = { op, key: measure.key }
    } else if (op === 'count') {
      if (Object.hasOwn(measure, 'key')) checks.issue(path + '/measure/key', 'count-key', 'Count has no measure field.')
      metric = { op }
    }
  }
  if (view.actions.includes('inspect') && !view.actions.includes('members')) {
    checks.issue(path + '/actions', 'member-required', 'Inspect on a ledger needs the members action.')
  }
  return { ...view, groupBy: group, measure: metric }
}

function checkActions(view, fields, checks, path) {
  const needs = [['filter', 'filter'], ['sort', 'order'], ['inspect', 'detail']]
  for (const [action, use] of needs) {
    if (!view.actions.includes(action)) continue
    if (!view.columns.some(key => canUse(fields, key, use))) {
      checks.issue(path + '/actions', 'empty-action', action + ' has no eligible column.')
    }
  }
}

export function readViews(value, fields, checks) {
  const views = new Map()
  const rows = checks.list(value, '/views', 1, 8)
  for (const [index, row] of rows.entries()) {
    const path = '/views/' + index
    const isLedger = row?.kind === 'ledger'
    const required = isLedger ? [...common, 'groupBy', 'measure'] : common
    const optional = isLedger ? [] : ['order']
    if (!checks.record(row, path, required, optional)) continue
    const kind = checks.choice(row.kind, path + '/kind', kinds)
    if (!kind) continue
    const id = checks.id(row.id, path + '/id')
    const title = checks.title(row.title, path + '/title')
    const columns = readColumns(row.columns, path + '/columns', fields, checks)
    const actions = checks.choices(row.actions, path + '/actions', isLedger ? ledgerActions : sheetActions)
    const pageSize = checks.integer(row.pageSize, path + '/pageSize', 1, 12)
    let view = { id, title, columns, actions, pageSize, kind, order: null }
    checkActions(view, fields, checks, path)
    if (isLedger) view = readLedger(row, view, fields, checks, path)
    else if (Object.hasOwn(row, 'order')) view.order = readOrder(row.order, path + '/order', view, fields, checks)
    addUnique(views, id, view, checks, path + '/id', 'View')
  }
  return views
}
