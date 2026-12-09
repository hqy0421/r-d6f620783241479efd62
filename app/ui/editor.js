import { examples, exampleText } from '../../data/examples.js'
import { normalizeDocument } from '../contract/encode.js'
import { DocumentTransfer } from './transfer.js'
import { action, element, facts, heading, notice, rowOf, selectField } from './elements.js'

const statuses = {
  active: '预览已启用',
  draft: '待审查',
  ready: '可以启用',
  rejected: '文档已拒收'
}

export class EditorPanel {
  constructor(workspace, updated) {
    this.workspace = workspace
    this.updated = updated
    this.root = element('section', 'editor panel')
    this.root.setAttribute('aria-label', '配置编辑区')
    this.actions = element('div', 'actions')
    this.status = element('div', 'editor-status')
    this.status.setAttribute('aria-live', 'polite')
    this.text = element('textarea', 'document')
    this.text.id = 'document'
    this.text.spellcheck = false
    this.text.wrap = 'off'
    this.text.setAttribute('aria-label', '配置文档')
    this.text.value = workspace.text
    this.text.addEventListener('input', () => {
      workspace.edit(this.text.value)
      this.updated()
    })
    this.root.append(heading(2, '配置文档'), this.samplePicker(), this.text, this.actions, this.status)
    this.reviewButton = action('审查文档', () => {
      workspace.examine()
      this.updated()
    }, { id: 'review' })
    this.activateButton = action('启用预览', () => {
      workspace.activate()
      this.updated()
    }, { id: 'activate', primary: true })
    this.normalizeButton = action('规范化文档', () => {
      const result = normalizeDocument(workspace.text)
      if (!result.ok || result.text === workspace.text) return
      workspace.edit(result.text, '规范化')
      workspace.examine()
      this.syncText()
      this.updated()
    })
    this.actions.append(this.reviewButton, this.activateButton, this.normalizeButton)
    this.issueIndex = 0
    this.issuePanel = element('section', 'issue-panel')
    this.transfer = new DocumentTransfer(workspace)
    this.root.append(this.issuePanel, this.transfer.root)
    this.refresh()
  }

  samplePicker() {
    const choices = examples.map(example => ({ label: example.title, value: example.id }))
    const { input, wrap } = selectField('内置样本', choices)
    input.id = 'sample'
    const load = action('载入样本', () => {
      this.workspace.edit(exampleText(input.value), input.selectedOptions[0].textContent)
      this.syncText()
      this.updated()
    })
    const file = element('input')
    file.type = 'file'
    file.accept = '.json,application/json'
    file.setAttribute('aria-label', '打开本地配置文件')
    file.addEventListener('change', async () => {
      const selected = file.files[0]
      file.value = ''
      if (!selected) return
      if (selected.size > 131072) {
        this.status.replaceChildren(notice('文件超过本地读取上限。', true))
        return
      }
      const revision = this.workspace.revision
      try {
        const bytes = await selected.arrayBuffer()
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        if (this.workspace.revision !== revision) {
          this.status.replaceChildren(notice('读取时草稿已变更，请重新打开文件。', true))
          return
        }
        this.workspace.edit(text, selected.name)
        this.syncText()
        this.updated()
      } catch {
        this.status.replaceChildren(notice('无法读取 UTF-8 配置文件。', true))
      }
    })
    return rowOf(wrap, load, file)
  }

  syncText() {
    this.text.value = this.workspace.text
    this.text.setSelectionRange(0, 0)
    this.issueIndex = 0
  }

  locate(issue) {
    const text = this.text
    text.focus()
    text.setSelectionRange(issue.start, issue.end)
    const style = getComputedStyle(text)
    const height = parseFloat(style.lineHeight) || 20
    text.scrollTop = Math.max(0, (issue.line - 3) * height)
  }

  issueDetail(issues) {
    const issue = issues[this.issueIndex]
    const excerpt = this.workspace.review.source.excerpt(issue.start)
    const sample = element('pre', 'excerpt')
    sample.textContent = (excerpt.clippedLeft ? '…' : '') + excerpt.text +
      '\n' + ' '.repeat(excerpt.caret + Number(excerpt.clippedLeft)) + '^'
    const change = delta => {
      this.issueIndex += delta
      this.showIssues(issues)
      this.locate(issues[this.issueIndex])
    }
    return [
      heading(3, '问题 ' + (this.issueIndex + 1) + ' / ' + issues.length),
      element('p', 'issue-message', issue.message),
      facts([['位置', issue.line + ':' + issue.column], ['字段', issue.path || '/'], ['类别', issue.code]]),
      sample,
      rowOf(
        action('上一项', () => change(-1), { disabled: this.issueIndex === 0 }),
        action('定位原文', () => this.locate(issue)),
        action('下一项', () => change(1), { disabled: this.issueIndex === issues.length - 1 })
      )
    ]
  }

  showIssues(issues) {
    if (!issues.length) {
      this.issuePanel.replaceChildren()
      this.issueIndex = 0
      return
    }
    this.issueIndex = Math.min(this.issueIndex, issues.length - 1)
    this.issuePanel.replaceChildren(...this.issueDetail(issues))
  }

  refresh() {
    const state = this.workspace.status()
    this.status.dataset.state = state
    this.status.textContent = statuses[state] + ' · ' + this.workspace.origin +
      ' · ' + this.workspace.text.length + ' / 32768'
    this.activateButton.disabled = !this.workspace.current() || Boolean(this.workspace.preview)
    this.normalizeButton.disabled = !this.workspace.current()
    this.transfer.refresh()
    this.showIssues(this.workspace.review?.issues ?? [])
  }
}
