import { InputFault } from './source.js'

const punctuation = new Set(['{', '}', '[', ']', ':', ','])
const whitespace = new Set([' ', '\n', '\r', '\t'])
const escapeValues = new Map([
  ['"', '"'], ['/', '/'], ['\\', '\\'], ['b', '\b'],
  ['f', '\f'], ['n', '\n'], ['r', '\r'], ['t', '\t']
])

function digit(char) {
  return char >= '0' && char <= '9'
}

export class Lexer {
  constructor(text) {
    this.text = text
    this.offset = 0
    this.tokens = 0
  }

  fail(code, message, start = this.offset) {
    throw new InputFault(code, message, start, Math.min(this.text.length, this.offset + 1))
  }

  next() {
    while (whitespace.has(this.text[this.offset])) this.offset++
    const start = this.offset
    if (start >= this.text.length) return { kind: 'end', start, end: start }
    if (++this.tokens > 8192) this.fail('token-limit', 'Document has too many tokens.')
    const char = this.text[this.offset++]
    if (punctuation.has(char)) return { kind: char, start, end: this.offset }
    if (char === '"') return this.string(start)
    if (char === '-' || digit(char)) return this.number(start)
    for (const [word, value] of [['true', true], ['false', false], ['null', null]]) {
      if (this.text.startsWith(word, start)) {
        this.offset = start + word.length
        return { kind: 'literal', value, start, end: this.offset }
      }
    }
    this.fail('token', 'Expected a JSON value or separator.', start)
  }

  string(start) {
    let value = ''
    while (this.offset < this.text.length) {
      const char = this.text[this.offset++]
      if (char === '"') return { kind: 'string', value, start, end: this.offset }
      if (char.charCodeAt(0) < 32) this.fail('control', 'String contains a control character.', this.offset - 1)
      if (char === '\\') value += this.escape()
      else value += char
      if (value.length > 2048) this.fail('string-limit', 'String exceeds the reading limit.', start)
    }
    this.fail('string-end', 'String is missing its closing quote.', start)
  }

  escape() {
    const char = this.text[this.offset++]
    if (escapeValues.has(char)) return escapeValues.get(char)
    if (char !== 'u') this.fail('escape', 'Unrecognized string escape.', this.offset - 1)
    const digits = this.text.slice(this.offset, this.offset + 4)
    if (!/^[0-9a-f]{4}$/i.test(digits)) this.fail('unicode', 'Expected four hexadecimal digits.')
    this.offset += 4
    return String.fromCharCode(parseInt(digits, 16))
  }

  number(start) {
    let pos = start
    if (this.text[pos] === '-') pos++
    if (!digit(this.text[pos])) this.fail('number', 'Expected a digit.', start)
    if (this.text[pos] === '0') pos++
    else while (digit(this.text[pos])) pos++
    if (this.text[pos] === '.') {
      pos++
      if (!digit(this.text[pos])) this.fail('fraction', 'Decimal point needs a fraction.', start)
      while (digit(this.text[pos])) pos++
    }
    if (this.text[pos] === 'e' || this.text[pos] === 'E') {
      pos++
      if (this.text[pos] === '+' || this.text[pos] === '-') pos++
      if (!digit(this.text[pos])) this.fail('exponent', 'Exponent needs digits.', start)
      while (digit(this.text[pos])) pos++
    }
    this.offset = pos
    const numeral = this.text.slice(start, pos)
    if (/[.eE]/.test(numeral) || numeral === '-0') {
      this.fail('number-style', 'Use a plain decimal integer without exponent or signed zero.', start)
    }
    const value = Number(numeral)
    if (!Number.isSafeInteger(value)) this.fail('number-range', 'Integer is outside the exact range.', start)
    return { kind: 'literal', value, start, end: pos }
  }
}
