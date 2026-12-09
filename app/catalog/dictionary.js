const kinds = {
  text: {
    formats: ['plain'],
    uses: ['show', 'order', 'detail']
  },
  enum: {
    formats: ['caption', 'code'],
    uses: ['show', 'order', 'filter', 'group', 'detail']
  },
  amount: {
    formats: ['integer', 'unit'],
    uses: ['show', 'order', 'filter', 'sum', 'detail']
  }
}

const descriptions = [
  { key: 'accession', title: '登记号', kind: 'text' },
  { key: 'name', title: '藏品', kind: 'text' },
  {
    key: 'zone', title: '展区', kind: 'enum',
    labels: { north: '北厅', west: '西厅', east: '东厅', reserve: '库房' }
  },
  {
    key: 'stage', title: '借展状态', kind: 'enum',
    labels: { held: '在库', planned: '已排期', transit: '交接中', onloan: '借展中' }
  },
  {
    key: 'medium', title: '材质', kind: 'enum',
    labels: { paper: '纸本', ceramic: '陶瓷', textile: '织物', wood: '木作' }
  },
  { key: 'pieces', title: '件数', kind: 'amount', unit: '件', minimum: 1, maximum: 999 },
  { key: 'weight', title: '实测重量', kind: 'amount', unit: '克', minimum: 0, maximum: 50000, nullable: true }
]

const library = new Map(descriptions.map(entry => [entry.key, entry]))

export function fieldKeys() {
  return [...library.keys()]
}

export function describeField(key) {
  const field = library.get(key)
  if (!field) return null
  return {
    ...field,
    labels: field.labels ? { ...field.labels } : null,
    uses: [...kinds[field.kind].uses],
    formats: [...kinds[field.kind].formats]
  }
}

export function knownValue(field, value) {
  if (value === null) return field.nullable === true
  switch (field.kind) {
    case 'text':
      return typeof value === 'string' && value.trim().length > 0
    case 'enum':
      return typeof value === 'string' && Object.hasOwn(field.labels, value)
    case 'amount':
      return Number.isSafeInteger(value) && value >= field.minimum && value <= field.maximum
    default:
      return false
  }
}

export function caption(field, value, format) {
  if (value === null) return '未测量'
  if (field.kind === 'enum' && format === 'caption') return field.labels[value]
  if (field.kind === 'amount' && format === 'unit') return String(value) + ' ' + field.unit
  return String(value)
}

export function compareValues(field, left, right) {
  if (left === right) return 0
  if (left === null) return 1
  if (right === null) return -1
  if (field.kind === 'amount') return left - right
  return left < right ? -1 : 1
}

export function fieldHelp(key) {
  const field = describeField(key)
  if (!field) return null
  let values
  if (field.kind === 'amount') {
    values = field.minimum + ' – ' + field.maximum + ' ' + field.unit
    if (field.nullable) values += '，或未测量'
  } else if (field.kind === 'enum') {
    values = Object.entries(field.labels).map(([code, label]) => code + '（' + label + '）').join('、')
  } else {
    values = '库房登记文本'
  }
  return { key, title: field.title, values, formats: field.formats, uses: field.uses }
}
