// Java looking at its own classes: Class, Constructor, Method, Parameter, own annotations and
// proxies. It's what Spring, JUnit and JSON writers are built on.
import { JavaError } from './parser.js'
import { under } from './types.js'
import { called, ClassRef, JArray, JObj, Native, showType, Thrown } from './values.js'

export const REFLECT_TYPES = ['Constructor', 'Method', 'Parameter', 'Field', 'RecordComponent', 'ParameterizedType', 'Type', 'Proxy', 'InvocationHandler', 'ClassLoader', 'RetentionPolicy', 'ElementType', 'Annotation']
/** What a class may say about its own annotations. */
export const META = ['Retention', 'Target', 'Documented', 'Inherited']
/** These are only for the compiler. A running program doesn't see them. */
const GONE = new Set(['Override', 'SuppressWarnings'])
const PRIMITIVE = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void'])

export const isLabel = cls => Boolean(cls?.label)
const word = v => (v?.t === 'field' || v?.t === 'name' ? v.name : null)
/** Can a running program see this annotation? Only if it was told to stay. */
export const stays = label => { const said = label.annotations.find(a => a.name === 'Retention')?.args.value; return word(said) === 'RUNTIME' }

/** The packages of the types that methods most often take, for messages with full names. */
const HOMES = [['java.lang.', /^(String|Integer|Long|Double|Float|Boolean|Character|Short|Byte|Number|Object|Class|Runnable|Comparable|Iterable|StringBuilder|CharSequence)$/], ['java.util.', /^(List|Set|Map|Collection|Optional|ArrayList|HashMap|TreeMap|HashSet|Queue|Deque|UUID|Random)$/]]

export function installReflect(rt, { NO, refOf, coerce, evaluate, prepare }) {
  const { classes, raise } = rt
  const array = (items, of) => Object.assign(new JArray(items), { of: { name: of, args: [], dims: 0 } })
  const none = { name: '?', args: [], dims: 0 }

  /** The Class of a type, as int.class or Trip.class. */
  function classOf(t) {
    const cls = classes.get(t.name)
    if (t.dims) return new ClassRef(t.name, cls ?? null, t.dims)
    if (!cls && !PRIMITIVE.has(t.name) && /^[A-Z]\w?$/.test(t.name)) return refOf('Object') // T
    return cls ? refOf(called(cls), cls.native && !rt.isA(cls, 'Throwable') ? null : cls) : refOf(t.name)
  }
  const nameOf = ref => ref.cls?.name ?? ref.name
  const isUnder = (low, high) => (nameOf(high) === 'Object' ? !PRIMITIVE.has(low.name) : low.cls ? rt.isA(low.cls, nameOf(high)) : low.name === high.name || under(low.name, high.name) || Boolean(rt.also[low.name]?.includes(high.name)) || (classes.has(low.name) && rt.isA(classes.get(low.name), high.name)))

  // ---- Annotations ----
  const seen = decl => (decl.annotations ?? []).filter(a => !GONE.has(a.name) && (!classes.has(a.name) || stays(classes.get(a.name))))
  function valueOf(v, type, home) {
    if (type.dims) return array((v.t === 'array' ? v.items : [v]).map(x => valueOf(x, { ...type, dims: 0 }, home)), type.name)
    if (v.t === 'annotation') return labelOf(v.value)
    return coerce(evaluate(v, home), type, v.line)
  }
  /** An annotation as an object that can be asked for its values. */
  function labelOf(a) {
    if (a.made) return a.made
    const home = classes.get(a.name)
    if (!home || home.native) throw new JavaError(`This small Java can’t read the values of @${a.name}`, rt.line, 'It can do that for annotations of your own.')
    const values = Object.fromEntries(home.methods.map(m => [m.name, valueOf(a.args[m.name] ?? m.fallback, m.returns, home)]))
    const cls = prepare({ name: home.name, kind: 'class', parent: null, supers: [{ name: home.name, args: [], dims: 0 }], annotations: [], mods: new Set(), fields: [], constructors: [], constants: [], setup: [], nested: [], methods: [], outer: null })
    const shown = v => (v instanceof JArray ? `{${v.items.map(shown).join(', ')}}` : typeof v === 'string' ? `"${v}"` : rt.str(v))
    const answer = name => (name === 'annotationType' ? classOf(home) : name === 'toString' ? `@${home.name}(${Object.entries(values).map(([k, v]) => (home.methods.length === 1 && k === 'value' ? shown(v) : `${k}=${shown(v)}`)).join(', ')})` : values[name])
    a.made = Object.assign(new JObj(cls), { ready: true, handler: Object.assign(answer, { names: Object.keys(values), knows: name => ['annotationType', 'toString'].includes(name) }) })
    return a.made
  }
  const askLabel = decl => ({
    isAnnotationPresent: (_, x) => seen(decl(_)).some(a => a.name === nameOf(x)),
    getAnnotation: (_, x) => { const a = seen(decl(_)).find(b => b.name === nameOf(x)); return a ? labelOf(a) : null },
    getAnnotations: _ => array(seen(decl(_)).filter(a => classes.has(a.name)).map(labelOf), 'Annotation'),
  })
  const labelled = askLabel(x => x.decl)

  // ---- What a class is made of ----
  const show = t => showType(t)
  const constructorsOf = cls => {
    if (cls.kind === 'interface') return []
    const own = cls.constructors.filter(c => !c.compact)
    if (cls.kind === 'record' && !own.some(c => c.params.length === cls.components.length)) return [...own, cls.constructors.find(c => c.compact) ?? { params: cls.components, mods: cls.mods, annotations: [] }]
    return own.length ? own : [cls.once$made ??= { params: [], mods: cls.mods, annotations: [] }]
  }
  const constructor = (cls, decl) => new Native('Constructor', { cls, decl, same: decl, show: () => `${called(cls)}(${decl.params.map(p => show(p.type)).join(',')})` })
  const method = decl => new Native('Method', { decl, same: decl, show: () => `${decl.returns.name === 'void' ? 'void' : show(decl.returns)} ${called(decl.owner)}.${decl.name}(${decl.params.map(p => show(p.type)).join(',')})` })
  rt.asMethod = method
  const field = (cls, decl) => new Native('Field', { cls, decl, same: decl, show: () => `${show(decl.type)} ${called(cls)}.${decl.name}` })
  const sameTypes = (params, wanted) => params.length === wanted.length && params.every((p, i) => { const a = classOf(p.type); return a === wanted[i] || (a.array && a.array === wanted[i].array && a.name === wanted[i].name) })
  const given = list => (list.length === 1 && list[0] instanceof JArray ? list[0].items : list.length === 1 && list[0] === null ? [] : list)
  const written = c => c.methods.filter(m => !m.run)
  const signature = (cls, name, types) => `${called(cls)}.${name}(${types.map(t => `${HOMES.find(([, names]) => names.test(t.name))?.[0] ?? ''}${t.name}`).join(', ')})`

  const table = {
    getSimpleName: r => (r.array ? `${r.cls ? called(r.cls).split('.').pop() : r.name}${'[]'.repeat(r.array)}` : r.cls?.spot && r.cls.local ? '' : r.cls ? called(r.cls).split('.').pop() : r.name),
    isInterface: r => (r.cls ? r.cls.kind === 'interface' : ['Runnable', 'List', 'Map', 'Set', 'Collection', 'Comparable', 'Comparator', 'Iterable'].includes(r.name)),
    isAnnotation: r => isLabel(r.cls), isRecord: r => r.cls?.kind === 'record', isEnum: r => r.cls?.kind === 'enum', isArray: r => Boolean(r.array), isPrimitive: r => !r.array && PRIMITIVE.has(r.name),
    getComponentType: r => (r.array ? classOf({ name: nameOf(r), args: [], dims: r.array - 1 }) : null),
    isAssignableFrom: (r, x) => (x === null ? raise('NullPointerException') : isUnder(x, r)),
    getInterfaces: r => array((r.cls?.supers ?? []).map(classOf), 'Class'),
    getSuperclass: r => (!r.cls || r.cls.kind === 'interface' ? null : r.cls.parentName ? classOf({ name: r.cls.parentName, args: [], dims: 0 }) : refOf('Object')),
    getClassLoader: () => new Native('ClassLoader', { same: 'app' }),
    getDeclaredConstructors: r => array((r.cls ? constructorsOf(r.cls) : []).map(d => constructor(r.cls, d)), 'Constructor'),
    getDeclaredConstructor: (r, ...types) => { const want = given(types); const d = (r.cls ? constructorsOf(r.cls) : []).find(c => sameTypes(c.params, want)); return d ? constructor(r.cls, d) : raise('NoSuchMethodException', signature(r.cls ?? r, '<init>', want)) },
    getDeclaredMethods: r => array((r.cls ? written(r.cls) : []).map(method), 'Method'),
    getDeclaredMethod: (r, name, ...types) => { const want = given(types); const d = (r.cls ? written(r.cls) : []).find(m => m.name === name && sameTypes(m.params, want)); return d ? method(d) : raise('NoSuchMethodException', signature(r.cls ?? r, name, want)) },
    getDeclaredFields: r => array((r.cls ? [...(r.cls.components ?? []), ...r.cls.fields] : []).map(d => field(r.cls, d)), 'Field'),
    getRecordComponents: r => (r.cls?.kind === 'record' ? array(r.cls.components.map(d => new Native('RecordComponent', { cls: r.cls, decl: d, same: d, show: () => `${show(d.type)} ${d.name}` })), 'RecordComponent') : null),
    ...askLabel(r => r.cls ?? {}),
  }
  /** A call on a Class, or NO if it's none of these. */
  rt.askClass = (ref, name, args) => (Object.hasOwn(table, name) ? table[name](ref, ...args) : NO)

  // ---- Doing something with it ----
  /** Runs what was found. Whatever goes wrong in there arrives wrapped, as in Java. */
  function wrapped(run) {
    try { return run() } catch (e) {
      if (!(e instanceof Thrown)) throw e
      return rt.throwObject(rt.makeException('InvocationTargetException', null, { cause: e.obj }))
    }
  }
  function fitting(params, values) {
    if (values.length !== params.length) raise('IllegalArgumentException', `wrong number of arguments: ${values.length} expected: ${params.length}`)
    const bad = params.findIndex((p, i) => (values[i] === null ? PRIMITIVE.has(p.type.name) && !p.type.dims : !rt.fits(values[i], p.type)))
    if (bad >= 0) raise('IllegalArgumentException', 'argument type mismatch', `${params[bad].name} must be a ${show(params[bad].type)}.`)
  }
  const closed = (it, home) => { if (it.decl.mods?.has('private') && !it.open) raise('IllegalAccessException', `class ${rt.running?.() ?? 'App'} cannot access a member of class ${called(home)} with modifiers "private"`, 'Private means private. Call setAccessible(true) on it first, if you must.') }
  const params = decl => array(decl.params.map(p => new Native('Parameter', { decl: p, same: p, show: () => `${show(p.type)} ${p.name}` })), 'Parameter')
  const types = decl => array(decl.params.map(p => classOf(p.type)), 'Class')
  const open = it => { it.open = true }
  /** List<Snack> as something that can be asked for Snack. */
  const fullType = t => (t.args?.length && !t.dims ? new Native('ParameterizedType', { of: t, show: () => show(t) }) : classOf(t))
  const typed = { getType: x => classOf(x.decl.type), getName: x => x.decl.name, ...labelled }

  Object.assign(rt.extraMethods, {
    Constructor: {
      getName: c => called(c.cls), getDeclaringClass: c => classOf(c.cls), getParameterCount: c => c.decl.params.length, getParameterTypes: c => types(c.decl), getParameters: c => params(c.decl), setAccessible: open, ...labelled,
      newInstance: (c, ...list) => {
        const values = given(list)
        closed(c, c.cls)
        if (c.cls.mods.has('abstract')) raise('InstantiationException', null)
        fitting(c.decl.params, values)
        return wrapped(() => rt.construct(c.cls, values))
      },
    },
    Method: {
      getName: m => m.decl.name, getDeclaringClass: m => classOf(m.decl.owner), getReturnType: m => classOf(m.decl.returns), getGenericReturnType: m => fullType(m.decl.returns), getParameterCount: m => m.decl.params.length, getParameterTypes: m => types(m.decl), getParameters: m => params(m.decl), setAccessible: open, ...labelled,
      invoke: (m, on, ...list) => {
        const { decl } = m
        const values = given(list)
        closed(m, decl.owner)
        if (!decl.mods.has('static')) {
          if (on === null) raise('NullPointerException', `Cannot invoke "Object.getClass()" because "obj" is null`)
          if (!rt.fits(on, { name: decl.owner.name, args: [], dims: 0 })) raise('IllegalArgumentException', 'object is not an instance of declaring class', `${decl.name} belongs to ${called(decl.owner)}.`)
        }
        fitting(decl.params, values)
        // The object's own version of the method runs, whichever was asked for.
        const real = decl.mods.has('static') || decl.mods.has('private') || !(on instanceof JObj) ? decl : rt.findMethods(on.cls, decl.name).find(x => x.params.length === decl.params.length && x.params.every((p, i) => p.type.name === decl.params[i].type.name || !classes.has(p.type.name))) ?? decl
        const out = wrapped(() => (decl.owner.name === 'Object' ? rt.invoke(on, decl.name, values) : rt.passThrough(on, real, values)))
        return out === undefined ? null : out
      },
    },
    Parameter: { ...typed, getParameterizedType: p => fullType(p.decl.type) },
    Field: {
      ...typed, getGenericType: f => fullType(f.decl.type), setAccessible: open,
      get: (f, on) => { closed(f, f.cls); if (f.cls.kind === 'record' && !f.open) raise('IllegalAccessException', `cannot access a member of class ${called(f.cls)} with modifiers "private final"`); return on.f[f.decl.name] },
      set: (f, on, v) => { closed(f, f.cls); if (f.cls.kind === 'record') raise('IllegalAccessException', `Can not set final ${show(f.decl.type)} field ${called(f.cls)}.${f.decl.name}`); on.f[f.decl.name] = coerce(v, f.decl.type) },
    },
    RecordComponent: { ...typed, getGenericType: c => fullType(c.decl.type), getAccessor: c => method({ name: c.decl.name, params: [], returns: c.decl.type, owner: c.cls, mods: new Set(['public']), annotations: c.decl.annotations, generics: [], body: null }) },
    ParameterizedType: { getActualTypeArguments: t => array(t.of.args.map(fullType), 'Type'), getRawType: t => classOf({ ...t.of, args: [] }), getTypeName: t => show(t.of) },
  })

  Object.assign(rt, { classOf: cls => classOf({ name: cls.name, args: [], dims: 0 }), labelOf, coerce, isPrimitive: t => !t.dims && PRIMITIVE.has(t.name) && t.name !== 'void' })

  let made = 0
  rt.extraStatics.Proxy = {
    newProxyInstance(loader, faces, handler) {
      if (handler === null) raise('NullPointerException')
      const bad = faces.items.find(f => f.cls?.kind !== 'interface')
      if (bad) raise('IllegalArgumentException', `${bad.cls ? called(bad.cls) : bad.name} is not an interface`, 'A proxy can only stand in for interfaces.')
      const cls = prepare({ name: `$Proxy${made++}`, kind: 'class', parent: null, supers: faces.items.map(f => ({ name: f.cls.name, args: [], dims: 0 })), annotations: [], mods: new Set(['final']), fields: [], constructors: [], constants: [], setup: [], nested: [], methods: [], outer: null })
      const proxy = Object.assign(new JObj(cls), { ready: true })
      const answer = (name, args, decl) => {
        const m = decl ?? { name, params: args.map((_, i) => ({ name: `arg${i}`, type: { ...none, name: 'Object' }, annotations: [] })), returns: { ...none, name: { toString: 'String', equals: 'boolean', hashCode: 'int' }[name] }, owner: { name: 'Object', kind: 'class', mods: new Set() }, mods: new Set(['public']), annotations: [], generics: [] }
        const out = rt.fn(handler)(proxy, method(m), args.length ? array([...args], 'Object') : null)
        if (m.returns.name === 'void') return undefined
        const value = out === undefined ? null : out
        if (value === null && PRIMITIVE.has(m.returns.name)) raise('NullPointerException', `Cannot invoke a method of the box of ${m.returns.name}, because the handler gave back null`, `${m.name}() has to give back a ${m.returns.name}.`)
        return m.generics.includes(m.returns.name) ? value : coerce(value, m.returns, rt.line)
      }
      proxy.isProxy = true
      proxy.behind = handler
      proxy.handler = Object.assign(answer, { names: [], knows: name => ['toString', 'equals', 'hashCode'].includes(name) })
      return proxy
    },
    getInvocationHandler: p => p?.behind ?? raise('IllegalArgumentException', 'not a proxy instance'),
    isProxyClass: r => Boolean(r.cls && /^\$Proxy\d+$/.test(r.cls.name)),
  }
  rt.extraConstants.RetentionPolicy = Object.fromEntries(['SOURCE', 'CLASS', 'RUNTIME'].map(n => [n, new Native('RetentionPolicy', { text: n, same: n })]))
  rt.extraConstants.ElementType = Object.fromEntries(['TYPE', 'FIELD', 'METHOD', 'PARAMETER', 'CONSTRUCTOR', 'RECORD_COMPONENT', 'ANNOTATION_TYPE'].map(n => [n, new Native('ElementType', { text: n, same: n })]))
}
