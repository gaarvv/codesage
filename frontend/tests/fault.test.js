import { describe, expect, it } from 'vitest'
import { lineNow, pin, withFault } from '../src/components/fault.js'

const code = 'class Fares {\n  int price() {\n    return null;\n  }\n}'
const spot = { file: null, line: 3, note: 'no' }

describe('the line that an error leads to', () => {
  it('is known by how it reads', () => {
    expect(pin(spot, code)).toEqual({ ...spot, text: 'return null;' })
    expect(pin({ ...spot, file: 'a.js', line: 1 }, { 'a.js': 'x()' }).text).toBe('x()')
    expect(pin({ ...spot, line: 9 }, code)).toBe(null)
    expect(pin({ ...spot, file: 'gone.js' }, { 'a.js': 'x()' })).toBe(null)
  })
  it('is found again after others came and went, and not once it has changed', () => {
    const at = pin(spot, code)
    expect(lineNow(at, code)).toBe(3)
    expect(lineNow(at, code.replaceAll('  ', '    '))).toBe(3)
    expect(lineNow(at, `// one more\n${code}`)).toBe(4)
    expect(lineNow(at, code.replace('null', '7'))).toBe(null)
    expect(lineNow(at, `return null;\n\n\nreturn null;`), 'two that read the same').toBe(null)
    expect(lineNow(null, code)).toBe(null)
  })
  it('is that of the error, or else of the first test case that failed', () => {
    expect(withFault({ ok: false, error: { message: 'no', spot } }, code).fault.text).toBe('return null;')
    const tests = [{ ok: true }, { ok: false }, { ok: false, spot }]
    const { fault, tests: pinned } = withFault({ ok: false, tests }, code)
    expect(fault, 'the first one that failed threw nothing').toBe(null)
    expect(pinned[2].spot.text).toBe('return null;')
    expect(withFault({ ok: false, tests: tests.slice(2) }, code).fault.line).toBe(3)
    expect(withFault({ failure: 'It took too long' }, code).fault).toBe(null)
  })
})
