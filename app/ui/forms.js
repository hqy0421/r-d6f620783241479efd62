import { element, action, selectField, rowOf } from './elements.js'

function applyInput(label, input, submit) {
  const field = element('label', 'field')
  field.append(element('span', 'field-label', label), input)
  const button = action('应用' + label, submit, { disabled: true })
  input.addEventListener('input', () => { button.disabled = false })
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !button.disabled) {
      event.preventDefault()
      submit()
    }
  })
  return rowOf(field, button)
}

export function textField(label, value, submit, limit = 64) {
  const input = element('input')
  input.type = 'text'
  input.value = value
  input.maxLength = limit
  return applyInput(label, input, () => submit(input.value))
}

export function boundedInteger(label, value, min, max, submit) {
  const input = element('input')
  input.type = 'number'
  input.value = String(value)
  input.min = String(min)
  input.max = String(max)
  input.step = '1'
  return applyInput(label, input, () => submit(input.valueAsNumber))
}

export function checkGroup(title, choices, selected, submit) {
  const group = element('fieldset', 'choice-group')
  group.append(element('legend', null, title))
  const values = new Set(selected)
  for (const choice of choices) {
    const wrap = element('label', 'check-field')
    const input = element('input')
    input.type = 'checkbox'
    input.checked = values.has(choice.value)
    input.addEventListener('change', () => {
      if (input.checked) values.add(choice.value)
      else values.delete(choice.value)
      submit(choices.map(option => option.value).filter(value => values.has(value)))
    })
    wrap.append(input, element('span', null, choice.label))
    group.append(wrap)
  }
  return group
}

export function reorderList(items, label, move) {
  const list = element('ol', 'reorder-list')
  for (const [index, item] of items.entries()) {
    const li = element('li')
    li.append(rowOf(
      element('span', null, label(item)),
      action('上移', () => move(index, -1), { disabled: index === 0 }),
      action('下移', () => move(index, 1), { disabled: index === items.length - 1 })
    ))
    list.append(li)
  }
  return list
}

export function optionWithUnknown(label, choices, value, submit) {
  const options = [...choices]
  if (!choices.some(option => option.value === value)) {
    options.unshift({
      value,
      label: value ? value + '（未绑定）' : '请指定'
    })
  }
  return selectField(label, options, value, submit).wrap
}
