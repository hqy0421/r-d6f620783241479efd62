import { Composer } from '../desk/composer.js'
import { fieldKeys, describeField } from '../catalog/dictionary.js'
import { action, element, heading, describeAction, rowOf, selectField, notice, disclosure } from './elements.js'
import { checkGroup, optionWithUnknown, textField } from './forms.js'
import { viewForm } from './view-form.js'

function fieldCard(composer, key, refresh) {
  const field = composer.field(key)
  const dictionary = describeField(key)
  const update = changes => {
    composer.updateField(key, changes)
    refresh()
  }
  const formats = dictionary.formats.map(value => ({ value, label: value }))
  const format = selectField('显示格式', formats, field.format, value => update({ format: value }))
  const uses = dictionary.uses.map(value => ({ value, label: describeAction(value) }))
  const body = element('section', 'form-block')
  body.append(
    heading(4, key + ' · ' + dictionary.title),
    textField('字段标题', field.label, label => update({ label })),
    format.wrap,
    checkGroup('声明用途', uses, field.uses, selected => update({ uses: selected })),
    action('移除声明', () => {
      composer.removeField(key)
      refresh(true)
    })
  )
  return body
}

function fieldForm(composer, refresh) {
  const body = element('section', 'form-block')
  const options = fieldKeys().filter(key => !composer.field(key)).map(key => ({
    value: key,
    label: describeField(key).title
  }))
  body.append(heading(3, '字段声明'))
  if (options.length) {
    const select = selectField('新增字典字段', options)
    body.append(rowOf(select.wrap, action('添加字段', () => {
      composer.addField(select.input.value)
      refresh(true)
    })))
  }
  for (const field of composer.draft.fields) {
    const details = disclosure(field.label + ' · ' + field.key, fieldCard(composer, field.key, refresh))
    details.dataset.field = field.key
    body.append(details)
  }
  return body
}

function showProblems(composer) {
  if (composer.review.ok) return notice('编排已满足文档契约，可以写入原文。')
  const body = element('section', 'issue-panel')
  body.append(heading(3, '未解决的问题（' + composer.review.issues.length + '）'))
  const list = element('ul', 'compact')
  for (const issue of composer.review.issues) {
    list.append(element('li', null, issue.path + ' · ' + issue.message))
  }
  body.append(list)
  return body
}

export class ComposerPanel {
  constructor(workspace, applied) {
    this.workspace = workspace
    this.applied = applied
    this.root = element('section', 'panel composer')
    this.composer = null
    this.body = element('div')
    this.message = element('div')
    this.root.append(heading(2, '配置编排'), this.body, this.message)
  }

  refresh() {
    if (this.composer && this.composer.originalRevision !== this.workspace.revision) {
      this.composer = null
      this.message.replaceChildren(notice('原文变更，旧编排已经结束。'))
    }
    if (this.composer) {
      this.render()
      return
    }
    this.body.replaceChildren(element('p', 'hint', '基于已审查的契约编排字段与视图，完成后写回编辑区。'))
    this.body.append(action('开始编排', () => {
      this.composer = new Composer(this.workspace)
      this.message.replaceChildren()
      this.render()
    }, { disabled: !this.workspace.current() }))
  }

  render() {
    const composer = this.composer
    const expanded = [...this.body.querySelectorAll('details[open][data-field]')].map(item => item.dataset.field)
    const update = () => this.render()
    const general = element('section', 'form-block')
    general.append(
      heading(3, '基本配置 · 版本 ' + composer.draft.version),
      textField('文档标题', composer.draft.title, title => {
        composer.setTitle(title)
        update()
      })
    )
    if (!composer.classic) {
      const views = composer.activeViews().map(view => ({ value: view.id, label: view.title }))
      general.append(optionWithUnknown('入口视图', views, composer.draft.start, id => {
        composer.setStart(id)
        update()
      }))
    }
    const sections = [showProblems(composer), general]
    if (!composer.classic) sections.push(fieldForm(composer, update))
    sections.push(viewForm(composer, update))
    const source = element('pre', 'generated-source', composer.text)
    sections.push(disclosure('生成的配置文本', source))
    sections.push(rowOf(
      action('写入编辑区', () => {
        const result = composer.commit()
        if (result.ok) {
          this.composer = null
          this.message.replaceChildren(notice('已将编排写回编辑区。'))
          this.applied()
        } else this.message.replaceChildren(notice(result.reason, true))
      }, { primary: true, disabled: !composer.review.ok }),
      action('退出编排', () => {
        this.composer = null
        this.message.replaceChildren()
        this.refresh()
      })
    ))
    this.body.replaceChildren(...sections)
    for (const detail of this.body.querySelectorAll('[data-field]')) {
      detail.open = expanded.includes(detail.dataset.field)
    }
  }
}
