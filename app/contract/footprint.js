import { fieldKeys, describeField } from '../catalog/dictionary.js'
import { ViewPolicy } from '../preview/policy.js'

function fieldUses(model, key) {
  const bindings = []
  for (const view of model.views.values()) {
    const policy = new ViewPolicy(model, view)
    const operations = []
    if (view.columns.includes(key)) operations.push('column')
    if (policy.allows('filter', 'filter', key)) operations.push('filter')
    if (policy.allows('sort', 'order', key)) operations.push('sort')
    if (policy.detailKeys().includes(key)) operations.push('detail')
    if (view.groupBy === key) operations.push('group')
    if (view.measure?.key === key) operations.push('metric')
    if (view.order?.key === key) operations.push('initial-order')
    if (operations.length) bindings.push({ id: view.id, title: view.title, operations })
  }
  return bindings
}

export function describeBindings(model) {
  return fieldKeys().map(key => {
    const field = model.fields.get(key)
    const descriptor = describeField(key)
    const views = fieldUses(model, key)
    return {
      key,
      label: field?.label ?? descriptor.title,
      declared: Boolean(field),
      uses: field ? [...field.uses] : [],
      format: field?.format ?? null,
      views,
      used: views.length > 0
    }
  })
}

function viewSummary(model, view) {
  const policy = new ViewPolicy(model, view)
  const measure = view.measure
  const group = view.groupBy
  const metric = measure?.op === 'sum'
    ? model.fields.get(measure.key).label + '合计'
    : '记录数'
  return {
    id: view.id,
    title: view.title,
    kind: view.kind,
    start: model.start === view.id,
    fields: policy.columns.map(item => item.label),
    size: view.pageSize,
    actions: [...view.actions],
    details: policy.detailKeys().map(key => model.fields.get(key).label),
    metric: group ? model.fields.get(group).label + ' / ' + metric : null,
    order: view.order ? model.fields.get(view.order.key).label + ' ' + view.order.direction : null
  }
}

export function contractCard(model) {
  const fields = describeBindings(model)
  const views = [...model.views.values()].map(view => viewSummary(model, view))
  return {
    version: model.version,
    title: model.title,
    start: model.views.get(model.start).title,
    fieldCount: model.fields.size,
    viewCount: model.views.size,
    fields,
    views,
    unused: fields.filter(field => field.declared && !field.used).map(field => field.key)
  }
}

function sameList(left, right, ordered) {
  if (left.length !== right.length) return false
  if (ordered) return left.every((value, index) => value === right[index])
  const keys = new Set(right)
  return left.every(value => keys.has(value))
}

function fieldChanges(before, after) {
  const result = []
  for (const key of fieldKeys()) {
    const old = before.fields.get(key)
    const next = after.fields.get(key)
    if (!old && !next) continue
    if (!old || !next) {
      result.push({ key, kind: old ? 'removed' : 'added', changed: [] })
      continue
    }
    const changed = []
    if (old.label !== next.label) changed.push('label')
    if (old.format !== next.format) changed.push('format')
    if (!sameList(old.uses, next.uses, false)) changed.push('uses')
    if (changed.length) result.push({ key, kind: 'edited', changed })
  }
  return result
}

function viewChanges(before, after) {
  const ids = new Set([...before.views.keys(), ...after.views.keys()])
  const result = []
  for (const id of ids) {
    const old = before.views.get(id)
    const next = after.views.get(id)
    if (!old || !next) {
      result.push({ key: id, kind: old ? 'removed' : 'added', changed: [] })
      continue
    }
    const changed = []
    for (const key of ['title', 'kind', 'pageSize', 'groupBy']) {
      if (old[key] !== next[key]) changed.push(key)
    }
    if (!sameList(old.columns, next.columns, true)) changed.push('columns')
    if (!sameList(old.actions, next.actions, false)) changed.push('actions')
    if (old.order?.key !== next.order?.key || old.order?.direction !== next.order?.direction) {
      changed.push('order')
    }
    if (old.measure?.op !== next.measure?.op || old.measure?.key !== next.measure?.key) {
      changed.push('measure')
    }
    if (changed.length) result.push({ key: id, kind: 'edited', changed })
  }
  return result
}

export function compareContracts(before, after) {
  const fields = fieldChanges(before, after)
  const views = viewChanges(before, after)
  const properties = []
  for (const key of ['version', 'title', 'start']) {
    if (before[key] !== after[key]) properties.push({ key, before: before[key], after: after[key] })
  }
  const impacted = new Set(views.map(view => view.key))
  for (const field of fields) {
    for (const model of [before, after]) {
      for (const binding of fieldUses(model, field.key)) impacted.add(binding.id)
    }
  }
  return { fields, views, properties, impacted: [...impacted] }
}
