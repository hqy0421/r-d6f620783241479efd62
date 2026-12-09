import { Outline } from '../reader/outline.js'
import { classifyNode } from '../contract/guide.js'
import { action, element, facts, heading, notice, rowOf } from './elements.js'

export class OutlinePanel {
  constructor(workspace, editor) {
    this.workspace = workspace
    this.editor = editor
    this.root = element('section', 'panel')
    this.trail = element('nav', 'actions')
    this.trail.setAttribute('aria-label', '文档节点位置')
    this.children = element('div')
    this.results = element('div')
    this.query = element('input')
    this.query.type = 'search'
    this.query.placeholder = '字段名或值'
    this.query.setAttribute('aria-label', '查找配置节点')
    this.query.addEventListener('input', () => this.search())
    this.revision = null
    this.root.append(
      heading(2, '原文定位'),
      rowOf(this.query, action('跟随编辑光标', () => this.follow())),
      this.results, this.trail, this.children
    )
  }

  refresh() {
    if (this.revision === this.workspace.revision) return
    this.outline = new Outline(this.workspace.text)
    this.revision = this.workspace.revision
    this.results.replaceChildren()
    this.trail.replaceChildren()
    this.query.value = ''
    if (this.outline.problem) {
      this.children.replaceChildren(notice(this.outline.problem.message, true))
      return
    }
    this.open('')
  }

  follow() {
    this.refresh()
    const node = this.outline.atOffset(this.editor.text.selectionStart)
    if (node) this.open(node.path)
  }

  search() {
    const matches = this.outline.search(this.query.value)
    this.results.replaceChildren()
    if (!this.query.value.trim()) return
    if (!matches.length) {
      this.results.append(notice('没有匹配的字段或值。'))
      return
    }
    const list = element('ul', 'node-list')
    for (const node of matches) {
      const li = element('li')
      li.append(action(node.path || '/', () => this.open(node.path)))
      list.append(li)
    }
    this.results.append(list)
  }

  open(path) {
    const node = this.outline.nodes.get(path)
    if (!node) return
    this.trail.replaceChildren()
    for (const ancestor of this.outline.ancestors(path)) {
      this.trail.append(action(ancestor.name, () => this.open(ancestor.path), { disabled: ancestor.path === path }))
    }
    this.children.replaceChildren(facts([
      ['类型', node.shape],
      ['内容', node.value],
      ['原文位置', node.line + ':' + node.column]
    ]))
    const help = classifyNode(node, this.outline)
    if (help) this.children.append(notice(help))
    this.children.append(action('选中原文', () => this.editor.locate(node)))
    if (node.children.length) {
      const list = element('ul', 'node-list')
      for (const child of node.children) {
        const item = this.outline.nodes.get(child)
        const li = element('li')
        li.append(action(item.name + ' · ' + item.value, () => this.open(child)))
        list.append(li)
      }
      this.children.append(list)
    }
  }
}
