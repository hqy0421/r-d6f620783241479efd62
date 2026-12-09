import { action, element, facts, heading, makeTable, notice, rowOf, selectField, disclosure, describeAction } from './elements.js'
import { filterPanel, sortPanel } from './filter.js'
import { HandoffPanel } from './handoff.js'

function renderGroups(snapshot, invoke) {
  const rows = snapshot.page.items.map(item => {
    const members = action('打开成员', () => invoke('group', { key: item.key }), { disabled: !item.open })
    members.dataset.group = item.key
    return [item.label, item.count, item.text, item.absent, members]
  })
  return makeTable(['分组', '记录数', snapshot.metric, '未计量', '成员'], rows)
}

function renderRecords(snapshot, invoke) {
  const labels = snapshot.columns.map(column => column.label)
  if (snapshot.canInspect) labels.push('查看')
  const rows = snapshot.page.items.map(item => {
    const cells = item.cells.map(cell => element('span', cell.missing ? 'missing' : '', cell.text))
    if (snapshot.canInspect) {
      const inspect = action('单件', () => invoke('inspect', { id: item.id }))
      inspect.dataset.inspect = item.id
      cells.push(inspect)
    }
    return cells
  })
  if (!rows.length) return notice('当前条件下没有藏品。')
  return makeTable(labels, rows, snapshot.groupLabel ? snapshot.groupLabel + '成员' : '')
}

function pagination(page, invoke) {
  const panel = element('nav', 'pagination')
  panel.setAttribute('aria-label', '结果分页')
  const previous = action('上一页', () => invoke('page', { number: page.number - 1 }), { disabled: !page.previous })
  const next = action('下一页', () => invoke('page', { number: page.number + 1 }), { disabled: !page.next })
  next.id = 'next-page'
  const count = page.first + '–' + page.last + ' / ' + page.total + ' · 第 ' + page.number + ' / ' + page.pages + ' 页'
  panel.append(previous, element('span', null, count), next)
  return panel
}

function detailCard(detail, invoke) {
  const card = element('aside', 'detail-card')
  card.setAttribute('aria-label', '单件查看')
  card.append(heading(4, '单件查看'))
  card.append(facts(detail.cells.map(cell => [cell.label, cell.text])))
  card.append(action('收起单件', () => invoke('dismiss', {})))
  return card
}

export class PreviewPanel {
  constructor(workspace, updated) {
    this.workspace = workspace
    this.updated = updated
    this.handoff = new HandoffPanel(workspace)
    this.root = element('section', 'panel preview')
    this.root.id = 'preview'
    this.message = element('div')
    this.invoke = (name, args) => {
      const result = workspace.command(name, args)
      if (!result.ok) {
        this.warn(result.reason)
        return
      }
      this.render()
    }
  }

  warn(reason) {
    this.message.replaceChildren(notice(reason, true))
  }

  render() {
    const root = this.root
    root.replaceChildren(heading(2, '配置预览'), this.message)
    this.message.replaceChildren()
    if (!this.workspace.preview) {
      root.append(element('p', 'empty', '启用通过审查的配置后，在这里操作藏品。'))
      return
    }
    const snapshot = this.workspace.preview.snapshot()
    const views = snapshot.views.map(view => ({ value: view.id, label: view.title }))
    const picker = selectField('当前视图', views, snapshot.view, id => this.invoke('view', { id }))
    picker.input.id = 'view'
    const stop = action('关闭预览', () => {
      this.workspace.close()
      this.updated()
    })
    root.append(rowOf(picker.wrap, stop))
    const filter = filterPanel(snapshot, this.invoke, reason => this.warn(reason))
    if (filter) root.append(filter)
    const sort = sortPanel(snapshot, this.invoke)
    if (sort) root.append(sort)
    if (snapshot.groupLabel) {
      root.append(rowOf(heading(3, snapshot.groupLabel), action('返回分组', () => this.invoke('back'))))
    }
    root.append(snapshot.groups ? renderGroups(snapshot, this.invoke) : renderRecords(snapshot, this.invoke))
    root.append(pagination(snapshot.page, this.invoke))
    if (snapshot.detail) root.append(detailCard(snapshot.detail, this.invoke))
    this.handoff.render(snapshot)
    root.append(this.handoff.root)
    const access = snapshot.permissions.map(field => [
      field.label,
      field.operations.map(describeAction).join('、')
    ])
    root.append(disclosure('本视图的字段能力', makeTable(['字段', '可用操作'], access)))
  }
}
