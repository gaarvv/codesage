// The railway every level runs on. SQL tables and Mongo collections describe
// the same world, so learners can carry what they know from line to line.

export const TABLES = {
  stations: {
    about: 'Every station on the network',
    columns: [['id', 'int primary key'], ['name', 'text not null'], ['city', 'text not null'], ['zone', 'int not null'], ['platforms', 'int not null']],
    rows: [
      [1, 'Harbour Gate', 'Port Ellis', 1, 8],
      [2, 'Mill Lane', 'Port Ellis', 2, 4],
      [3, 'Northam Central', 'Northam', 1, 12],
      [4, 'Abbey Fields', 'Northam', 3, 2],
      [5, 'Calder Bridge', 'Calder', 2, 6],
      [6, 'Lakeside', 'Calder', 3, 2],
      [7, 'Westry Park', 'Westry', 2, 5],
      [8, 'Foxglove Halt', 'Westry', 4, 1],
    ],
  },
  trains: {
    about: 'The fleet',
    columns: [['id', 'int primary key'], ['name', 'text not null'], ['kind', 'text not null'], ['capacity', 'int not null'], ['top_speed', 'int not null'], ['built', 'int not null']],
    rows: [
      [1, 'Kestrel', 'express', 420, 300, 2019],
      [2, 'Peregrine', 'express', 380, 320, 2022],
      [3, 'Heron', 'regional', 240, 160, 2008],
      [4, 'Plover', 'regional', 220, 160, 2011],
      [5, 'Wren', 'local', 120, 100, 1998],
      [6, 'Swift', 'express', 400, 300, 2017],
      [7, 'Dunnock', 'local', 110, 90, 1994],
      [8, 'Osprey', 'regional', 260, 180, 2021],
    ],
  },
  trips: {
    about: 'One row per scheduled journey',
    columns: [['id', 'int primary key'], ['train_id', 'int not null references trains(id)'], ['origin_id', 'int not null references stations(id)'], ['destination_id', 'int not null references stations(id)'], ['departs_at', 'timestamp not null'], ['delay_min', 'int not null default 0'], ['status', 'text not null']],
    rows: [
      [101, 1, 1, 3, '2026-03-02 07:15', 0, 'arrived'],
      [102, 2, 3, 1, '2026-03-02 08:00', 12, 'arrived'],
      [103, 3, 1, 5, '2026-03-02 08:20', 4, 'arrived'],
      [104, 5, 5, 6, '2026-03-02 09:10', 0, 'arrived'],
      [105, 4, 3, 7, '2026-03-02 10:05', 27, 'arrived'],
      [106, 1, 3, 1, '2026-03-02 12:30', 3, 'arrived'],
      [107, 6, 1, 7, '2026-03-02 13:45', 0, 'cancelled'],
      [108, 2, 1, 3, '2026-03-03 07:15', 0, 'arrived'],
      [109, 3, 5, 1, '2026-03-03 08:40', 18, 'arrived'],
      [110, 6, 7, 3, '2026-03-03 09:30', 6, 'arrived'],
      [111, 5, 6, 5, '2026-03-03 10:00', 0, 'arrived'],
      [112, 4, 7, 4, '2026-03-03 11:20', 41, 'arrived'],
      [113, 1, 1, 3, '2026-03-03 16:10', 9, 'scheduled'],
      [114, 2, 3, 7, '2026-03-03 17:00', 0, 'scheduled'],
      [115, 3, 1, 2, '2026-03-03 18:25', 0, 'cancelled'],
      [116, 6, 3, 5, '2026-03-03 19:05', 2, 'scheduled'],
    ],
  },
  passengers: {
    about: 'People with an account',
    columns: [['id', 'int primary key'], ['name', 'text not null'], ['email', 'text unique'], ['tier', "text not null default 'standard'"], ['home_station_id', 'int references stations(id)']],
    rows: [
      [1, 'Amara Osei', 'amara@post.example', 'gold', 1],
      [2, 'Ben Whitlock', 'ben@post.example', 'standard', 3],
      [3, 'Chiara Romano', null, 'silver', 1],
      [4, 'Dev Malhotra', 'dev@post.example', 'gold', 5],
      [5, 'Elin Strand', 'elin@post.example', 'standard', 7],
      [6, 'Farid Aziz', null, 'standard', 3],
      [7, 'Grace Nakamura', 'grace@post.example', 'silver', 2],
      [8, 'Hugo Bell', 'hugo@post.example', 'standard', 1],
      [9, 'Ines Duarte', 'ines@post.example', 'gold', 3],
      [10, 'Jonah Pike', null, 'standard', null],
    ],
  },
  tickets: {
    about: 'Every ticket sold',
    columns: [['id', 'int primary key'], ['trip_id', 'int not null references trips(id)'], ['passenger_id', 'int not null references passengers(id)'], ['class', 'text not null'], ['price', 'numeric(8,2) not null']],
    rows: [
      [1, 101, 1, 'first', 84], [2, 101, 2, 'standard', 38], [3, 101, 8, 'standard', 38],
      [4, 102, 9, 'first', 92], [5, 102, 6, 'standard', 41], [6, 103, 4, 'standard', 26],
      [7, 103, 3, 'standard', 26], [8, 104, 4, 'standard', 9], [9, 105, 5, 'standard', 33],
      [10, 105, 9, 'first', 71], [11, 106, 1, 'first', 84], [12, 107, 7, 'standard', 45],
      [13, 107, 8, 'standard', 45], [14, 108, 1, 'first', 84], [15, 108, 2, 'standard', 38],
      [16, 109, 4, 'first', 58], [17, 110, 5, 'standard', 33], [18, 110, 9, 'first', 71],
      [19, 111, 4, 'standard', 9], [20, 112, 5, 'standard', 22], [21, 113, 1, 'first', 88],
      [22, 113, 7, 'standard', 40], [23, 114, 9, 'first', 71], [24, 116, 6, 'standard', 29],
    ],
  },
}

const literal = v => (v === null ? 'null' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`)

/** SQL that builds the railway from the tables above. */
export function seedSql() {
  return Object.entries(TABLES).map(([name, t]) => {
    const cols = t.columns.map(([c, type]) => `${c} ${type}`).join(', ')
    const rows = t.rows.map(r => `(${r.map(literal).join(', ')})`).join(', ')
    return `create table ${name} (${cols}); insert into ${name} values ${rows};`
  }).join('\n')
}

/** The same, laid out for people to read. Learners take it home with their project. */
export function railwayFile() {
  return `-- The railway: every table of the course, with all its rows.\n${Object.entries(TABLES).map(([name, t]) => `
CREATE TABLE ${name} (
${t.columns.map(([c, type]) => `  ${c} ${type}`).join(',\n')}
);
INSERT INTO ${name} VALUES
${t.rows.map(r => `  (${r.map(literal).join(', ')})`).join(',\n')};
`).join('')}`
}

/** Fresh Mongo collections. A function, so no run can change another's data. */
export function seedCollections() {
  return {
    trains: [
      { _id: 1, name: 'Kestrel', kind: 'express', capacity: 420, specs: { topSpeed: 300, cars: 8 }, tags: ['wifi', 'cafe', 'quiet'] },
      { _id: 2, name: 'Peregrine', kind: 'express', capacity: 380, specs: { topSpeed: 320, cars: 7 }, tags: ['wifi', 'cafe'] },
      { _id: 3, name: 'Heron', kind: 'regional', capacity: 240, specs: { topSpeed: 160, cars: 5 }, tags: ['wifi', 'bikes'] },
      { _id: 4, name: 'Plover', kind: 'regional', capacity: 220, specs: { topSpeed: 160, cars: 4 }, tags: ['bikes'] },
      { _id: 5, name: 'Wren', kind: 'local', capacity: 120, specs: { topSpeed: 100, cars: 2 }, tags: ['bikes'] },
      { _id: 6, name: 'Swift', kind: 'express', capacity: 400, specs: { topSpeed: 300, cars: 8 }, tags: ['wifi', 'quiet'] },
    ],
    trips: [
      { _id: 101, trainId: 1, from: 'Harbour Gate', to: 'Northam Central', delayMin: 0, status: 'arrived', stops: ['Mill Lane', 'Calder Bridge'], sales: [{ class: 'first', price: 84 }, { class: 'standard', price: 38 }, { class: 'standard', price: 38 }] },
      { _id: 102, trainId: 2, from: 'Northam Central', to: 'Harbour Gate', delayMin: 12, status: 'arrived', stops: [], sales: [{ class: 'first', price: 92 }, { class: 'standard', price: 41 }] },
      { _id: 103, trainId: 3, from: 'Harbour Gate', to: 'Calder Bridge', delayMin: 4, status: 'arrived', stops: ['Mill Lane'], sales: [{ class: 'standard', price: 26 }, { class: 'standard', price: 26 }] },
      { _id: 104, trainId: 5, from: 'Calder Bridge', to: 'Lakeside', delayMin: 0, status: 'arrived', stops: [], sales: [{ class: 'standard', price: 9 }] },
      { _id: 105, trainId: 4, from: 'Northam Central', to: 'Westry Park', delayMin: 27, status: 'arrived', stops: ['Abbey Fields'], sales: [{ class: 'standard', price: 33 }, { class: 'first', price: 71 }] },
      { _id: 106, trainId: 6, from: 'Harbour Gate', to: 'Westry Park', delayMin: 0, status: 'cancelled', stops: ['Calder Bridge'], sales: [] },
      { _id: 107, trainId: 1, from: 'Northam Central', to: 'Harbour Gate', delayMin: 9, status: 'scheduled', stops: ['Calder Bridge'], sales: [{ class: 'first', price: 88 }, { class: 'standard', price: 40 }] },
      { _id: 108, trainId: 3, from: 'Calder Bridge', to: 'Harbour Gate', delayMin: 18, status: 'arrived', stops: ['Mill Lane'], sales: [{ class: 'first', price: 58 }] },
    ],
    passengers: [
      { _id: 1, name: 'Amara Osei', tier: 'gold', points: 1240, home: { city: 'Port Ellis', zone: 1 }, interests: ['quiet', 'cafe'] },
      { _id: 2, name: 'Ben Whitlock', tier: 'standard', points: 310, home: { city: 'Northam', zone: 1 }, interests: ['wifi'] },
      { _id: 3, name: 'Chiara Romano', tier: 'silver', points: 720, home: { city: 'Port Ellis', zone: 2 }, interests: ['cafe'] },
      { _id: 4, name: 'Dev Malhotra', tier: 'gold', points: 1980, home: { city: 'Calder', zone: 2 }, interests: ['bikes', 'wifi'] },
      { _id: 5, name: 'Elin Strand', tier: 'standard', points: 95, home: { city: 'Westry', zone: 2 }, interests: [] },
      { _id: 6, name: 'Grace Nakamura', tier: 'silver', points: 640, home: { city: 'Port Ellis', zone: 2 }, interests: ['bikes'] },
    ],
  }
}
