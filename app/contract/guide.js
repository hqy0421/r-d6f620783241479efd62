import { describeField, fieldKeys } from '../catalog/dictionary.js'

const rootV1 = {
  title: '清单标题',
  columns: '内置字典字段。每列仅写一次，排列顺序就是预览列序。',
  pageSize: '每页记录数，1–12。'
}

const rootV2 = {
  title: '配置标题',
  fields: '声明字典中的字段用途、显示名和显示格式。',
  views: '声明 1–8 个预览视图。每个视图的标识在文档中唯一。',
  start: '选择已声明的入口视图。'
}

const viewRules = {
  id: '1–24 位，首位为小写英文字母，其余可用小写字母、数字或连字符。',
  title: '1–64 个可见字符，前后留白会被拒绝。',
  kind: 'sheet 是明细清单，ledger 是分组盘点。',
  columns: '只可引用具有 show 用途的已声明字段，同一列仅出现一次。',
  actions: '清单支持 filter、sort、inspect。盘点支持 filter、members、inspect。',
  pageSize: '每页记录数或分组数，1–12。',
  order: '清单的默认排序。必须启用 sort，且字段是有 order 用途的可见列。',
  groupBy: '分组盘点使用有 group 用途的可见枚举列。',
  measure: 'count 按记录计数。sum 累加具有 sum 用途的数值字段。'
}

const fieldRules = {
  key: '选择字典字段。同一字典字段仅声明一次。',
  label: '预览列名。列名在文档中唯一。',
  uses: '声明一个或多个字典允许的用途。',
  format: '显示格式属于有限集合。留空时采用字典的第一个格式。'
}

function dictionaryRule(key, property) {
  const base = fieldRules[property]
  const item = describeField(key)
  if (!item) return base
  if (property === 'uses') return base + ' ' + item.uses.join('、')
  if (property === 'format') return base + ' ' + item.formats.join('、')
  return base
}

function readField(node, outline, parts) {
  const fieldPath = '/fields/' + parts[1]
  const key = outline.nodes.get(fieldPath + '/key')?.value
  if (parts.length === 2) {
    return key ? '内置字段 ' + key + ' 的契约声明。' : '该声明需要 key 和 uses。'
  }
  const property = parts[2]
  if (property === 'key' && !fieldKeys().includes(node.value)) {
    return fieldRules.key + ' 字典包含 ' + fieldKeys().join('、') + '。'
  }
  return Object.hasOwn(fieldRules, property) ? dictionaryRule(key, property) : null
}

function readView(outline, parts) {
  const path = '/views/' + parts[1]
  const kind = outline.nodes.get(path + '/kind')?.value
  if (parts.length === 2) {
    if (kind === 'ledger') return '盘点视图需要 groupBy 与 measure。'
    if (kind === 'sheet') return '清单视图可声明默认排序。'
    return viewRules.kind
  }
  const property = parts[2]
  if (property === 'actions') {
    if (kind === 'ledger') return '支持 filter、members、inspect。inspect 需要同时启用 members。'
    if (kind === 'sheet') return '支持 filter、sort、inspect。每项操作需要至少一个符合用途的可见列。'
  }
  if (property === 'measure' && parts[3] === 'key') {
    if (outline.nodes.get(path + '/measure/op')?.value === 'count') {
      return '计数没有累计字段。'
    }
    return '选择有 sum 用途的已声明数值字段。'
  }
  if (property === 'order' && parts[3] === 'direction') return '方向只接受 asc 或 desc。'
  if (Object.hasOwn(viewRules, property)) return viewRules[property]
  return null
}

function explainReference(value, outline) {
  const prefix = '/views/'
  const view = outline.ordered.find(node =>
    node.path.startsWith(prefix) && /^\/views\/\d+\/id$/.test(node.path) && node.value === value
  )
  if (!view) return rootV2.start
  const title = outline.nodes.get(view.path.slice(0, -3) + '/title')?.value
  return title ? '入口指向“' + title + '”。' : rootV2.start
}

export function classifyNode(node, outline) {
  const version = outline.nodes.get('/version')
  if (node.path === '') {
    if (version?.shape !== 'number') return '根对象须显式声明数值版本。'
    if (version.value === '1') return '第一版只读清单。'
    if (version.value === '2') return '第二版多视图契约。'
    return '请选择已知的文档版本。'
  }
  if (node.path === '/version') return '使用数值 1 或 2。'
  if (version?.shape !== 'number') return null
  const [, key, index, ...rest] = node.path.split('/')
  if (version.value === '1' && Object.hasOwn(rootV1, key)) {
    if (key === 'columns' && index !== undefined) {
      const field = describeField(node.value)
      if (field) return '该列显示“' + field.title + '”。第一版没有筛选、排序和单件查看。'
    }
    return rootV1[key]
  }
  if (version.value !== '2' || !Object.hasOwn(rootV2, key)) return null
  if (key === 'fields' && index !== undefined) return readField(node, outline, [key, index, ...rest])
  if (key === 'views' && index !== undefined) return readView(outline, [key, index, ...rest])
  if (key === 'start') return explainReference(node.value, outline)
  return rootV2[key]
}
