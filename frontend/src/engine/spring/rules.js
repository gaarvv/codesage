// Validation: the rules on records and parameters, those of Java and the learner's own.
import { JavaError } from '../java/parser.js'
import { isLabel, stays } from '../java/reflect.js'
import { JList, JMap, JObj, Native, num, Thrown } from '../java/values.js'

export const RULE_TYPES = ['ConstraintValidatorContext', 'Payload', 'ObjectError']
const mark = (x, ...names) => x?.annotations?.find(a => names.includes(a.name)) ?? null

/** What makes validation of its own possible: @Constraint(validatedBy = …) and the class that decides. */
export const RULES_PRELUDE = {
  ConstraintValidator: `interface ConstraintValidator<A, T> {
  default void initialize(A rule) {}
  boolean isValid(T value, ConstraintValidatorContext context);
}`,
}

export function installRules(rt, { constant, make }) {
  const amount = a => constant(a.args.value) ?? 0
  const sizeOf = v => (typeof v === 'string' ? v.length : (v instanceof JMap ? rt.library.mapEntries(v).length : rt.library.itemsOf(v).length))
  const now = v => rt.extraStatics[v.type].now()
  const RULES = {
    NotNull: v => v !== null, NotBlank: v => typeof v === 'string' && v.trim() !== '',
    NotEmpty: v => v !== null && sizeOf(v) > 0,
    Min: (v, a) => v === null || rt.compare(v, amount(a)) >= 0, Max: (v, a) => v === null || rt.compare(v, amount(a)) <= 0,
    Positive: v => v === null || rt.compare(v, 0) > 0, PositiveOrZero: v => v === null || rt.compare(v, 0) >= 0,
    Size: (v, a) => v === null || (sizeOf(v) >= (constant(a.args.min) ?? 0) && sizeOf(v) <= (constant(a.args.max) ?? Infinity)),
    Negative: v => v === null || rt.compare(v, 0) < 0, NegativeOrZero: v => v === null || rt.compare(v, 0) <= 0,
    DecimalMin: (v, a) => v === null || num(v) >= Number(constant(a.args.value)), DecimalMax: (v, a) => v === null || num(v) <= Number(constant(a.args.value)),
    Future: v => v === null || rt.compare(v, now(v)) > 0, FutureOrPresent: v => v === null || rt.compare(v, now(v)) >= 0,
    Past: v => v === null || rt.compare(v, now(v)) < 0, PastOrPresent: v => v === null || rt.compare(v, now(v)) <= 0,
    AssertTrue: v => v !== false, AssertFalse: v => v !== true,
    Email: v => v === null || v === '' || /^[^\s@]+@[^\s@]+$/.test(v), Pattern: (v, a) => v === null || new RegExp(`^(?:${constant(a.args.regexp)})$`).test(v),
  }
  const RULE_TEXT = {
    NotNull: 'must not be null', NotBlank: 'must not be blank', NotEmpty: 'must not be empty', Min: 'must be greater than or equal to {value}', Max: 'must be less than or equal to {value}',
    Positive: 'must be greater than 0', PositiveOrZero: 'must be greater than or equal to 0', Size: 'size must be between {min} and {max}', Email: 'must be a well-formed email address',
    Negative: 'must be less than 0', NegativeOrZero: 'must be less than or equal to 0', DecimalMin: 'must be greater than or equal to {value}', DecimalMax: 'must be less than or equal to {value}',
    Future: 'must be a future date', FutureOrPresent: 'must be a date in the present or in the future', Past: 'must be a past date', PastOrPresent: 'must be a date in the past or in the present',
    AssertTrue: 'must be true', AssertFalse: 'must be false', Pattern: 'must match "{regexp}"',
  }
  // Each rule of Java's can only judge some types. On any other, the real one complains as soon as it's asked.
  const NUMBERS = ['int', 'long', 'double', 'float', 'short', 'byte', 'Integer', 'Long', 'Double', 'Float', 'Short', 'Byte', 'BigDecimal', 'BigInteger', 'AtomicInteger', 'AtomicLong']
  const TIMES = ['LocalDate', 'LocalTime', 'LocalDateTime', 'Instant']
  const BOX = { int: 'Integer', long: 'Long', double: 'Double', float: 'Float', short: 'Short', byte: 'Byte', boolean: 'Boolean', char: 'Character' }
  const TEXTS = ['String', 'CharSequence']
  const amounts = t => NUMBERS.includes(t) || TEXTS.includes(t)
  const several = t => !NUMBERS.includes(t) && !TIMES.includes(t) && !['boolean', 'Boolean', 'char', 'Character'].includes(t)
  const SUITS = {
    NotBlank: t => TEXTS.includes(t), Email: t => TEXTS.includes(t), Pattern: t => TEXTS.includes(t), NotEmpty: several, Size: several,
    Min: amounts, Max: amounts, Positive: amounts, PositiveOrZero: amounts, Negative: amounts, NegativeOrZero: amounts, DecimalMin: amounts, DecimalMax: amounts,
    Future: t => TIMES.includes(t), FutureOrPresent: t => TIMES.includes(t), Past: t => TIMES.includes(t), PastOrPresent: t => TIMES.includes(t),
    AssertTrue: t => /^boolean$/i.test(t), AssertFalse: t => /^boolean$/i.test(t),
  }
  const fullName = type => { const n = BOX[type.name] ?? type.name; return `${TIMES.includes(n) ? 'java.time.' : ['List', 'Set', 'Map', 'Collection', 'Optional'].includes(n) ? 'java.util.' : /^(BigDecimal|BigInteger)$/.test(n) ? 'java.math.' : rt.classes.has(n) ? '' : 'java.lang.'}${n}${type.args?.length ? `<${type.args.map(fullName).join(', ')}>` : ''}` }
  /** Is this rule in the right place? */
  function suited(a, type, field) {
    if (!type || !(a.name in SUITS) || type.dims || SUITS[a.name](type.name)) return
    rt.raise('UnexpectedTypeException', `HV000030: No validator could be found for constraint 'jakarta.validation.constraints.${a.name}' validating type '${fullName(type)}'. Check configuration for '${field}${field.endsWith(']') ? '.<list element>' : ''}'`, `@${a.name} can’t judge a value of type ${type.name}.`)
  }
  const USUAL = { Size: { min: 0, max: 2147483647 } }

  /** A rule of the learner's own: an annotation with @Constraint above it, which the running program can see. */
  const ownRule = a => { const label = rt.classes.get(a.name); return isLabel(label) && stays(label) && mark(label, 'Constraint') ? label : null }
  const isRule = a => a.name in RULES || Boolean(ownRule(a))
  /** "at least {value}" with the value filled in. A backslash keeps a brace as it is. */
  const filled = (text, values, v) => text.replace(/\\([\\{}$])|\$\{validatedValue\}|\{(\w+)\}/g, (all, kept, name) => kept ?? (name === undefined ? rt.str(v) : name in values ? String(values[name]) : all))

  const judges = new Map() // one for each place where a rule stands, as with Hibernate Validator
  function judgesOf(a, label) {
    if (judges.has(a)) return judges.get(a)
    for (const need of ['message', 'groups', 'payload']) {
      if (!label.methods.some(m => m.name === need)) rt.raise('ConstraintDefinitionException', `HV000074: ${label.name} contains Constraint annotation, but does not contain a ${need} parameter.`, `Every rule needs message(), groups() and payload().`)
    }
    const named = mark(label, 'Constraint').args.validatedBy
    const classes = (named?.t === 'array' ? named.items : [named]).map(v => rt.classes.get(v?.name))
    const list = classes.map(cls => {
      if (!cls || !rt.isA(cls, 'ConstraintValidator')) throw new JavaError(`@${label.name} doesn’t say which class decides`, label.line, 'Write @Constraint(validatedBy = ….class), with a class that implements ConstraintValidator.')
      const judge = make(cls)
      if (rt.findMethods(cls, 'initialize').some(m => m.params.length === 1 && !m.owner?.library)) rt.invoke(judge, 'initialize', [rt.labelOf(a)])
      return judge
    })
    judges.set(a, list)
    return list
  }

  /** What one rule has to say about a value: nothing, or a list of complaints. */
  function broken(a, v, field, type) {
    if (a.name in RULES) {
      suited(a, type, field)
      if (RULES[a.name](v, a)) return []
      const values = { ...USUAL[a.name], ...Object.fromEntries(Object.entries(a.args).map(([k, x]) => [k, constant(x)])) }
      return [{ field, message: filled(constant(a.args.message) ?? RULE_TEXT[a.name], values, v), code: a.name, value: v }]
    }
    const label = ownRule(a)
    const said = rt.labelOf(a)
    const values = Object.fromEntries(label.methods.map(m => [m.name, said.handler(m.name, [])]))
    return judgesOf(a, label).flatMap(judge => {
      const context = new Native('ConstraintValidatorContext', { usual: true, more: [], message: values.message, field })
      let fine
      try { fine = rt.invoke(judge, 'isValid', [v, context]) } catch (e) {
        if (!(e instanceof Thrown)) throw e
        return rt.throwObject(rt.makeException('ValidationException', 'HV000028: Unexpected exception during isValid call.', { cause: e.obj, hint: `${rt.str(e.obj)}. A validator should answer false, and not throw anything.` }))
      }
      if (fine) return []
      return [...(context.usual ? [{ field, message: values.message }] : []), ...context.more].map(x => ({ ...x, message: filled(x.message, values, v), code: a.name, value: v }))
    })
  }
  rt.extraMethods.ConstraintValidatorContext = {
    disableDefaultConstraintViolation: c => { c.usual = false }, getDefaultConstraintMessageTemplate: c => c.message,
    buildConstraintViolationWithTemplate: (c, message) => new Native('ConstraintViolationBuilder', { context: c, message, field: c.field }),
  }
  rt.extraMethods.ConstraintViolationBuilder = {
    addPropertyNode: (b, name) => new Native('ConstraintViolationBuilder', { ...b, field: b.field ? `${b.field}.${name}` : name }),
    addConstraintViolation: b => { b.context.more.push({ field: b.field, message: b.message }); return b.context },
  }

  /** Everything that's wrong with an object, and with what's inside it where @Valid says so. */
  function violations(obj, path = '') {
    if (!(obj instanceof JObj) || !['record', 'class'].includes(obj.cls.kind)) return []
    const parts = (obj.cls.components ?? obj.cls.fields).flatMap(p => violationsAt(p, obj.f[p.name] ?? null, path + p.name))
    return [...parts, ...obj.cls.annotations.filter(ownRule).flatMap(a => broken(a, obj, path.replace(/\.$/, '')))]
  }
  /** The same for one place with rules: a part of a record, or a parameter. */
  function violationsAt(p, v, field) {
    const own = p.annotations.filter(isRule).flatMap(a => broken(a, v, field, p.type))
    if (v === null) return own
    const each = p.type.args?.[0]?.annotations ?? [] // the marks inside List<@Valid Seat>
    const deep = mark(p, 'Valid') || each.some(a => a.name === 'Valid')
    if (v instanceof JMap) {
      const parts = (x, type, at) => [...(type?.annotations ?? []).filter(isRule).flatMap(a => broken(a, x, at, type)), ...(x !== null && (deep || type?.annotations?.some(a => a.name === 'Valid')) ? violations(x, `${at}.`) : [])]
      return [...own, ...rt.library.mapEntries(v).flatMap(e => { const at = `${field}[${rt.str(e.key)}]`; return [...parts(e.key, p.type.args?.[0], at), ...parts(e.value, p.type.args?.[1], at)] })]
    }
    if (v instanceof JObj) return deep ? [...own, ...violations(v, `${field}.`)] : own
    return [...own, ...(v.items ?? []).flatMap((x, i) => [...each.filter(isRule).flatMap(a => broken(a, x, `${field}[${i}]`, p.type.args[0])), ...(deep ? violations(x, `${field}[${i}].`) : [])])]
  }

  // ---- What the exceptions can tell ----
  const shown = list => new JList(list.map(x => new Native(x.field ? 'FieldError' : 'ObjectError', x)))
  const about = {
    getFieldErrors: e => shown(e.errors.filter(x => x.field)), getGlobalErrors: e => shown(e.errors.filter(x => !x.field)), getAllErrors: e => shown(e.errors),
    getErrorCount: e => e.errors.length, hasErrors: e => e.errors.length > 0, getFieldError: e => shown(e.errors.filter(x => x.field)).items[0] ?? null, getObjectName: e => e.errors[0]?.of,
  }
  rt.extraMethods.MethodArgumentNotValidException = { ...about, getBindingResult: e => new Native('BindingResult', { errors: e.errors }) }
  rt.extraMethods.HandlerMethodValidationException = { getAllErrors: about.getAllErrors }
  rt.extraMethods.BindingResult = about
  const error = { getDefaultMessage: e => e.message, getCode: e => e.code, getObjectName: e => e.of }
  rt.extraMethods.ObjectError = error
  rt.extraMethods.FieldError = { ...error, getField: e => e.field, getRejectedValue: e => e.value }

  /** Spring checks the parameters themselves as soon as one of them has a rule of its own. */
  const hasRule = p => p.annotations.some(isRule) || Boolean(p.type.args?.some(t => t.annotations?.some(isRule)))
  return { violations, violationsAt, hasRule }
}
