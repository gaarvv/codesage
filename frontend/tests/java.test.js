import { describe, expect, it } from 'vitest'
import { LIBRARY_TYPES } from '../src/engine/java/library.js'
import { EXCEPTIONS } from '../src/engine/java/values.js'
import { startApp } from '../src/engine/spring/app.js'
import { PACKAGES } from '../src/export/spring.js'
import answers from './spring-boot/java-answers.json'
import { JAVA, REFUSED } from './spring-boot/java-probes.mjs'

// The answers were given by a real JDK. `npm run check:spring -- java` asks it again.
describe('Java says the same as the real one', () => {
  for (const { name, code } of JAVA) it(name, () => { expect(startApp(code).request('GET', '/').body).toEqual(answers[name]) })
})

describe('Java refuses what the real compiler refuses', () => {
  for (const [name, code, message] of REFUSED) it(name, () => { expect(() => startApp(code)).toThrow(message) })
})

describe('Java explains itself', () => {
  const mistake = code => { try { startApp(code) } catch (e) { return `${e.message} ${e.hint ?? ''} (line ${e.line})` } return 'none' }
  it('names what isn’t here, and what to use instead', () => {
    expect(mistake('class A {\n  BigDecimal price;\n}')).toMatch(/BigDecimal isn’t available here .*cents.*\(line 2\)/)
    expect(mistake('class A {\n  void go() {\n    new Scanner("a");\n  }\n}')).toMatch(/Scanner isn’t available here .*\(line 3\)/)
  })
  it('tells an inner class from a static one', () => {
    expect(mistake('class Tree {\n  class Node { }\n  static Node make() {\n    return new Node();\n  }\n}')).toMatch(/Write static in front of class Node\. \(line 4\)/)
  })
  it('says which type has the method that a variable doesn’t promise', () => {
    expect(mistake('class A {\n  void go() {\n    List<Integer> l = new ArrayList<>();\n    l.push(1);\n  }\n}')).toMatch(/List has no method push\(\) here .*this variable only promises to be a List\./)
    expect(mistake('interface Shape { }\nclass Dot implements Shape { int size() { return 1; } }\nclass A {\n  int go(Shape s) {\n    return s.size();\n  }\n}')).toMatch(/Shape has no method size\(\) Dot has it/)
  })
  it('stops at a number that it couldn’t hold exactly', () => {
    const app = startApp('@RestController class A { @GetMapping("/") long go() { long n = 9007199254740991L; return n * 3; } }')
    expect(() => app.request('GET', '/')).toThrow(/too big for the small Java in here/)
  })
})

it('The take-home project knows where every class of the library comes from', () => {
  // These need no import: java.lang, and types that are always written behind another one, like Map.Entry.
  const free = `Object String Integer Long Double Float Boolean Character Short Byte Number Void Iterable CharSequence Comparable StringBuilder Runnable Math System Thread Class Override Record Enum Entry SimpleEntry ThreadLocal AutoCloseable IllegalThreadStateException
    Throwable Error Exception RuntimeException StackOverflowError IllegalArgumentException IllegalStateException NullPointerException UnsupportedOperationException ArithmeticException ClassCastException IndexOutOfBoundsException
    NumberFormatException IllegalMonitorStateException NegativeArraySizeException ArrayIndexOutOfBoundsException StringIndexOutOfBoundsException CloneNotSupportedException InterruptedException AssertionError
    ClassLoader ReflectiveOperationException InstantiationException IllegalAccessException NoSuchMethodException ClassNotFoundException`.split(/\s+/)
  const known = new Set([...free, ...Object.values(PACKAGES).flatMap(names => names.split(' '))])
  expect([...LIBRARY_TYPES, ...Object.keys(EXCEPTIONS)].filter(n => !known.has(n) && !n.includes('.') && n !== 'AssertionFailedError')).toEqual([])
})
