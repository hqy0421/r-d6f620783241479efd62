export function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export function heading(level, text) {
  return element('h' + level, null, text)
}

export function action(label, onClick, options = {}) {
  const button = element('button', options.primary ? 'primary' : '', label)
  button.type = 'button'
  button.disabled = Boolean(options.disabled)
  if (options.title) button.title = options.title
  if (options.id) button.id = options.id
  button.addEventListener('click', onClick)
  return button
}

export function selectField(label, items, current, callback) {
  const wrap = element('label', 'field')
  wrap.append(element('span', 'field-label', label))
  const input = element('select')
  for (const item of items) {
    const option = element('option', null, item.label)
    option.value = item.value
    input.append(option)
  }
  if (current !== undefined && current !== null) input.value = current
  if (callback) input.addEventListener('change', () => callback(input.value))
  wrap.append(input)
  return { wrap, input }
}

export function numberField(label, min, max) {
  const wrap = element('label', 'field')
  wrap.append(element('span', 'field-label', label))
  const input = element('input')
  input.type = 'number'
  input.step = '1'
  input.min = String(min)
  input.max = String(max)
  input.placeholder = String(min) + ' – ' + max
  wrap.append(input)
  return { wrap, input }
}

export function facts(entries) {
  const list = element('dl', 'facts')
  for (const [label, text] of entries) {
    const pair = element('div')
    pair.append(element('dt', null, label), element('dd', null, String(text)))
    list.append(pair)
  }
  return list
}

export function makeTable(labels, rows, caption = '') {
  const table = element('table')
  if (caption) table.append(element('caption', null, caption))
  const head = element('thead')
  const header = element('tr')
  for (const label of labels) {
    const th = element('th', null, label)
    th.scope = 'col'
    header.append(th)
  }
  head.append(header)
  const body = element('tbody')
  for (const row of rows) {
    const tr = element('tr')
    for (const value of row) {
      const td = element('td')
      if (value instanceof Node) td.append(value)
      else td.textContent = String(value)
      tr.append(td)
    }
    body.append(tr)
  }
  table.append(head, body)
  const scroll = element('div', 'table-scroll')
  scroll.append(table)
  return scroll
}

export function disclosure(label, ...children) {
  const section = element('details', 'disclosure')
  section.append(element('summary', null, label), ...children)
  return section
}

export function notice(text, problem = false) {
  const node = element('p', problem ? 'notice problem' : 'notice', text)
  node.setAttribute('role', problem ? 'alert' : 'status')
  return node
}

export function rowOf(...nodes) {
  const row = element('div', 'actions')
  row.append(...nodes)
  return row
}

export function describeAction(name) {
  const labels = {
    filter: '筛选', sort: '排序', members: '查看成员', inspect: '查看单件',
    group: '分组', sum: '求和', show: '显示', order: '比较', detail: '单件字段',
    column: '列', metric: '度量', 'initial-order': '初始排序'
  }
  return labels[name] ?? name
}
