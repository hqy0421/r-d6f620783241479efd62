import { action, disclosure, element, heading, makeTable, notice, rowOf } from './elements.js'
import { saveFile } from './download.js'

function handoffName(date = new Date()) {
  const stamp = date.toISOString().slice(0, 10)
  return 'schema-fence-handoff-' + stamp + '.json'
}

export class HandoffPanel {
  constructor(workspace) {
    this.workspace = workspace
    this.root = element('section', 'handoff')
  }

  warn(text) {
    const existing = this.root.querySelector('.notice.problem')
    if (existing) existing.replaceChildren(text)
    else this.root.append(notice(text, true))
  }

  download(record) {
    try {
      saveFile(handoffName(), JSON.stringify(record, null, 2) + '\n')
    } catch {
      this.warn('该浏览器未能启动交接记录下载。')
    }
  }

  render(snapshot) {
    const root = this.root
    root.replaceChildren()
    const { quota, handoff, views } = snapshot
    const titleOf = new Map(views.map(view => [view.id, view.title]))
    const headingRow = heading(3, '本轮查看额度')
    const status = element('p', 'hint',
      '已打开不同登记号 ' + quota.opened + ' / ' + quota.limit + ' 件，剩余 ' + quota.remaining + ' 件。')
    status.dataset.quota = quota.opened + '/' + quota.limit
    const body = [headingRow, status]
    if (handoff.opened.length) {
      const rows = handoff.opened.map(entry => [
        entry.accession,
        entry.views.map(id => titleOf.get(id) ?? id).join('、')
      ])
      body.push(makeTable(['登记号', '所用视图'], rows, '实际打开过的登记号'))
    }
    const exportButton = action('下载交接记录', () => {
      const result = this.workspace.command('handoff')
      if (result.ok) this.download(result.record)
      else this.warn(result.reason)
    }, { id: 'handoff-download' })
    exportButton.disabled = handoff.opened.length === 0
    body.push(rowOf(exportButton))
    const section = disclosure('审查交接', ...body)
    section.open = true
    root.append(section)
  }
}
