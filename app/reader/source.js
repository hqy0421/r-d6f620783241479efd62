export class SourceText {
  constructor(text) {
    this.text = text
    this.starts = [0]
    for (let index = 0; index < text.length; index++) {
      const char = text[index]
      if (char === '\r' && text[index + 1] === '\n') index++
      if (char === '\r' || char === '\n') this.starts.push(index + 1)
    }
  }

  point(offset) {
    let low = 0
    let high = this.starts.length
    while (low + 1 < high) {
      const middle = Math.floor((low + high) / 2)
      if (this.starts[middle] <= offset) low = middle
      else high = middle
    }
    return { line: low + 1, column: offset - this.starts[low] + 1 }
  }

  excerpt(offset) {
    const { line, column } = this.point(offset)
    const start = this.starts[line - 1]
    const end = this.starts[line] ?? this.text.length
    const left = Math.max(start, offset - 45)
    const right = Math.min(end, left + 95)
    return {
      text: this.text.slice(left, right).replace(/[\r\n]+$/, ''),
      clippedLeft: left > start,
      clippedRight: right < end,
      column,
      line,
      caret: offset - left
    }
  }
}

export class InputFault extends Error {
  constructor(code, message, start, end) {
    super(message)
    this.code = code
    this.start = start
    this.end = end
  }
}

export function childPath(parent, key) {
  const token = String(key).replaceAll('~', '~0').replaceAll('/', '~1')
  return parent + '/' + token
}

export class SourceIndex {
  constructor(source) {
    this.source = source
    this.values = new Map()
    this.keys = new Map()
  }

  put(path, start, end, key = false) {
    const table = key ? this.keys : this.values
    table.set(path, { start, end })
  }

  locate(path, key = false) {
    if (key && this.keys.has(path)) return this.keys.get(path)
    let current = path
    while (!this.values.has(current) && current.includes('/')) {
      current = current.slice(0, current.lastIndexOf('/'))
    }
    return this.values.get(current) ?? { start: 0, end: this.source.text.length }
  }
}
