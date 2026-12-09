import { fieldHelp, fieldKeys } from '../catalog/dictionary.js'
import { element, facts, heading, makeTable, disclosure, describeAction } from './elements.js'

function viewCard(view) {
  const card = element('article', 'view-card')
  const name = view.title + (view.start ? ' · 初始视图' : '')
  const entries = [
    ['标识', view.id],
    ['类型', view.kind === 'sheet' ? '明细清单' : '分组盘点'],
    ['每页', view.size],
    ['可见列', view.fields.join('、')],
    ['允许操作', view.actions.map(describeAction).join('、') || '只读'],
    ['单件查看', view.details.join('、') || '关闭']
  ]
  if (view.metric) entries.push(['盘点口径', view.metric])
  if (view.order) entries.push(['默认次序', view.order])
  card.append(heading(4, name), facts(entries))
  return card
}

function bindingTable(fields) {
  const rows = fields.filter(field => field.declared).map(field => {
    const list = element('ul', 'compact')
    for (const view of field.views) {
      const entry = view.title + ' · ' + view.operations.map(describeAction).join('、')
      list.append(element('li', null, entry))
    }
    if (!list.childElementCount) list.append(element('li', null, '尚未绑定'))
    return [field.key, field.label, field.uses.map(describeAction).join('、'), list]
  })
  return makeTable(['字段', '显示名', '声明用途', '视图使用位置'], rows)
}

export function reviewPanel(workspace) {
  const root = element('section', 'panel')
  root.append(heading(2, '契约审查'))
  const { status, card } = workspace.summary()
  if (!card) {
    const message = status === 'draft' ? '审查草稿后可核对字段与视图。' : '请按编辑区标出的位置修订。'
    root.append(element('p', 'empty', message))
    return root
  }
  root.append(heading(3, card.title))
  root.append(facts([
    ['版本', card.version],
    ['声明字段', card.fieldCount],
    ['视图', card.viewCount],
    ['入口', card.start]
  ]))
  if (card.unused.length) {
    root.append(element('p', 'hint', '未被视图引用的声明：' + card.unused.join('、')))
  }
  const views = card.views.map(viewCard)
  root.append(disclosure('视图契约', ...views))
  root.append(disclosure('字段引用', bindingTable(card.fields)))
  return root
}

export function catalogPanel(collection) {
  const root = element('section', 'panel')
  root.append(heading(2, '库房字典'))
  const inventory = new Map(collection.inventory().map(row => [row.key, row]))
  for (const key of fieldKeys()) {
    const info = fieldHelp(key)
    const stats = inventory.get(key)
    const entries = [
      ['标识', key],
      ['取值', info.values],
      ['格式', info.formats.join('、')],
      ['支持用途', info.uses.map(describeAction).join('、')],
      ['已登记', stats.measured + ' / ' + collection.size],
      ['不同取值', stats.distinct]
    ]
    if (stats.range) entries.push(['实测范围', stats.range.join(' – ')])
    if (stats.missing) entries.push(['缺测记录', stats.missing])
    const body = [facts(entries)]
    if (stats.kind === 'enum') {
      const rows = collection.distribution(key).map(item => [item.value, item.label, item.count])
      body.push(makeTable(['键', '名称', '登记数'], rows))
    }
    root.append(disclosure(info.title + ' · ' + key, ...body))
  }
  return root
}
