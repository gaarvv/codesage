// Page, Pageable and Sort: asking for a part of the rows, in an order.
import { ClassRef, JList, Native } from '../java/values.js'
import { toJson } from './json.js'

export const DATA_TYPES = ['Page', 'Pageable', 'PageRequest', 'Sort', 'Slice']

/** Page, PageRequest and Sort. */
export function installPaging(rt) {
  const sort = orders => new Native('Sort', { orders, show: () => (orders.length ? orders.map(([p, way]) => `${p}: ${way < 0 ? 'DESC' : 'ASC'}`).join(',') : 'UNSORTED') })
  const directed = (way, names) => sort(names.map(n => [n, way]))
  const DIRECTION = { ASC: new Native('Direction', { way: 1, text: 'ASC' }), DESC: new Native('Direction', { way: -1, text: 'DESC' }) }
  rt.extraConstants.Direction = DIRECTION
  rt.extraConstants.Sort = { Direction: new ClassRef('Direction') }
  const by = (...a) => (a[0] instanceof Native ? directed(a[0].way, a.slice(1)) : directed(1, a))
  rt.extraStatics.Sort = { by, unsorted: () => sort([]) }
  rt.extraMethods.Sort = { ascending: s => directed(1, s.orders.map(o => o[0])), descending: s => directed(-1, s.orders.map(o => o[0])), and: (s, o) => sort([...s.orders, ...o.orders]), isSorted: s => s.orders.length > 0 }
  const request = (page, size, order = sort([])) => {
    if (page < 0) rt.raise('IllegalArgumentException', 'Page index must not be less than zero')
    if (size < 1) rt.raise('IllegalArgumentException', 'Page size must not be less than one')
    return new Native('PageRequest', { page, size, sort: order })
  }
  rt.extraStatics.PageRequest = { of: (page, size, ...rest) => request(page, size, rest.length ? (rest[0].type === 'Sort' ? rest[0] : by(...rest)) : undefined), ofSize: size => request(0, size) }
  rt.extraMethods.PageRequest = { getPageNumber: p => p.page, getPageSize: p => p.size, getSort: p => p.sort, getOffset: p => p.page * p.size, withPage: (p, n) => request(n, p.size, p.sort) }
  const page = (items, at, total) => {
    const pages = Math.ceil(total / at.size)
    return new Native('Page', {
      items, at, total, pages, show: () => `Page ${at.page + 1} of ${pages} containing ${items.length ? rt.str(items[0]).split('@')[0].split('[')[0] : 'UNKNOWN'} instances`,
      json: (path = []) => {
        rt.log('hint', 'You’re sending Spring’s own Page as JSON. Spring advises against it, as its shape may change. Send a record of your own.')
        const order = { empty: !at.sort.orders.length, sorted: at.sort.orders.length > 0, unsorted: !at.sort.orders.length }
        return { content: items.map((x, i) => toJson(rt, x, 1, [...path, 'content', i])), empty: !items.length, first: at.page === 0, last: at.page + 1 >= pages, number: at.page, numberOfElements: items.length, pageable: { offset: at.page * at.size, pageNumber: at.page, pageSize: at.size, paged: true, sort: order, unpaged: false }, size: at.size, sort: order, totalElements: total, totalPages: pages }
      },
    })
  }
  /** A part that knows whether more follows, but not how much. */
  const slice = (items, at, more) => new Native('Slice', {
    items, at, more, show: () => `Slice ${at.page} containing ${items.length ? rt.str(items[0]).split('@')[0].split('[')[0] : 'UNKNOWN'} instances`,
    json: (path = []) => { const order = { empty: !at.sort.orders.length, sorted: at.sort.orders.length > 0, unsorted: !at.sort.orders.length }; return { content: items.map((x, i) => toJson(rt, x, 1, [...path, 'content', i])), empty: !items.length, first: at.page === 0, last: !more, number: at.page, numberOfElements: items.length, pageable: { offset: at.page * at.size, pageNumber: at.page, pageSize: at.size, paged: true, sort: order, unpaged: false }, size: at.size, sort: order } },
  })
  rt.extraMethods.Slice = {
    getContent: s => new JList([...s.items], true), getNumber: s => s.at.page, getSize: s => s.at.size, getNumberOfElements: s => s.items.length, hasNext: s => s.more, hasPrevious: s => s.at.page > 0, hasContent: s => s.items.length > 0, isEmpty: s => !s.items.length,
    isFirst: s => s.at.page === 0, isLast: s => !s.more, map: (s, f) => slice(s.items.map(i => rt.fn(f)(i)), s.at, s.more), stream: s => rt.library.methods.List.stream(new JList(s.items)), forEach: (s, f) => s.items.forEach(i => rt.fn(f)(i)),
  }
  rt.extraMethods.Page = {
    getContent: p => new JList([...p.items], true), getTotalElements: p => p.total, getTotalPages: p => p.pages, getNumber: p => p.at.page, getSize: p => p.at.size,
    getNumberOfElements: p => p.items.length, hasNext: p => p.at.page + 1 < p.pages, hasPrevious: p => p.at.page > 0, hasContent: p => p.items.length > 0, isEmpty: p => !p.items.length,
    isFirst: p => p.at.page === 0, isLast: p => p.at.page + 1 >= p.pages, map: (p, f) => page(p.items.map(i => rt.fn(f)(i)), p.at, p.total), stream: p => rt.library.methods.List.stream(new JList(p.items)), forEach: (p, f) => p.items.forEach(i => rt.fn(f)(i)),
  }
  Object.assign(rt.also, { PageRequest: ['Pageable'], Page: ['Slice'] })
  return { page, slice }
}
