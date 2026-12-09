import { fieldKeys, describeField } from '../catalog/dictionary.js'
import { action, element, heading, describeAction, rowOf, selectField, disclosure } from './elements.js'
import { boundedInteger, checkGroup, optionWithUnknown, reorderList, textField } from './forms.js'

function labelFor(composer, key) {
  return composer.field(key)?.label ?? describeField(key)?.title ?? key
}

function columnsOf(composer, update) {
  const selected = composer.classic ? composer.draft.columns : composer.view.columns
  const keys = composer.classic ? fieldKeys() : composer.draft.fields.map(field => field.key)
  const union = [...new Set([...keys, ...selected])]
  const options = union.map(key => ({
    value: key,
    label: labelFor(composer, key)
  }))
  const body = element('section', 'form-block')
  const checks = checkGroup('列绑定', options, selected, values => {
    const wanted = new Set(values)
    for (const option of options) {
      const has = selected.includes(option.value)
      if (has !== wanted.has(option.value)) composer.toggleColumn(option.value, wanted.has(option.value))
    }
    update()
  })
  const reorder = reorderList(selected, key => labelFor(composer, key), (index, delta) => {
    composer.moveColumn(index, delta)
    update()
  })
  body.append(checks, heading(4, '显示次序'), reorder)
  return body
}

function eligible(composer, use, visibleOnly) {
  return composer.draft.fields
    .filter(field => field.uses.includes(use) && (!visibleOnly || composer.view.columns.includes(field.key)))
    .map(field => ({ value: field.key, label: field.label }))
}

function orderForm(composer, update) {
  const group = element('div', 'form-block')
  const order = composer.view.order
  const keys = eligible(composer, 'order', true)
  const change = key => {
    composer.setOrder(key ? { key, direction: order?.direction ?? 'asc' } : null)
    update()
  }
  const candidates = [{ value: '', label: '无默认排序' }, ...keys]
  group.append(
    heading(4, '初始排序'),
    optionWithUnknown('排序字段', candidates, order?.key ?? '', change)
  )
  if (order) {
    const direction = selectField('方向', [
      { value: 'asc', label: '升序' },
      { value: 'desc', label: '降序' }
    ], order.direction, val => {
      composer.setOrder({ key: order.key, direction: val })
      update()
    })
    group.append(direction.wrap)
  }
  return group
}

function metricForm(composer, update) {
  const measure = composer.view.measure
  const body = element('div', 'form-block')
  const group = optionWithUnknown('分组字段', eligible(composer, 'group', true), composer.view.groupBy, key => {
    composer.updateView({ groupBy: key })
    update()
  })
  const choice = selectField('度量', [
    { value: 'count', label: '登记数' },
    { value: 'sum', label: '累计数量' }
  ], measure.op, op => {
    const first = eligible(composer, 'sum', false)[0]
    composer.setMetric(op === 'count' ? { op } : { op, key: first?.value ?? '' })
    update()
  })
  body.append(heading(4, '盘点定义'), group, choice.wrap)
  if (measure.op === 'sum') {
    body.append(optionWithUnknown('累计字段', eligible(composer, 'sum', false), measure.key, key => {
      composer.setMetric({ op: 'sum', key })
      update()
    }))
  }
  return body
}

function viewPicker(composer, update) {
  const group = element('div', 'form-block')
  const choices = composer.activeViews().map(view => ({
    value: String(view.index),
    label: view.title
  }))
  const select = selectField('编排视图', choices, String(composer.selectedView), value => {
    composer.selectView(Number(value))
    update()
  })
  const add = kind => {
    composer.addView(kind)
    update()
  }
  const room = composer.draft.views.length < 8
  const controls = rowOf(
    action('添加清单', () => add('sheet'), { disabled: !room }),
    action('添加盘点', () => add('ledger'), { disabled: !room }),
    action('删除当前视图', () => {
      composer.removeView()
      update()
    }, { disabled: choices.length === 1 })
  )
  group.append(select.wrap, controls)
  return group
}

export function viewForm(composer, update) {
  const body = element('section', 'form-block')
  if (composer.classic) {
    body.append(
      heading(3, '第一版清单'),
      boundedInteger('每页记录', composer.draft.pageSize, 1, 12, value => {
        composer.setPageSize(value)
        update()
      }),
      columnsOf(composer, update)
    )
    return body
  }
  body.append(heading(3, '视图编排'), viewPicker(composer, update))
  const view = composer.view
  const change = values => {
    composer.updateView(values)
    update()
  }
  body.append(
    textField('视图标识', view.id, id => change({ id }), 24),
    textField('视图标题', view.title, title => change({ title })),
    boundedInteger('每页记录', view.pageSize, 1, 12, pageSize => change({ pageSize }))
  )
  const actions = composer.availableActions().map(value => ({ value, label: describeAction(value) }))
  body.append(checkGroup('操作', actions, view.actions, next => {
    composer.setActions(next)
    update()
  }))
  const columns = disclosure('视图列与次序', columnsOf(composer, update))
  columns.open = true
  body.append(columns)
  if (view.kind === 'ledger') body.append(metricForm(composer, update))
  else body.append(orderForm(composer, update))
  return body
}
