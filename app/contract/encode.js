import { reviewDocument } from './review.js'

function classicDocument(model) {
  const view = model.views.get('list')
  return {
    version: 1,
    title: model.title,
    columns: [...view.columns],
    pageSize: view.pageSize
  }
}

function fieldDocument(field) {
  return {
    key: field.key,
    label: field.label,
    format: field.format,
    uses: [...field.uses]
  }
}

function viewDocument(view) {
  const record = {
    id: view.id,
    title: view.title,
    kind: view.kind,
    columns: [...view.columns],
    actions: [...view.actions],
    pageSize: view.pageSize
  }
  if (view.kind === 'ledger') {
    record.groupBy = view.groupBy
    record.measure = { ...view.measure }
  } else if (view.order) {
    record.order = { ...view.order }
  }
  return record
}

function currentDocument(model) {
  return {
    version: 2,
    title: model.title,
    fields: [...model.fields.values()].map(fieldDocument),
    views: [...model.views.values()].map(viewDocument),
    start: model.start
  }
}

export function editableDocument(model) {
  if (model.version === 1) return classicDocument(model)
  if (model.version === 2) return currentDocument(model)
  throw new Error('Unsupported version')
}

export function normalizeDocument(text) {
  const review = reviewDocument(text)
  if (!review.ok) return review
  return {
    ok: true,
    text: JSON.stringify(editableDocument(review.model), null, 2) + '\n',
    model: review.model
  }
}
