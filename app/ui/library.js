import { action, element, facts, heading, makeTable, notice, rowOf } from './elements.js'

function changeRows(items) {
  return items.map(item => {
    const labels = { added: '新增', removed: '移除', edited: '修改' }
    return [item.key, labels[item.kind], item.changed.join('、') || '整项']
  })
}

function comparison(result) {
  const body = element('div', 'comparison')
  body.append(heading(3, '从“' + result.name + '”到当前草稿'))
  const { fields, views, properties, impacted } = result.changes
  if (!fields.length && !views.length && !properties.length) {
    body.append(notice('两份配置的生效契约一致。'))
    return body
  }
  if (properties.length) {
    body.append(makeTable(['属性', '存档', '草稿'], properties.map(item => [item.key, item.before, item.after])))
  }
  if (fields.length) {
    body.append(heading(4, '字段变化'), makeTable(['字段', '状态', '内容'], changeRows(fields)))
  }
  if (views.length) {
    body.append(heading(4, '视图变化'), makeTable(['视图', '状态', '内容'], changeRows(views)))
  }
  if (impacted.length) body.append(element('p', 'hint', '涉及视图：' + impacted.join('、')))
  return body
}

export class LibraryPanel {
  constructor(workspace, restored) {
    this.workspace = workspace
    this.restored = restored
    this.root = element('section', 'panel library')
    this.message = element('div')
    this.list = element('div')
    this.body = element('div')
    this.name = element('input')
    this.name.type = 'text'
    this.name.maxLength = 32
    this.name.setAttribute('aria-label', '存档名称')
    this.name.placeholder = '存档名称'
    this.save = action('保存副本', () => this.saveCopy())
    this.root.append(heading(2, '本地副本'), rowOf(this.name, this.save), this.message, this.list, this.body)
    this.lastRevision = null
    this.lastReady = null
    this.refresh()
  }

  notify(result, success) {
    this.message.replaceChildren(notice(result.ok ? success : result.reason, !result.ok))
  }

  saveCopy() {
    const result = this.workspace.save(this.name.value)
    this.notify(result, '已保存配置副本。')
    if (result.ok) {
      this.name.value = ''
      this.showList()
    }
  }

  describe(name) {
    const info = this.workspace.vault.describe(name)
    if (!info.ok) {
      this.notify(info)
      return
    }
    this.body.replaceChildren(
      heading(3, name),
      facts([
        ['文档', info.title],
        ['版本', info.version],
        ['字段', info.fields.join('、')],
        ['视图', info.views.join('、')],
        ['保存时间', new Date(info.saved).toLocaleString()]
      ])
    )
  }

  compare(name) {
    const result = this.workspace.compare(name)
    if (result.ok) this.body.replaceChildren(comparison(result))
    else this.notify(result)
  }

  load(name) {
    const result = this.workspace.restore(name)
    this.notify(result, '副本已载入并重新审查。')
    if (result.ok) this.restored()
  }

  askRemove(name) {
    const prompt = element('p', null, '删除本浏览器中的“' + name + '”？')
    const remove = action('确认删除', () => {
      const result = this.workspace.vault.remove(name)
      this.notify(result, '已移除副本。')
      this.body.replaceChildren()
      this.showList()
    })
    this.body.replaceChildren(prompt, rowOf(remove, action('取消', () => this.body.replaceChildren())))
  }

  showList() {
    const result = this.workspace.vault.list()
    if (!result.ok) {
      this.list.replaceChildren(notice(result.reason, true))
      return
    }
    if (!result.entries.length) {
      this.list.replaceChildren(element('p', 'empty', '本浏览器尚无配置副本。'))
      return
    }
    const rows = result.entries.map(item => {
      const commands = rowOf(
        action('摘要', () => this.describe(item.name), { disabled: item.damaged }),
        action('与草稿比较', () => this.compare(item.name), { disabled: item.damaged || !this.workspace.current() }),
        action('载入', () => this.load(item.name), { disabled: item.damaged }),
        action('删除', () => this.askRemove(item.name))
      )
      return [item.name, item.damaged ? '格式异常' : item.length, commands]
    })
    this.list.replaceChildren(makeTable(['名称', '字符数', '操作'], rows))
  }

  refresh(force = false) {
    const revision = this.workspace.revision
    const ready = this.workspace.current()
    this.save.disabled = !ready
    if (force || revision !== this.lastRevision || ready !== this.lastReady) {
      this.body.replaceChildren()
      this.showList()
    }
    this.lastRevision = revision
    this.lastReady = ready
  }
}
