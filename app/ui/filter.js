import { action, disclosure, element, numberField, rowOf, selectField } from './elements.js'

function categoryControl(field, submit) {
  const choices = field.choices.map(item => ({
    value: item.value, label: item.label + '（' + item.count + '）'
  }))
  const { input, wrap } = selectField('取值', choices)
  const apply = action('应用条件', () => submit({ equal: input.value }))
  return rowOf(wrap, apply)
}

function amountControl(field, submit, warn) {
  const min = numberField('下限（' + field.unit + '）', field.minimum, field.maximum)
  const max = numberField('上限（' + field.unit + '）', field.minimum, field.maximum)
  const apply = action('应用区间', () => {
    const value = {}
    for (const [key, control] of [['min', min], ['max', max]]) {
      if (!control.input.validity.valid) {
        warn('请输入字典范围内的整数。')
        return
      }
      if (control.input.value !== '') value[key] = control.input.valueAsNumber
    }
    if (!Object.keys(value).length) {
      warn('至少填写一个边界。')
      return
    }
    submit(value)
  })
  return rowOf(min.wrap, max.wrap, apply)
}

export function filterPanel(snapshot, invoke, warn) {
  if (!snapshot.filterOptions.length) return null
  const body = element('div', 'filter-body')
  const controls = element('div')
  const choices = snapshot.filterOptions.map(option => ({ value: option.key, label: option.label }))
  const choose = key => {
    const field = snapshot.filterOptions.find(option => option.key === key)
    const submit = value => invoke('filter', { key, value })
    controls.replaceChildren(field.kind === 'enum'
      ? categoryControl(field, submit)
      : amountControl(field, submit, warn))
  }
  const { wrap } = selectField('筛选字段', choices, choices[0].value, choose)
  choose(choices[0].value)
  body.append(wrap, controls)
  const panel = disclosure('筛选藏品', body)
  panel.open = snapshot.filters.length > 0
  if (snapshot.filters.length) {
    const chips = element('div', 'chips')
    for (const item of snapshot.filters) {
      chips.append(action(item.label + ' ×', () => invoke('removeFilter', { key: item.key }), {
        title: '移除条件 ' + item.label
      }))
    }
    panel.append(chips)
  }
  return panel
}

export function sortPanel(snapshot, invoke) {
  if (!snapshot.sorts.length) return null
  const choices = snapshot.sorts.map(item => ({ value: item.key, label: item.label }))
  const field = selectField('排序字段', choices, snapshot.order?.key)
  const direction = selectField('方向', [
    { value: 'asc', label: '升序' },
    { value: 'desc', label: '降序' }
  ], snapshot.order?.direction ?? 'asc')
  const submit = action('应用排序', () => {
    invoke('sort', { key: field.input.value, direction: direction.input.value })
  })
  const label = snapshot.order
    ? '排序 · ' + choices.find(option => option.value === snapshot.order.key).label
    : '设置排序'
  return disclosure(label, rowOf(field.wrap, direction.wrap, submit))
}
