import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readDocument } from '../app/reader/document.js'
import { Outline } from '../app/reader/outline.js'
import { classifyNode } from '../app/contract/guide.js'
import { reviewDocument } from '../app/contract/review.js'
import { compareContracts } from '../app/contract/footprint.js'
import { normalizeDocument } from '../app/contract/encode.js'
import { Workspace } from '../app/desk/workspace.js'
import { CopyVault } from '../app/desk/vault.js'
import { Composer } from '../app/desk/composer.js'
import { Collection } from '../app/catalog/collection.js'
import { PreviewSession, INSPECTION_LIMIT } from '../app/preview/session.js'
import { exampleText, examples } from '../data/examples.js'

class MemoryStorage {
  items = new Map()
  get length() { return this.items.size }
  key(index) { return [...this.items.keys()][index] ?? null }
  getItem(key) { return this.items.get(key) ?? null }
  setItem(key, value) { this.items.set(key, value) }
  removeItem(key) { this.items.delete(key) }
}

function workspace(id = 'loan', collection) {
  return new Workspace(exampleText(id), new CopyVault(new MemoryStorage(), () => 1234), collection)
}

function active(id, collection) {
  const desk = workspace(id, collection)
  assert.equal(desk.examine().ok, true)
  assert.equal(desk.activate().ok, true)
  return desk
}

test('all supplied versions normalize and retain contractual behavior', () => {
  for (const example of examples) {
    const source = exampleText(example.id)
    const normalized = normalizeDocument(source)
    assert.equal(normalized.ok, true, example.id)
    const model = reviewDocument(normalized.text).model
    assert.deepEqual(compareContracts(normalized.model, model), { fields: [], views: [], properties: [], impacted: [] })
    assert.equal(normalizeDocument(normalized.text).text, normalized.text)
  }
})

test('duplicate names have a source span and raise a reading error', () => {
  const text = '{\n  "title": "一",\n  "title": "二"\n}'
  const issue = readDocument(text).issues[0]
  assert.deepEqual([issue.code, issue.line, issue.column], ['duplicate-key', 3, 3])
  assert.equal(text.slice(issue.start, issue.end), '"title"')
})

test('one document, reading limits and missing punctuation', () => {
  for (const [text, code] of [
    ['{} {}', 'syntax'],
    ['[[[[[[[[[[[[[[]]]]]]]]]]]]]]', 'depth'],
    [' '.repeat(32769), 'document-limit'],
    ['{"x" 1}', 'syntax'],
    ['{"pageSize":1.0000000000000001}', 'number-style']
  ]) assert.equal(readDocument(text).issues[0].code, code)
})

test('unknown names, type mismatches and competing contracts are refused', () => {
  const raw = JSON.parse(exampleText('loan'))
  raw.views[0].pageSize = 13
  raw.views[0].priority = 'normal'
  raw.views[1].actions = ['inspect']
  raw.views[1].measure = { op: 'sum', key: 'zone' }
  const result = reviewDocument(JSON.stringify(raw, null, 2))
  assert.equal(result.model, null)
  assert.deepEqual([...new Set(result.issues.map(issue => issue.code))].sort(),
    ['field-use', 'integer', 'member-required', 'unknown'])
  assert.ok(result.issues.every(issue => issue.line > 1 && issue.start < issue.end))
})

test('v1 cannot declare v2 actions and its accepted preview is read only', () => {
  const raw = JSON.parse(exampleText('classic'))
  raw.actions = ['filter']
  assert.equal(reviewDocument(JSON.stringify(raw)).ok, false)
  const desk = active('classic')
  assert.deepEqual(desk.preview.snapshot().filterOptions, [])
  assert.equal(desk.command('inspect', { id: 'A01' }).ok, false)
  assert.equal(desk.command('page', { number: 2 }).ok, true)
})

test('revision changes clear active capabilities and require explicit review and activation', () => {
  const desk = active('loan')
  desk.edit('{"version":2}')
  assert.equal(desk.command('page', { number: 2 }).ok, false)
  assert.equal(desk.activate().ok, false)
  assert.equal(desk.examine().ok, false)
  desk.edit(exampleText('classic'))
  assert.equal(desk.examine().ok, true)
  assert.equal(desk.status(), 'ready')
  assert.equal(desk.activate().ok, true)
  assert.equal(desk.preview.snapshot().view, 'list')
})

test('valid filters yield new rows and invalid filters leave the working set intact', () => {
  const desk = active('loan')
  assert.equal(desk.command('filter', { key: 'zone', value: { equal: 'west' } }).ok, true)
  const ids = desk.preview.visiblePage().items.map(item => item.id)
  assert.deepEqual(ids, ['A02', 'A06', 'A11', 'A14', 'A18'])
  assert.equal(desk.command('filter', { key: 'pieces', value: { min: 5, max: 3 } }).ok, false)
  assert.deepEqual(desk.preview.visiblePage().items.map(item => item.id), ids)
  assert.equal(desk.command('filter', { key: 'medium', value: { equal: 'textile' } }).ok, false)
  assert.equal(desk.command('filter', { key: 'weight', value: { min: 0, max: 0 } }).ok, true)
  assert.deepEqual(desk.preview.visiblePage().items.map(item => item.id), ['A14'])
})

test('sort and pagination agree on active row eligibility', () => {
  const desk = active('loan')
  assert.equal(desk.command('sort', { key: 'weight', direction: 'desc' }).ok, true)
  assert.equal(desk.preview.visiblePage().items[0].id, 'A09')
  assert.equal(desk.command('inspect', { id: 'A14' }).ok, false)
  assert.equal(desk.command('page', { number: 4 }).ok, true)
  assert.deepEqual(desk.preview.visiblePage().items.map(item => item.id), ['A04', 'A10', 'A17'])
  assert.equal(desk.command('inspect', { id: 'A10' }).ok, true)
  assert.ok(desk.preview.detail().cells.some(item => item.key === 'weight' && item.missing))
  assert.ok(!desk.preview.detail().cells.some(item => item.key === 'stage'))
})

test('ledger separates a zero quantity, missing weigh-in, and empty category', () => {
  const collection = new Collection([
    ['Z1', '实测零', 'east', 'held', 'paper', 1, 0],
    ['Z2', '未测件', 'west', 'held', 'paper', 1, null]
  ])
  const desk = active('loan', collection)
  desk.command('view', { id: 'weighing' })
  const groups = desk.preview.visiblePage().items
  assert.deepEqual(groups.map(item => [item.key, item.value, item.absent, item.open]), [
    ['north', null, 0, false],
    ['west', null, 1, true],
    ['east', 0, 0, true],
    ['reserve', null, 0, false]
  ])
  assert.equal(desk.command('group', { key: 'west' }).ok, true)
  assert.equal(desk.command('inspect', { id: 'Z1' }).ok, false)
  assert.equal(desk.command('inspect', { id: 'Z2' }).ok, true)
  assert.equal(desk.command('filter', { key: 'zone', value: { equal: 'east' } }).ok, true)
  assert.equal(desk.preview.group, null)
})

test('one preview limits distinct opened accessions and hands over only successful opens', () => {
  const desk = active('loan')
  const session = desk.preview
  assert.equal(INSPECTION_LIMIT, session.limit)
  assert.deepEqual(session.handoff(), { limit: INSPECTION_LIMIT, opened: [] })
  const snapshotQuota = () => session.snapshot().quota
  assert.deepEqual(snapshotQuota(), { limit: INSPECTION_LIMIT, opened: 0, remaining: INSPECTION_LIMIT })

  // Failed opens (outside the current page) are rejected before the quota is spent.
  assert.equal(desk.command('inspect', { id: 'A14' }).ok, false)
  assert.equal(session.opened.size, 0)

  // Open the first page's five items from the sheet view.
  const firstPage = session.visiblePage().items.map(item => item.id)
  assert.deepEqual(firstPage, ['A01', 'A02', 'A03', 'A04', 'A05'])
  for (const id of firstPage) assert.equal(desk.command('inspect', { id }).ok, true)
  assert.equal(session.opened.size, 5)
  assert.equal(snapshotQuota().remaining, INSPECTION_LIMIT - 5)

  // Re-opening an already seen accession from another view does not spend quota.
  assert.equal(desk.command('view', { id: 'weighing' }).ok, true)
  assert.equal(desk.command('group', { key: 'west' }).ok, true)
  assert.equal(desk.command('inspect', { id: 'A02' }).ok, true)
  assert.equal(session.opened.size, 5)
  assert.deepEqual(session.opened.get('A02'), new Set(['register', 'weighing']))

  // New distinct accessions from the ledger keep counting until the limit is reached.
  assert.equal(desk.command('inspect', { id: 'A06' }).ok, true)
  assert.equal(desk.command('inspect', { id: 'A11' }).ok, true)
  assert.equal(desk.command('inspect', { id: 'A14' }).ok, true)
  assert.equal(session.opened.size, INSPECTION_LIMIT)
  const overflow = desk.command('inspect', { id: 'A18' })
  assert.equal(overflow.ok, false)
  assert.equal(session.opened.has('A18'), false)
  assert.equal(session.opened.size, INSPECTION_LIMIT)
  assert.equal(desk.command('inspect', { id: 'A02' }).ok, true)

  // Handoff lists only actually opened accessions and the views used, no field values.
  const handoff = session.handoff()
  assert.equal(handoff.limit, INSPECTION_LIMIT)
  assert.deepEqual(handoff.opened.map(entry => entry.accession),
    ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A11', 'A14'])
  assert.deepEqual(handoff.opened.find(entry => entry.accession === 'A02').views,
    ['register', 'weighing'])
  assert.ok(handoff.opened.every(entry => Object.keys(entry).sort().join(',') === 'accession,views'))
  assert.equal(JSON.stringify(handoff).includes('weight'), false)
  assert.equal(desk.command('handoff').ok, true)
  assert.deepEqual(desk.command('handoff').record, handoff)
})

test('closing and re-enabling the preview restarts the inspection quota', () => {
  const desk = active('loan')
  for (const id of ['A01', 'A02', 'A03']) {
    assert.equal(desk.command('inspect', { id }).ok, true)
  }
  assert.equal(desk.preview.opened.size, 3)
  desk.close()
  assert.equal(desk.activate().ok, true)
  assert.ok(desk.preview instanceof PreviewSession)
  assert.equal(desk.preview.opened.size, 0)
  assert.deepEqual(desk.preview.handoff().opened, [])
  assert.equal(desk.command('inspect', { id: 'A01' }).ok, true)
  assert.deepEqual(desk.preview.handoff().opened.map(entry => entry.accession), ['A01'])
  assert.deepEqual(desk.preview.handoff().opened[0].views, ['register'])
})

test('views without the inspect capability never record an opened accession', () => {
  const desk = active('classic')
  assert.equal(desk.command('inspect', { id: 'A01' }).ok, false)
  assert.equal(desk.preview.opened.size, 0)
  assert.deepEqual(desk.preview.handoff().opened, [])
})

test('storage keeps reviewed, named documents and restoration does not enable them', () => {
  const desk = active('loan')
  assert.equal(desk.save('借展').ok, true)
  assert.equal(desk.save('借展').ok, false)
  assert.equal(desk.vault.describe('借展').version, 2)
  desk.edit(exampleText('classic'))
  desk.examine()
  assert.deepEqual(desk.compare('借展').changes.properties.map(item => item.key), ['version', 'title', 'start'])
  assert.equal(desk.restore('借展').valid, true)
  assert.equal(desk.status(), 'ready')
  assert.equal(desk.command('view', { id: 'weighing' }).ok, false)
  assert.equal(desk.vault.remove('借展').ok, true)
  assert.deepEqual(desk.vault.list().entries, [])
})

test('composer writes only a consistent contract bound to its original revision', () => {
  const desk = active('loan')
  const compose = new Composer(desk)
  assert.equal(compose.toggleColumn('accession', false), true)
  assert.equal(compose.commit().ok, false)
  compose.setOrder(null)
  compose.setPageSize(3)
  assert.equal(compose.commit().ok, true)
  assert.equal(desk.status(), 'ready')
  assert.equal(desk.activate().ok, true)
  assert.equal(desk.preview.visiblePage().items.length, 3)

  const old = new Composer(desk)
  desk.edit(exampleText('count'))
  assert.equal(old.commit().ok, false)
})

test('source outline uses locations and explains the matching version contract', () => {
  const outline = new Outline(exampleText('loan'))
  const node = outline.nodes.get('/views/1/groupBy')
  assert.equal(outline.atOffset(node.start).path, node.path)
  assert.equal(outline.search('groupBy')[0].path, node.path)
  assert.equal(outline.ancestors(node.path).length, 4)
  assert.match(classifyNode(node, outline), /枚举列/)
  assert.equal(new Outline('{').ordered.length, 0)
})
