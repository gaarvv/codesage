// The data of the passenger app: what the builds work with, and what learners
// take home with their project. A few people never filled in their whole profile.
const day = (d, time) => new Date(`2026-03-0${d}T${time}:00Z`)

/** Fresh documents. A function, so no run can change another's data. */
export const appData = () => ({
  trains: [
    { _id: 1, name: 'Kestrel', kind: 'express', cars: 8, tags: ['wifi', 'cafe', 'quiet'] },
    { _id: 2, name: 'Peregrine', kind: 'express', cars: 7, tags: ['wifi', 'cafe'] },
    { _id: 3, name: 'Heron', kind: 'regional', cars: 5, tags: ['wifi', 'bikes'] },
    { _id: 4, name: 'Plover', kind: 'regional', cars: 4, tags: ['bikes'] },
    { _id: 5, name: 'Wren', kind: 'local', cars: 2, tags: ['bikes'] },
  ],
  trips: [
    { _id: 101, trainId: 1, from: 'Harbour Gate', to: 'Northam Central', departsAt: day(1, '08:00'), status: 'arrived', delayMin: 0, seatsLeft: 0, fares: [{ class: 'first', price: 84 }, { class: 'standard', price: 38 }], sales: [{ class: 'first', price: 84 }, { class: 'standard', price: 38 }, { class: 'standard', price: 38 }] },
    { _id: 102, trainId: 2, from: 'Northam Central', to: 'Harbour Gate', departsAt: day(1, '09:30'), status: 'arrived', delayMin: 12, seatsLeft: 4, fares: [{ class: 'first', price: 92 }, { class: 'standard', price: 41 }], sales: [{ class: 'first', price: 92 }, { class: 'standard', price: 41 }] },
    { _id: 103, trainId: 3, from: 'Harbour Gate', to: 'Calder Bridge', departsAt: day(1, '10:15'), status: 'arrived', delayMin: 4, seatsLeft: 9, fares: [{ class: 'standard', price: 26 }], sales: [{ class: 'standard', price: 26 }, { class: 'standard', price: 26 }] },
    { _id: 104, trainId: 5, from: 'Calder Bridge', to: 'Lakeside', departsAt: day(1, '11:00'), status: 'arrived', delayMin: 0, seatsLeft: 30, fares: [{ class: 'standard', price: 9 }], sales: [{ class: 'standard', price: 9 }] },
    { _id: 105, trainId: 4, from: 'Northam Central', to: 'Westry Park', departsAt: day(1, '12:20'), status: 'arrived', delayMin: 27, seatsLeft: 12, fares: [{ class: 'first', price: 71 }, { class: 'standard', price: 33 }], sales: [{ class: 'standard', price: 33 }, { class: 'first', price: 71 }] },
    { _id: 106, trainId: 1, from: 'Harbour Gate', to: 'Westry Park', departsAt: day(1, '14:00'), status: 'cancelled', delayMin: 45, seatsLeft: 50, fares: [{ class: 'first', price: 60 }, { class: 'standard', price: 29 }], sales: [] },
    { _id: 107, trainId: 1, from: 'Northam Central', to: 'Harbour Gate', departsAt: day(3, '08:00'), status: 'scheduled', seatsLeft: 2, fares: [{ class: 'first', price: 88 }, { class: 'standard', price: 40 }], sales: [{ class: 'first', price: 88 }, { class: 'standard', price: 40 }] },
    { _id: 108, trainId: 3, from: 'Calder Bridge', to: 'Harbour Gate', departsAt: day(3, '09:10'), status: 'scheduled', seatsLeft: 1, fares: [{ class: 'standard', price: 24 }], sales: [] },
    { _id: 109, trainId: 2, from: 'Harbour Gate', to: 'Northam Central', departsAt: day(4, '07:45'), status: 'scheduled', seatsLeft: 40, fares: [{ class: 'first', price: 95 }, { class: 'standard', price: 41 }], sales: [{ class: 'standard', price: 41 }] },
    { _id: 110, trainId: 5, from: 'Lakeside', to: 'Calder Bridge', departsAt: day(4, '16:30'), status: 'scheduled', seatsLeft: 0, fares: [{ class: 'standard', price: 9 }], sales: [] },
  ],
  passengers: [
    { _id: 1, name: 'Amara Osei', email: 'amara@post.example', tier: 'gold', points: 1240, home: { city: 'Port Ellis', zone: 1 }, interests: ['quiet', 'cafe'], favourites: ['Harbour Gate'] },
    { _id: 2, name: 'Ben Whitlock', email: 'ben@post.example', tier: 'standard', points: 310, home: { city: 'Northam', zone: 1 }, interests: ['wifi'], favourites: [] },
    { _id: 3, name: 'Chiara Romano', tier: 'silver', points: 720, home: { city: 'Port Ellis', zone: 2 }, interests: ['cafe'], favourites: ['Lakeside', 'Harbour Gate'] },
    { _id: 4, name: 'Dev Malhotra', email: 'dev@post.example', tier: 'gold', points: 1980, home: { city: 'Calder', zone: 2 }, interests: ['bikes', 'wifi'], favourites: ['Calder Bridge'] },
    { _id: 5, name: 'Elin Strand', email: 'elin@post.example', tier: 'standard', points: 95, interests: [], favourites: [] },
    { _id: 6, name: 'Grace Nakamura', email: null, tier: 'silver', points: 640, home: { city: 'Port Ellis', zone: 2 }, interests: ['bikes', 'cafe'] },
    { _id: 7, name: 'Bo (Robert) Rask', email: 'bo@post.example', tier: 'standard', points: 640, home: { city: 'Westry', zone: 2 }, interests: ['cafe', 'wifi', 'quiet'], favourites: [] },
  ],
  bookings: [
    { _id: 'B1', tripId: 107, passengerId: 1, passengerName: 'Amara Osei', class: 'first', price: 88, status: 'open' },
    { _id: 'B2', tripId: 107, passengerId: 4, passengerName: 'Dev Malhotra', class: 'standard', price: 40, status: 'open' },
    { _id: 'B3', tripId: 101, passengerId: 1, passengerName: 'Amara Osei', class: 'first', price: 84, status: 'travelled' },
    { _id: 'B4', tripId: 101, passengerId: 2, passengerName: 'Ben Whitlock', class: 'standard', price: 38, status: 'travelled' },
    { _id: 'B5', tripId: 109, passengerId: 1, passengerName: 'Amara Osei', class: 'standard', price: 41, status: 'open' },
    { _id: 'B6', tripId: 102, passengerId: 3, passengerName: 'Chiara Romano', class: 'standard', price: 41, status: 'travelled' },
    { _id: 'B7', tripId: 109, passengerId: 2, passengerName: 'Ben Whitlock', class: 'standard', price: 41, status: 'cancelled' },
  ],
})

const written = v => {
  if (v instanceof Date) return `new Date('${v.toISOString().replace('.000', '')}')`
  if (typeof v === 'string') return `'${v}'`
  if (Array.isArray(v)) return `[${v.map(written).join(', ')}]`
  return v !== null && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${written(x)}`).join(', ')} }` : String(v)
}
/** The same data as a file for Node.js. */
export const sampleFile = () => `// Example data to try the app with.\nmodule.exports = {\n${Object.entries(appData()).map(([name, docs]) => `  ${name}: [\n${docs.map(d => `    ${written(d)},`).join('\n')}\n  ],`).join('\n')}\n}\n`
