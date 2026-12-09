const fields = [
  { key: 'accession', uses: ['show', 'detail', 'order'] },
  { key: 'name', uses: ['show', 'detail'] },
  { key: 'zone', uses: ['show', 'group', 'filter', 'detail'] },
  { key: 'stage', uses: ['show', 'group', 'filter', 'order'] },
  { key: 'pieces', uses: ['show', 'sum', 'order', 'filter', 'detail'], format: 'unit' },
  { key: 'weight', uses: ['show', 'sum', 'order', 'filter', 'detail'], format: 'unit' }
]

const sheet = {
  id: 'register', title: '借展清单', kind: 'sheet',
  columns: ['accession', 'name', 'zone', 'stage', 'pieces', 'weight'],
  actions: ['filter', 'sort', 'inspect'], pageSize: 5,
  order: { key: 'accession', direction: 'asc' }
}

const ledger = {
  id: 'weighing', title: '分区盘点', kind: 'ledger',
  columns: ['name', 'zone', 'weight'], actions: ['filter', 'members', 'inspect'],
  groupBy: 'zone', measure: { op: 'sum', key: 'weight' }, pageSize: 4
}

export const examples = [
  {
    id: 'loan', title: '借展登记',
    document: { version: 2, title: '馆藏借展', fields, views: [sheet, ledger], start: 'register' }
  },
  {
    id: 'count', title: '状态盘点',
    document: {
      version: 2, title: '借展状态盘点', fields,
      views: [{ ...ledger, id: 'stages', title: '按状态计数', columns: ['stage', 'name', 'pieces'],
        groupBy: 'stage', measure: { op: 'count' }, pageSize: 3 }], start: 'stages'
    }
  },
  {
    id: 'classic', title: '第一版清单',
    document: { version: 1, title: '简式目录', columns: ['accession', 'name', 'medium'], pageSize: 6 }
  }
]

export function exampleText(id) {
  const example = examples.find(item => item.id === id)
  if (!example) throw new RangeError('Unknown configuration example.')
  return JSON.stringify(example.document, null, 2)
}
