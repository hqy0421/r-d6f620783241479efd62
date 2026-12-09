import { exampleText } from '../../data/examples.js'
import { CopyVault } from '../desk/vault.js'
import { Workspace } from '../desk/workspace.js'
import { EditorPanel } from './editor.js'
import { PreviewPanel } from './preview.js'
import { LibraryPanel } from './library.js'
import { OutlinePanel } from './outline.js'
import { ComposerPanel } from './composer.js'
import { reviewPanel, catalogPanel } from './review.js'
import { action, element, heading } from './elements.js'

function storage() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

class Workbench {
  constructor(root) {
    this.root = root
    this.workspace = new Workspace(exampleText('loan'), new CopyVault(storage()))
    this.editor = new EditorPanel(this.workspace, () => this.update())
    this.preview = new PreviewPanel(this.workspace, () => this.update())
    this.library = new LibraryPanel(this.workspace, () => {
      this.editor.syncText()
      this.update()
    })
    this.outline = new OutlinePanel(this.workspace, this.editor)
    this.composer = new ComposerPanel(this.workspace, () => {
      this.editor.syncText()
      this.update()
    })
    this.catalog = catalogPanel(this.workspace.collection)
    this.side = element('div', 'side')
    this.navigation = element('nav', 'tabs')
    this.navigation.setAttribute('aria-label', '工作区')
    this.sections = new Map([
      ['preview', '预览'], ['review', '审查结果'], ['outline', '原文定位'],
      ['catalog', '字段字典'], ['copies', '本地副本'], ['composer', '配置编排']
    ])
    this.buttons = new Map()
    for (const [id, label] of this.sections) {
      const button = action(label, () => this.switchTo(id))
      button.dataset.tab = id
      this.buttons.set(id, button)
      this.navigation.append(button)
    }
    const header = element('header', 'masthead')
    header.append(heading(1, 'SchemaFence'), element('p', null, '馆藏借展配置校验台'))
    const aside = element('div', 'workspace-right')
    aside.append(this.navigation, this.side)
    const main = element('main', 'layout')
    main.append(this.editor.root, aside)
    root.replaceChildren(header, main)
    this.current = 'preview'
    this.update()
    window.addEventListener('storage', () => this.library.refresh(true))
  }

  switchTo(id) {
    if (!this.sections.has(id)) return
    this.current = id
    this.update()
  }

  update() {
    this.editor.refresh()
    const active = this.current
    for (const [id, button] of this.buttons) {
      button.setAttribute('aria-pressed', String(id === active))
    }
    let panel
    switch (active) {
      case 'preview':
        this.preview.render()
        panel = this.preview.root
        break
      case 'review':
        panel = reviewPanel(this.workspace)
        break
      case 'outline':
        this.outline.refresh()
        panel = this.outline.root
        break
      case 'catalog':
        panel = this.catalog
        break
      case 'copies':
        this.library.refresh()
        panel = this.library.root
        break
      case 'composer':
        this.composer.refresh()
        panel = this.composer.root
        break
    }
    this.side.replaceChildren(panel)
  }
}

new Workbench(document.getElementById('app'))
