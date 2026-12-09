import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { listen } from '../scripts/serve.mjs'

const browser = process.env.SCHEMA_FENCE_BROWSER ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const release = JSON.parse(await readFile(new URL('../dist/release-manifest.json', import.meta.url)))
const app = await listen(0)
const base = 'http://127.0.0.1:' + app.address().port
const profile = await mkdtemp(resolve('.probe-'))
const child = spawn(browser, [
  '--headless=new', '--disable-background-networking', '--disable-component-update',
  '--disable-sync', '--no-first-run', '--disable-default-apps',
  '--no-default-browser-check', '--disable-extensions', '--no-proxy-server',
  '--remote-debugging-port=0', '--user-data-dir=' + profile,
  '--window-size=1280,900', 'about:blank'
], { stdio: 'ignore', windowsHide: true })
let startupError
child.on('error', error => { startupError = error })
let socket
let testCount = 0

async function debugPort() {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (startupError) throw startupError
    if (child.exitCode !== null) throw new Error('Browser closed during startup.')
    try {
      const [port] = (await readFile(resolve(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (Number(port) > 0) return Number(port)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    await pause(100)
  }
  throw new Error('Browser did not start DevTools locally.')
}

class Protocol {
  constructor(connection) {
    this.connection = connection
    this.waiting = new Map()
    this.events = new Map()
    this.sequence = 0
    connection.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      if (!message.id) {
        if (!this.events.has(message.method)) this.events.set(message.method, [])
        this.events.get(message.method).push(message.params)
        return
      }
      const waiter = this.waiting.get(message.id)
      if (!waiter) return
      this.waiting.delete(message.id)
      clearTimeout(waiter.timeout)
      if (message.error) waiter.reject(new Error(message.error.message))
      else waiter.resolve(message.result)
    })
  }

  call(method, params = {}) {
    const id = ++this.sequence
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.waiting.delete(id)
        reject(new Error('Timed out: ' + method))
      }, 12000)
      this.waiting.set(id, { resolve, reject, timeout })
      this.connection.send(JSON.stringify({ id, method, params }))
    })
  }

  async run(body) {
    const { exceptionDetails, result } = await this.call('Runtime.evaluate', {
      expression: '(' + body.toString() + ')()',
      awaitPromise: true,
      returnByValue: true
    })
    if (exceptionDetails) throw new Error(result?.description ?? exceptionDetails.text)
    return result.value
  }
}

function checked() {
  testCount++
}

try {
  const port = await debugPort()
  const endpoint = 'http://127.0.0.1:' + port
  const version = await fetch(endpoint + '/json/version').then(response => response.json())
  const tabs = await fetch(endpoint + '/json/list').then(response => response.json())
  assert.ok(tabs.some(tab => tab.type === 'page'))
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await once(socket, 'open')
  const cdp = new Protocol(socket)
  await cdp.call('Page.enable')
  await cdp.call('Network.enable')
  await cdp.call('Runtime.enable')
  await cdp.call('Page.navigate', { url: base + '/' })
  for (let i = 0; i < 100; i++) {
    try {
      if (await cdp.run(() => Boolean(document.querySelector('#review') && document.readyState === 'complete'))) break
    } catch (error) {
      if (!error.message.includes('context')) throw error
    }
    if (i === 99) throw new Error('The workbench did not become ready.')
    await pause(100)
  }

  const activated = await cdp.run(async () => {
    const activate = document.querySelector('#activate')
    const before = activate.disabled
    const start = performance.now()
    document.querySelector('#review').click()
    const ready = !activate.disabled
    activate.click()
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return {
      before, ready, elapsed: performance.now() - start,
      firstView: document.querySelector('#view').value,
      firstPage: document.querySelectorAll('#preview > .table-scroll tbody tr').length,
      firstRecord: document.querySelector('[data-inspect]').dataset.inspect
    }
  })
  assert.deepEqual([activated.before, activated.ready, activated.firstView, activated.firstPage, activated.firstRecord],
    [true, true, 'register', 5, 'A01'])
  checked()

  const ledger = await cdp.run(() => {
    const select = document.querySelector('#view')
    select.value = 'weighing'
    select.dispatchEvent(new Event('change'))
    const groups = [...document.querySelectorAll('#preview > .table-scroll tbody tr')].map(tr => tr.innerText.trim())
    document.querySelector('[data-group=west]').click()
    document.querySelector('[data-inspect=A02]').click()
    return {
      groups,
      memberRows: document.querySelectorAll('#preview > .table-scroll tbody tr').length,
      detail: document.querySelector('[aria-label="单件查看"]').innerText
    }
  })
  assert.equal(ledger.groups.length, 4)
  assert.match(ledger.groups[1], /西厅\s+5\s+675 克/)
  assert.match(ledger.detail, /云纹织片/)
  assert.equal(ledger.memberRows, 4)
  checked()

  const library = await cdp.run(() => {
    document.querySelector('[data-tab=copies]').click()
    const name = document.querySelector('[aria-label="存档名称"]')
    name.value = '浏览器校验副本'
    const click = text => [...document.querySelectorAll('button')].find(button => button.textContent === text).click()
    click('保存副本')
    const count = document.querySelectorAll('.library tbody tr').length
    const editor = document.querySelector('#document')
    editor.value = '{"version":2,"title":"待退回"}'
    editor.dispatchEvent(new InputEvent('input', { bubbles: true }))
    document.querySelector('#review').click()
    const rejected = document.querySelector('.editor-status').dataset.state
    click('载入')
    return { count, rejected, restored: document.querySelector('.editor-status').dataset.state }
  })
  assert.deepEqual(library, { count: 1, rejected: 'rejected', restored: 'ready' })
  checked()

  const composed = await cdp.run(() => {
    document.querySelector('[data-tab=composer]').click()
    const click = text => [...document.querySelectorAll('button')].find(button => button.textContent === text).click()
    click('开始编排')
    const input = [...document.querySelectorAll('.composer label')]
      .find(label => label.firstElementChild.textContent === '文档标题').querySelector('input')
    input.value = '借展实跑'
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
    click('应用文档标题')
    click('写入编辑区')
    const changed = JSON.parse(document.querySelector('#document').value).title
    const stillReady = document.querySelector('.editor-status').dataset.state
    document.querySelector('[data-tab=preview]').click()
    document.querySelector('#activate').click()
    return { changed, stillReady, view: document.querySelector('#view').value }
  })
  assert.deepEqual(composed, { changed: '借展实跑', stillReady: 'ready', view: 'register' })
  checked()

  const quota = await cdp.run(() => {
    document.querySelector('[data-tab=preview]').click()
    const clickInspect = id => document.querySelector('[data-inspect="' + id + '"]').click()
    const quotaText = () => document.querySelector('.handoff .hint').dataset.quota
    const initial = quotaText()
    const handoffBefore = document.querySelector('#handoff-download').disabled
    ;['A01', 'A02', 'A03'].forEach(clickInspect)
    const afterThree = quotaText()
    // Re-opening A02 from the ledger view must not spend a new slot.
    const select = document.querySelector('#view')
    select.value = 'weighing'
    select.dispatchEvent(new Event('change'))
    document.querySelector('[data-group=west]').click()
    clickInspect('A02')
    const afterReopen = quotaText()
    const crossViewRows = [...document.querySelectorAll('.handoff tbody tr')].map(tr => tr.innerText.trim())
    // Items outside the current member page have no inspect button in the UI.
    const outsidePageHasNoButton = document.querySelector('[data-inspect=A01]') === null
    // Back to the sheet, open items until the fixed eight-item budget is full.
    select.value = 'register'
    select.dispatchEvent(new Event('change'))
    document.querySelector('#next-page').click()
    ;['A06', 'A07', 'A08', 'A10'].forEach(clickInspect)
    document.querySelector('#next-page').click()
    clickInspect('A11')
    const full = quotaText()
    // A visible ninth distinct item must be refused with a warning; the detail
    // card keeps the last successfully opened item rather than switching.
    clickInspect('A12')
    const overflowNotice = document.querySelector('#preview .notice.problem')?.textContent ?? null
    const detailAfterOverflow = document.querySelector('[aria-label="单件查看"]')?.innerText ?? null
    const finalRows = [...document.querySelectorAll('.handoff tbody tr')].map(tr => tr.innerText.trim())
    const handoffReady = document.querySelector('#handoff-download').disabled
    return {
      initial, handoffBefore, afterThree, afterReopen, crossViewRows, outsidePageHasNoButton,
      full, overflowNotice, detailAfterOverflow, finalRows, handoffReady
    }
  })
  assert.equal(quota.initial, '0/8')
  assert.equal(quota.handoffBefore, true)
  assert.equal(quota.afterThree, '3/8')
  assert.equal(quota.afterReopen, '3/8')
  assert.equal(quota.crossViewRows.some(row => row.startsWith('A02') && row.includes('借展清单') && row.includes('分区盘点')), true)
  assert.equal(quota.outsidePageHasNoButton, true)
  assert.equal(quota.full, '8/8')
  assert.match(quota.overflowNotice, /quota/i)
  assert.match(quota.detailAfterOverflow, /A11/)
  assert.equal(quota.finalRows.length, 8)
  assert.equal(quota.finalRows.some(row => row.includes('A12')), false)
  assert.equal(quota.handoffReady, false)
  checked()

  const reviewed = await cdp.run(() => {
    document.querySelector('[data-tab=review]').click()
    const side = document.querySelector('.side')
    const review = side.querySelector('h3').textContent
    const views = [...side.querySelectorAll('article h4')].map(node => node.textContent)
    document.querySelector('[data-tab=outline]').click()
    const input = document.querySelector('[aria-label="查找配置节点"]')
    input.value = 'groupBy'
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
    const match = [...side.querySelectorAll('button')].find(node => node.textContent === '/views/1/groupBy')
    match.click()
    const matchingGuide = [...side.querySelectorAll('.notice')].some(node => node.textContent.includes('枚举列'))
    const locate = [...side.querySelectorAll('button')].find(node => node.textContent === '选中原文')
    locate.click()
    const editor = document.querySelector('#document')
    return {
      review, views, matchingGuide,
      selected: editor.value.slice(editor.selectionStart, editor.selectionEnd)
    }
  })
  assert.deepEqual(reviewed, {
    review: '借展实跑', views: ['借展清单 · 初始视图', '分区盘点'],
    matchingGuide: true, selected: '"zone"'
  })
  checked()

  const timing = await cdp.run(async () => {
    const navigation = performance.getEntriesByType('navigation')[0]
    const assets = performance.getEntriesByType('resource').filter(entry => entry.name.startsWith(location.origin))
    let paint = performance.getEntriesByName('first-paint', 'paint')[0]
    if (!paint) {
      paint = await new Promise(resolve => {
        const observer = new PerformanceObserver(list => {
          const entry = list.getEntries().find(item => item.name === 'first-paint')
          if (!entry) return
          clearTimeout(timer)
          observer.disconnect()
          resolve(entry)
        })
        const timer = setTimeout(() => {
          observer.disconnect()
          resolve(null)
        }, 2000)
        observer.observe({ type: 'paint', buffered: true })
      })
    }
    return {
      domContentLoadedMs: navigation.domContentLoadedEventEnd,
      loadMs: navigation.loadEventEnd,
      firstPaintMs: paint?.startTime ?? null,
      visibility: document.visibilityState,
      navigationBytes: navigation.transferSize,
      localAssets: assets.length,
      assetBytes: assets.reduce((sum, entry) => sum + entry.transferSize, 0)
    }
  })
  const responses = (cdp.events.get('Network.responseReceived') ?? []).map(item => ({
    path: new URL(item.response.url).pathname,
    status: item.response.status,
    local: new URL(item.response.url).origin === base
  }))
  const expected = Object.keys(release).map(file => file === 'index.html' ? '/' : '/' + file).sort()
  assert.deepEqual(responses.filter(row => row.local).map(row => row.path).sort(), expected)
  assert.ok(responses.every(row => row.local && row.status === 200))
  assert.equal(timing.localAssets, expected.length - 1)
  assert.ok(timing.loadMs > 0 && timing.assetBytes > 0 && timing.firstPaintMs > 0, JSON.stringify(timing))
  assert.equal((cdp.events.get('Runtime.exceptionThrown') ?? []).length, 0)
  checked()

  const result = {
    product: version.Browser,
    protocol: version['Protocol-Version'],
    browser_executable: browser,
    os: process.platform,
    testCount,
    checked_at_utc: new Date().toISOString(),
    timing,
    reviewToSecondFrameMs: activated.elapsed,
    activated,
    ledger,
    storedCopy: library,
    composed,
    reviewed,
    resources: responses.map(({ path, status }) => ({ path, status }))
  }
  if (process.env.SCHEMA_FENCE_EVIDENCE) {
    await writeFile(process.env.SCHEMA_FENCE_EVIDENCE, JSON.stringify(result, null, 2) + '\n')
  }
  console.log(JSON.stringify(result, null, 2))
} finally {
  if (socket?.readyState === WebSocket.OPEN) {
    const id = 5000
    socket.send(JSON.stringify({ id, method: 'Browser.close' }))
  }
  if (child.exitCode === null && !startupError) {
    await Promise.race([once(child, 'exit'), pause(2500)])
    if (child.exitCode === null) {
      child.kill()
      await Promise.race([once(child, 'exit'), pause(1000)])
    }
  }
  socket?.close()
  app.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 })
}
