// The rules of a collection: MongoDB's own version of JSON Schema.
import { sameDeep } from '../node/testing.js'
import { bsonType, isNumber, MongoError } from './values.js'

const TYPES = ['double', 'string', 'object', 'array', 'objectId', 'bool', 'date', 'null', 'regex', 'int', 'long', 'decimal', 'number', 'binData', 'timestamp']
const JSON_TYPES = { string: 'string', number: 'number', boolean: 'bool', object: 'object', array: 'array', null: 'null' }
const is = (value, type) => (type === 'number' ? isNumber(value) : bsonType(value) === type)

const RULES = {
  bsonType: (v, want) => { const list = [want].flat(); list.forEach(t => { if (!TYPES.includes(t)) throw new MongoError(`Unknown type name alias: ${t}`, { code: 2 }) }); return list.some(t => is(v, t)) || `should be ${list.join(' or ')}, but it’s ${bsonType(v)}` },
  type: (v, want) => { const list = [want].flat(); list.forEach(t => { if (!(t in JSON_TYPES)) throw new MongoError(t === 'integer' ? '$jsonSchema type \'integer\' is not currently supported.' : `Unknown type name alias: ${t}`, { code: 2 }) }); return list.some(t => is(v, JSON_TYPES[t])) || `should be ${list.join(' or ')}, but it’s ${bsonType(v)}` },
  enum: (v, list) => list.some(x => sameDeep(x, v)) || `should be one of ${list.map(x => JSON.stringify(x)).join(', ')}, but it’s ${JSON.stringify(v)}`,
  minimum: (v, n, s) => !isNumber(v) || (s.exclusiveMinimum ? v > n : v >= n) || `should be ${s.exclusiveMinimum ? 'more than' : 'at least'} ${n}, but it’s ${v}`,
  maximum: (v, n, s) => !isNumber(v) || (s.exclusiveMaximum ? v < n : v <= n) || `should be ${s.exclusiveMaximum ? 'less than' : 'at most'} ${n}, but it’s ${v}`,
  minLength: (v, n) => typeof v !== 'string' || [...v].length >= n || `should have at least ${n} character${n === 1 ? '' : 's'}`,
  maxLength: (v, n) => typeof v !== 'string' || [...v].length <= n || `should have at most ${n} character${n === 1 ? '' : 's'}`,
  pattern: (v, text) => typeof v !== 'string' || new RegExp(text, 'u').test(v) || `should match ${text}`,
  minItems: (v, n) => !Array.isArray(v) || v.length >= n || `should have at least ${n} item${n === 1 ? '' : 's'}`,
  maxItems: (v, n) => !Array.isArray(v) || v.length <= n || `should have at most ${n} item${n === 1 ? '' : 's'}`,
  uniqueItems: (v, on) => !on || !Array.isArray(v) || v.every((x, i) => v.findIndex(y => sameDeep(x, y)) === i) || 'has the same item twice',
  exclusiveMinimum: () => true, exclusiveMaximum: () => true, title: () => true, description: () => true,
}
const isDoc = v => bsonType(v) === 'object'

/** What's wrong with a value, as a list of sentences. An empty list means it's fine. */
export function problems(schema, value, name = '') {
  const out = []
  const called = name || 'The document'
  for (const [rule, want] of Object.entries(schema)) {
    if (rule === 'required') { if (isDoc(value)) for (const f of want) if (value[f] === undefined) out.push(`${name ? `${name}.` : ''}${f} is missing`) } else if (rule === 'properties') { for (const [f, inner] of Object.entries(want)) if (isDoc(value) && value[f] !== undefined) out.push(...problems(inner, value[f], name ? `${name}.${f}` : f)); else problems(inner, undefined, f) } else if (rule === 'additionalProperties') {
      if (isDoc(value)) for (const f of Object.keys(value)) if (!(f in (schema.properties ?? {}))) { if (want === false) out.push(`${name ? `${name}.` : ''}${f} isn’t a field of these documents`); else if (typeof want === 'object') out.push(...problems(want, value[f], f)) }
    } else if (rule === 'items') { if (Array.isArray(value)) value.forEach((v, i) => out.push(...problems(want, v, `${name}[${i}]`))) } else if (rule === 'anyOf') { if (!want.some(s => problems(s, value, name).length === 0)) out.push(`${called} fits none of the choices`) } else if (rule === 'allOf') out.push(...want.flatMap(s => problems(s, value, name))); else if (rule === 'oneOf') { if (want.filter(s => problems(s, value, name).length === 0).length !== 1) out.push(`${called} should fit exactly one of the choices`) } else if (rule === 'not') { if (problems(want, value, name).length === 0) out.push(`${called} isn’t allowed to be like this`) } else if (!(rule in RULES)) throw new MongoError(`Unknown $jsonSchema keyword: ${rule}`, { code: 9 }); else {
      const verdict = RULES[rule](value, want, schema)
      if (value !== undefined && verdict !== true) out.push(`${called} ${verdict}`)
    }
  }
  return out
}
