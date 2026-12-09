import { readDocument } from './document.js'

function pathName(path) {
  if (path === '') return '文档'
  const token = path.slice(path.lastIndexOf('/') + 1)
  return token.replaceAll('~1', '/').replaceAll('~0', '~')
}

function shape(value) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'list'
  if (typeof value === 'object') return 'object'
  return typeof value
}

function displayValue(value) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return value.length + ' 项'
  if (typeof value === 'object') return Object.keys(value).length + ' 个字段'
  if (typeof value === 'string' && value.length > 40) return value.slice(0, 40) + '…'
  return String(value)
}

function childEntries(value) {
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value)
}

export class Outline {
  constructor(text) {
    const document = readDocument(text)
    this.source = document.index.source
    this.problem = document.issues[0] ?? null
    this.nodes = new Map()
    this.ordered = []
    if (!this.problem) this.walk(document.value, '', null, document.index)
  }

  walk(value, path, parent, index) {
    const { start, end } = index.locate(path)
    const point = this.source.point(start)
    const node = {
      path, parent, start, end,
      ...point,
      name: pathName(path),
      shape: shape(value),
      value: displayValue(value),
      children: []
    }
    this.nodes.set(path, node)
    this.ordered.push(node)
    for (const [key, child] of childEntries(value)) {
      const escaped = key.replaceAll('~', '~0').replaceAll('/', '~1')
      const childPath = path + '/' + escaped
      node.children.push(childPath)
      this.walk(child, childPath, path, index)
    }
  }

  atOffset(offset) {
    if (!this.ordered.length) return null
    let node = this.nodes.get('')
    while (node.children.length) {
      const enclosing = node.children.find(path => {
        const child = this.nodes.get(path)
        return child.start <= offset && child.end > offset
      })
      if (enclosing === undefined) break
      node = this.nodes.get(enclosing)
    }
    return node
  }

  ancestors(path) {
    const trail = []
    let current = this.nodes.get(path)
    while (current) {
      trail.unshift(current)
      current = current.parent === null ? null : this.nodes.get(current.parent)
    }
    return trail
  }

  search(query, limit = 25) {
    const term = query.trim().toLowerCase()
    if (!term) return []
    const result = []
    for (const node of this.ordered) {
      const name = node.name.toLowerCase()
      const value = node.value.toLowerCase()
      const leaf = node.shape !== 'list' && node.shape !== 'object'
      if (name.includes(term) || (leaf && value.includes(term))) {
        result.push(node)
        if (result.length === limit) break
      }
    }
    return result
  }
}
