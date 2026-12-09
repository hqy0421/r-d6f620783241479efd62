import { Lexer } from './lexer.js'
import { SourceText, SourceIndex, childPath, InputFault } from './source.js'

class DocumentReader {
  constructor(text, index) {
    this.lexer = new Lexer(text)
    this.index = index
    this.token = this.lexer.next()
    this.lastEnd = 0
  }

  take(kind, message) {
    const token = this.token
    if (token.kind !== kind) {
      throw new InputFault('syntax', message, token.start, token.end)
    }
    this.lastEnd = token.end
    this.token = this.lexer.next()
    return token
  }

  read(path, depth) {
    const { kind, start } = this.token
    if (depth > 12) throw new InputFault('depth', 'Document nesting exceeds 12.', start, this.token.end)
    let value
    switch (kind) {
      case '{':
        value = this.object(path, depth)
        break
      case '[':
        value = this.array(path, depth)
        break
      case 'string':
      case 'literal':
        value = this.take(kind).value
        break
      default:
        throw new InputFault('value', 'Expected a JSON value.', start, this.token.end)
    }
    this.index.put(path, start, this.lastEnd)
    return value
  }

  object(path, depth) {
    this.take('{')
    const object = Object.create(null)
    if (this.token.kind !== '}') {
      do {
        const key = this.take('string', 'Object member requires a quoted name.')
        const member = childPath(path, key.value)
        if (Object.hasOwn(object, key.value)) {
          throw new InputFault('duplicate-key', 'Member is declared twice: ' + key.value, key.start, key.end)
        }
        this.index.put(member, key.start, key.end, true)
        this.take(':', 'Expected a colon after the member name.')
        object[key.value] = this.read(member, depth + 1)
        if (this.token.kind !== ',') break
        this.take(',')
      } while (true)
    }
    this.take('}', 'Expected a comma or closing brace.')
    return object
  }

  array(path, depth) {
    this.take('[')
    const values = []
    if (this.token.kind !== ']') {
      do {
        if (values.length >= 256) {
          throw new InputFault('array-limit', 'Array exceeds the reading limit.', this.token.start, this.token.end)
        }
        values.push(this.read(childPath(path, values.length), depth + 1))
        if (this.token.kind !== ',') break
        this.take(',')
      } while (true)
    }
    this.take(']', 'Expected a comma or closing bracket.')
    return values
  }

  complete() {
    const value = this.read('', 0)
    this.take('end', 'Only one document may be read at a time.')
    return value
  }
}

export function readDocument(text) {
  const tooLarge = text.length > 32768
  const source = new SourceText(tooLarge ? text.slice(0, 32768) : text)
  const index = new SourceIndex(source)
  try {
    if (tooLarge) throw new InputFault('document-limit', 'Document exceeds 32768 UTF-16 units.', 32768, 32768)
    const value = new DocumentReader(text, index).complete()
    return { value, index, issues: [] }
  } catch (error) {
    if (!(error instanceof InputFault)) throw error
    const { code, message, start, end } = error
    return { value: null, index, issues: [{ code, message, start, end, path: '', ...source.point(start) }] }
  }
}
