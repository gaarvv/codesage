// Module 4: data without a fixed shape, and finding things in it.
import { ask, careful, works } from '../../checks.js'
import { both, failing, film, keep } from '../../film.js'
import { check, own, rowsFrom, rowsOf, written } from '../sql/parts.js'
import m3 from './m3.js'
import { CLEAN, demoRuns, FILLED, PEOPLE } from './parts.js'

const EQUIPMENT = own('equipment', 'What each train has on board', [['train', 'text primary key'], ['features', "text[] not null default '{}'"]], [
  ['Kestrel', '{wifi,cafe,quiet}'], ['Peregrine', '{wifi,cafe}'], ['Heron', '{wifi,bikes}'], ['Plover', '{bikes}'], ['Wren', '{}'], ['Swift', '{wifi,quiet}'],
])
const NOTICES = own('notices', 'Messages on the website', [['id', 'int primary key'], ['title', 'text not null'], ['body', 'text']], [
  [1, 'Delays at Westry Park', 'Fog on the line. Trains are running late all morning.'],
  [2, 'New cafe at Harbour Gate', 'Fresh coffee from 6 in the morning.'],
  [3, 'Track works in Calder', 'Buses replace all trains to Lakeside.'],
  [4, 'Friday nights', 'The last train now leaves at 23:40.'],
  [5, 'Delayed refunds', null],
])
const page = (city, stations) => JSON.stringify({ city, stations })
const found = t => t.sql("SELECT id FROM notices WHERE search @@ websearch_to_tsquery('english', 'coffee') ORDER BY id")

const lessons = {
  'pg-json-build': {
    mode: 'write', tables: ['passengers', 'tickets'],
    story: 'The app’s profile page asks the database 31 times: once for the person, and once for each ticket. On a train with bad wifi, that takes a while.',
    learn: [
      '`json_build_object(\'name\', p.name, …)` makes an object. First the name of a field, then its value, and so on.',
      '`json_agg(… ORDER BY …)` collects the values of a group in a list. Put an object inside, and you get a list of objects.',
      'With `LEFT JOIN`, somebody without tickets gets the list `[null]`. Leave that out with `FILTER (WHERE k.id IS NOT NULL)`, and turn “no list” into an empty one with `COALESCE(…, \'[]\')`.',
      'So one query can bring everything a screen needs, in just the right shape.',
    ],
    example: "SELECT json_build_object(\n  'city', city,\n  'stations', json_agg(name ORDER BY name)\n) AS page\nFROM stations\nWHERE city IN ('Calder', 'Northam')\nGROUP BY city;",
    visual: film('stations', ['name', 'city'], rowsOf('stations', [3, 4, 5, 6]))
      .step([5, 6], 'Four stations, in two cities.', { tint: 'city' })
      .step([3, 7], '`json_agg` puts the names of each city into a list.', () => ({ cols: ['city', 'names'], tint: 'city', rows: [{ key: 3, city: 'Northam', names: '["Abbey Fields","Northam Central"]' }, { key: 5, city: 'Calder', names: '["Calder Bridge","Lakeside"]' }], into: { 4: 3, 6: 5 } }))
      .step([1, 2, 3], '`json_build_object` wraps it up, with a name for each part.', { cols: ['page'], rows: [{ key: 3, page: page('Northam', ['Abbey Fields', 'Northam Central']) }, { key: 5, page: page('Calder', ['Calder Bridge', 'Lakeside']) }] })
      .step([4], 'One row for each city, ready for the app.', { hot: ['page'] }).done(),
    task: 'For every `gold` passenger, return one row with the column `page`: an object with the `name`, and `tickets`, a list of objects with `trip` (the trip’s id) and `price`. Sort each list by trip. Somebody without tickets gets an empty list.',
    starter: "SELECT json_build_object(\n  'name', p.name,\n  \n) AS page\nFROM passengers p\nLEFT JOIN tickets k ON k.passenger_id = p.id\n",
    solution: "SELECT json_build_object('name', p.name, 'tickets', COALESCE(json_agg(json_build_object('trip', k.trip_id, 'price', k.price) ORDER BY k.trip_id) FILTER (WHERE k.id IS NOT NULL), '[]')) AS page FROM passengers p LEFT JOIN tickets k ON k.passenger_id = p.id WHERE p.tier = 'gold' GROUP BY p.id",
    also: "INSERT INTO passengers VALUES (11, 'Abel Moreau', NULL, 'gold', NULL)",
    hints: ['Each ticket becomes `json_build_object(\'trip\', k.trip_id, \'price\', k.price)`.', 'Collect them: `json_agg(json_build_object(…) ORDER BY k.trip_id) FILTER (WHERE k.id IS NOT NULL)`, with `COALESCE(…, \'[]\')` around it.', 'Finish with `WHERE p.tier = \'gold\'` and `GROUP BY p.id`.'],
    takeaway: 'Asking once for each row is the most common reason for slow apps. It even has a name: the N+1 problem.',
  },

  'pg-arrays': {
    mode: 'write', tables: [], ...EQUIPMENT,
    story: 'Wifi, a cafe, space for bikes. Every train has a few of these, and next year there’ll be new ones.',
    learn: [
      'A column can hold a list: `text[]`. You write one as `ARRAY[\'wifi\', \'cafe\']` or `\'{wifi,cafe}\'`.',
      '`\'wifi\' = ANY(features)` asks whether it’s in the list. `features @> ARRAY[\'wifi\', \'quiet\']` asks for all of them, and `&&` for at least one.',
      '`cardinality(features)` counts the entries, and `array_append(features, \'cafe\')` adds one.',
      '`unnest` turns a list into rows: `FROM equipment, unnest(features) AS feature`. Then you can group and count.',
    ],
    example: "SELECT train\nFROM equipment\nWHERE features @> ARRAY['wifi', 'quiet'];",
    visual: film('equipment', ['train', 'features'], rowsFrom(EQUIPMENT, 'equipment'))
      .step([2], 'Each train has a list. Some are long, and one is empty.', { hot: ['features'] })
      .step([3], '`@>` means “contains”. Is `wifi` in the list, and `quiet` too?', both(failing(r => ['wifi', 'quiet'].every(f => r.features.includes(f))), { hot: ['features'] }))
      .step([1, 3], 'Two trains have both.', both(keep(r => ['wifi', 'quiet'].every(f => r.features.includes(f))), { cols: ['train'] })).done(),
    task: 'Find all trains that have `wifi`, but no `quiet` zone. Show the `train`, and how many features it has as `extras`.',
    starter: 'SELECT train, \nFROM equipment\nWHERE ',
    solution: "SELECT train, cardinality(features) AS extras FROM equipment WHERE 'wifi' = ANY(features) AND NOT 'quiet' = ANY(features)",
    also: "INSERT INTO equipment VALUES ('Lark', '{bikes,wifi,cafe}'), ('Rook', '{quiet,bikes}'), ('Merlin', '{bikes}')",
    hints: ['Count the list with `cardinality(features) AS extras`.', 'The first test is `\'wifi\' = ANY(features)`.', 'Turn the second one around with `NOT`: `AND NOT \'quiet\' = ANY(features)`.'],
    takeaway: 'A list is right for simple labels. As soon as an entry has details of its own, like a price, give it a table.',
  },

  'pg-search': {
    mode: 'write', tables: [], ...NOTICES,
    story: 'Passengers search for “delay” and find nothing, because the notice says “delays”. A computer takes things literally. People don’t.',
    learn: [
      '`to_tsvector(\'english\', body)` breaks a text into words, in their basic form. “Trains are running” becomes `train` and `run`.',
      '`websearch_to_tsquery(\'english\', …)` does the same with what somebody typed. It understands `"exact words"` and `-without`, and never fails, whatever they type.',
      '`@@` asks whether the two match.',
      'Watch out for `NULL`: a title joined with a missing body is `NULL`, and can’t be found. Use `COALESCE(body, \'\')`.',
    ],
    example: "SELECT title\nFROM notices\nWHERE to_tsvector('english', body)\n  @@ websearch_to_tsquery('english', 'running train');",
    visual: film('notices', ['title', 'body'], rowsFrom(NOTICES, 'notices').slice(0, 4).map(r => ({ ...r, body: r.body.length > 40 ? `${r.body.slice(0, 38)}…` : r.body })))
      .step([2], 'Four notices. The first says “trains” and “running”.')
      .step([3], '`to_tsvector` keeps the basic form of each word, and drops words like “the”.', ({ rows }) => ({ cols: ['title', 'words'], other: ['words'], rows: rows.map(r => ({ ...r, words: { 1: 'fog, line, train, run, late, morn', 2: 'fresh, coffe, 6, morn', 3: 'buse, replac, train, lakesid', 4: 'last, train, leav, 23:40' }[r.key] })) }))
      .step([4], 'The search becomes `run` and `train`. Both have to be there.', both(failing(r => r.key === 1), { hot: ['words'] }))
      .step([1], 'So “running train” finds “Trains are running”.', both(keep(r => r.key === 1), { cols: ['title'] })).done({ loose: true }),
    task: 'Show the `id` and `title` of all notices about `delays`. The word can be in the title or in the body, in any form, and some notices have no body.',
    starter: "SELECT id, title\nFROM notices\nWHERE to_tsvector('english', title)\n  @@ websearch_to_tsquery('english', 'delays');\n",
    solution: "SELECT id, title FROM notices WHERE to_tsvector('english', title || ' ' || COALESCE(body, '')) @@ websearch_to_tsquery('english', 'delays')",
    also: "INSERT INTO notices VALUES (6, 'Good news', 'The delay is over.'), (7, 'No news', NULL), (8, 'Westry', 'We’re delaying the opening.')",
    rules: [{ test: /to_tsvector/i, message: 'The result is right for this data. Use to_tsvector and @@, so that it finds every form of the word.' }],
    hints: ['Search in both: join the texts with `title || \' \' || body`.', 'If there’s no body, that gives `NULL`. So use `COALESCE(body, \'\')`.', '`to_tsvector(\'english\', title || \' \' || COALESCE(body, \'\'))` goes on the left of `@@`.'],
    takeaway: 'You get a decent search without any other system. Many products never need more than this.',
  },

  'pg-generated': {
    mode: 'write', tables: [], ...NOTICES,
    story: 'The search works, but it breaks up every text again each time somebody types. The answer never changes, so why work it out a thousand times?',
    learn: [
      'A **generated column** is worked out by Postgres each time the row is saved, and stored with it.',
      '`ADD COLUMN size text GENERATED ALWAYS AS (…) STORED`. Nobody can write into it, so it’s never out of date.',
      'It can only use columns of its own row, and nothing that changes by itself, like `now()`.',
      'For a search column, the type is `tsvector`.',
    ],
    example: "ALTER TABLE trains ADD COLUMN size text\n  GENERATED ALWAYS AS (\n    CASE WHEN capacity >= 300 THEN 'large' ELSE 'small' END\n  ) STORED;\n\nUPDATE trains SET capacity = 310 WHERE id = 8;",
    visual: film('trains', ['id', 'name', 'capacity'], rowsOf('trains', [6, 7, 8]))
      .step([1], 'Three trains, and a new column is coming.')
      .step([2, 3, 4], 'Postgres works it out for every row that’s there.', ({ rows }) => ({ cols: ['id', 'name', 'capacity', 'size'], other: ['size'], rows: rows.map(r => ({ ...r, size: r.capacity >= 300 ? 'large' : 'small' })) }))
      .step([6], 'Osprey gets more seats…', ({ rows }) => ({ other: ['size'], hot: ['capacity'], rows: rows.map(r => (r.id === 8 ? { ...r, capacity: 310 } : r)), fresh: [8] }))
      .step([3], '…and its size follows, all by itself.', ({ rows }) => ({ hot: ['size'], rows: rows.map(r => (r.id === 8 ? { ...r, size: 'large' } : r)), fresh: [8] }))
      .done({ only: { trains: [6, 7, 8] }, check: 'SELECT id, name, capacity, size FROM trains ORDER BY id' }),
    task: 'Give `notices` a generated column `search` of the type `tsvector`, made in `english` from the title and the body. A notice without a body must still be found by its title.',
    starter: 'ALTER TABLE notices ADD COLUMN search tsvector\n  GENERATED ALWAYS AS (\n    \n  ) STORED;\n',
    solution: "ALTER TABLE notices ADD COLUMN search tsvector GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || COALESCE(body, ''))) STORED;",
    tests: [
      check('The notices that exist can be found', async t => t.assert.equal(await found(t), [{ id: 2 }], 'the search for “coffee”')),
      check('It searches the title too, without a body', async t => t.assert.equal(await t.sql("SELECT id FROM notices WHERE search @@ websearch_to_tsquery('english', 'refund')"), [{ id: 5 }], 'the search for “refund”')),
      check('New notices are found right away', async t => { await t.sql("INSERT INTO notices (id, title, body) VALUES (6, 'Free coffees', 'Today only.')"); t.assert.equal(await found(t), [{ id: 2 }, { id: 6 }], 'the search for “coffee”') }),
      check('It follows every change', async t => { await t.sql("UPDATE notices SET body = 'Fresh tea from 6.' WHERE id = 2"); t.assert.equal(await found(t), [], 'the search for “coffee”') }),
    ],
    hints: ['Between the brackets goes the same as in the last stop, without the search itself.', 'The left side was `to_tsvector(\'english\', …)`.', 'Join the title and the body: `title || \' \' || COALESCE(body, \'\')`.'],
    takeaway: 'Work it out once, when it’s written. Read it a million times.',
  },
}

const EXTRAS = 'db/4-extras.sql'
const SEARCH = `-- Extras for trips and bookings, and a search over all of it.
ALTER TABLE trips ADD COLUMN features text[] NOT NULL DEFAULT '{}';
ALTER TABLE trips ADD COLUMN notes text NOT NULL DEFAULT '';
ALTER TABLE trips ADD COLUMN search tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', origin || ' ' || destination || ' ' || notes)
  ) STORED;

-- What a customer wants with a booking, such as {"bike": 1, "meal": "vegan"}.
ALTER TABLE bookings ADD COLUMN extras jsonb NOT NULL DEFAULT '{}'
  CHECK (jsonb_typeof(extras) = 'object');

-- Trips you can still catch, with all these words and all these features.
CREATE FUNCTION search_trips(words text, needs text[]) RETURNS SETOF trips
LANGUAGE sql STABLE AS $$
  SELECT *
  FROM trips
  WHERE departs_at > now()
    AND (trim(words) = '' OR search @@ websearch_to_tsquery('english', words))
    AND features @> needs
  ORDER BY departs_at
$$;

-- Everything the screen about one trip needs, in one go.
CREATE FUNCTION trip_page(trip int) RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'id', t.id,
    'origin', t.origin,
    'destination', t.destination,
    'seatsLeft', t.seats_left,
    'features', t.features,
    'passengers', COALESCE(
      jsonb_agg(jsonb_build_object('name', c.name, 'extras', b.extras) ORDER BY b.id)
        FILTER (WHERE b.id IS NOT NULL),
      '[]'
    )
  )
  FROM trips t
  LEFT JOIN bookings b ON b.trip_id = t.id AND b.cancelled_at IS NULL
  LEFT JOIN customers c ON c.id = b.customer_id
  WHERE t.id = trip
  GROUP BY t.id
$$;
`
const RICH = `${PEOPLE} INSERT INTO trips (origin, destination, departs_at, seats, seats_left, price, features, notes) VALUES
  ('Harbour Gate', 'Northam Central', now() + interval '3 days', 3, 3, 84, '{wifi,cafe,quiet}', 'Bicycles can’t travel on this train.'),
  ('Harbour Gate', 'Lakeside', now() + interval '2 days', 40, 40, 26.5, '{wifi,bikes}', 'Stops for swimming at the lake.'),
  ('Northam Central', 'Westry Park', now() + interval '1 day', 60, 60, 33, '{}', ''),
  ('Harbour Gate', 'Lakeside', now() - interval '1 hour', 40, 40, 26.5, '{wifi,bikes}', 'This one is gone.');`
const hits = async (t, words, needs = '{}') => (await t.sql(`SELECT id FROM search_trips('${words}', '${needs}')`)).map(r => r.id)

const build = {
  intro: 'Customers want to bring bikes, order vegan meals, and find “the train with wifi to the lake”. You can’t make a column for every wish. Time for lists, JSON and a real search.',
  steps: [
    'In `db/4-extras.sql`, add to `trips`: `features`, a required list of text that starts empty, and `notes`, required text that starts as an empty text.',
    'Add to `bookings`: `extras`, required `jsonb` that starts as `{}`. It must be an object, never a list or a number.',
    'Give `trips` a generated column `search`, in `english`, made from the origin, the destination and the notes.',
    'Write `search_trips(words text, needs text[])`, which returns `SETOF trips`: those that haven’t left yet, match the words, and have **all** the features in `needs`. Blank words match every trip. The first to leave comes first. `STABLE` in its first lines promises that it only reads, which helps Postgres to make it fast.',
    'Write `trip_page(trip int)`, which returns one `jsonb` object with `id`, `origin`, `destination`, `seatsLeft`, `features` and `passengers`. That’s a list of objects with `name` and `extras`, one for each open booking, in the order they were made.',
  ],
  railway: false,
  adds: { [EXTRAS]: '-- Extras for trips and bookings, and a search over all of it.\n\n\n-- Trips you can still catch, with all these words and all these features.\nCREATE FUNCTION search_trips(words text, needs text[]) RETURNS SETOF trips\nLANGUAGE sql STABLE AS $$\n  SELECT *\n  FROM trips\n$$;\n' },
  solution: { ...m3.build.solution, [EXTRAS]: SEARCH },
  checks: [
    ...works(
      check('New trips and bookings start with nothing extra', async t => {
        await t.sql(`${FILLED} SELECT book_seat(1, 1)`)
        t.assert.equal(await t.sql('SELECT features, notes FROM trips WHERE id = 1'), [{ features: [], notes: '' }], 'the trip')
        t.assert.equal(await t.sql('SELECT extras FROM bookings'), [{ extras: {} }], 'the booking')
      }),
      check('You can search by place', async t => { await t.sql(RICH); t.assert.equal(await hits(t, 'lakeside'), [2], 'the trips found with “lakeside”'); t.assert.equal(await hits(t, 'northam'), [3, 1], 'the trips found with “northam”') }),
      check('You can search by a word in the notes, in any form', async t => { await t.sql(RICH); t.assert.equal(await hits(t, 'bicycle'), [1], 'the trips found with “bicycle”'); t.assert.equal(await hits(t, 'swim'), [2], 'the trips found with “swim”') }),
      check('You can ask for features', async t => { await t.sql(RICH); t.assert.equal(await hits(t, 'harbour', '{quiet}'), [1], 'the trips from Harbour Gate with a quiet zone') }),
      check('One call loads the page of a trip', async t => {
        await t.sql(`${RICH} SELECT book_seat(1, 2); SELECT book_seat(1, 1); UPDATE bookings SET extras = '{"bike": 1}' WHERE id = 2`)
        const [{ page: got }] = await t.sql('SELECT trip_page(1) AS page')
        t.assert.equal(got, { id: 1, origin: 'Harbour Gate', destination: 'Northam Central', seatsLeft: 1, features: ['wifi', 'cafe', 'quiet'], passengers: [{ name: 'Ben Whitlock', extras: {} }, { name: 'Amara Osei', extras: { bike: 1 } }] }, 'the page')
      }),
      demoRuns,
    ),
    ...careful(
      check('Extras are always an object', async t => {
        await t.sql(`${FILLED} SELECT book_seat(1, 1); UPDATE bookings SET extras = '{"meal": "vegan"}'`)
        for (const bad of ['[1, 2]', '"bike"', '7', 'null']) await t.refuses(`UPDATE bookings SET extras = '${bad}'`, `The extras of a booking are ${bad} now, which isn’t an object.`)
      }),
      check('A list of features can be empty, but not missing', async t => { await t.sql(FILLED); await t.refuses('UPDATE trips SET features = NULL', 'A trip has no list of features at all. Make the column NOT NULL.'); await t.refuses('UPDATE trips SET notes = NULL', 'The notes of a trip are missing, and then the search can’t find it. Make the column NOT NULL.') }),
      check('A train that has left isn’t found', async t => { await t.sql(RICH); t.assert.equal(await hits(t, 'gone'), [], 'the trips found with “gone”') }),
      check('Every feature has to be there', async t => { await t.sql(RICH); t.assert.equal(await hits(t, '', '{wifi,bikes}'), [2], 'the trips with wifi and bikes') }),
      check('Blank words find all trips, the first to leave first', async t => { await t.sql(RICH); t.assert.equal(await hits(t, ''), [3, 2, 1], 'the trips found with nothing'); t.assert.equal(await hits(t, '   '), [3, 2, 1], 'the trips found with spaces') }),
      check('Strange searches do no harm', async t => { await t.sql(RICH); t.assert.equal(await hits(t, 'harbour & ( !'), [2, 1], 'the trips found with “harbour & ( !”'); t.assert.equal(await hits(t, 'harbour -lakeside'), [1], 'the trips found with “harbour -lakeside”') }),
      check('The search follows every change', async t => { await t.sql(`${RICH} UPDATE trips SET notes = 'Live music on board.' WHERE id = 3`); t.assert.equal(await hits(t, 'music'), [3], 'the trips found with “music”') }),
      check('A page without passengers has an empty list', async t => { await t.sql(`${RICH} SELECT book_seat(1, 1); SELECT cancel_booking(1)`); t.assert.equal((await t.sql('SELECT trip_page(1) AS page'))[0].page?.passengers, [], 'the passengers, after the only one cancelled'); t.assert.equal((await t.sql('SELECT trip_page(3) AS page'))[0].page?.passengers, [], 'the passengers of a trip nobody booked') }),
      check('There’s no page for a trip that doesn’t exist', async t => { await t.sql(RICH); t.assert.equal(await t.sql('SELECT trip_page(99) AS page'), [{ page: null }], 'the page of trip 99') }),
    ),
    ...CLEAN(['The search column looks after itself', code => /generated\s+always\s+as\s*\([\s\S]*?to_tsvector/i.test(code), 'Make `search` a generated column, so that no app ever has to remember to update it.'], ['The first files are as they were', (code, files) => !/features/i.test(files['db/1-tables.sql'] ?? ''), 'Don’t change `db/1-tables.sql`. It has already run. A new file with `ALTER TABLE` brings every database up to date.']),
  ],
  hints: ['The rule for the extras is `CHECK (jsonb_typeof(extras) = \'object\')`. The search column is like the one from the last stop, with `origin || \' \' || destination || \' \' || notes`.', 'In `search_trips`, combine three tests: `departs_at > now()`, `(trim(words) = \'\' OR search @@ websearch_to_tsquery(\'english\', words))` and `features @> needs`.', 'For `trip_page`, join bookings and customers with `LEFT JOIN`, group by the trip, and collect the people with `jsonb_agg(…) FILTER (WHERE b.id IS NOT NULL)` inside a `COALESCE(…, \'[]\')`. A function in `LANGUAGE sql STABLE` is just the query between the `$$`.'],
  takeaway: 'Fixed columns for what you always have, lists and JSON for what varies, and one search over everything.',
}

const ORDERS = own('orders', 'What people ordered in the app', [['id', 'int primary key'], ['body', 'jsonb not null']], [
  [1, '{"seat":"12A","extras":{"bike":true,"meals":2}}'], [2, '{"seat":"3C","extras":{"meals":1}}'], [3, '{"seat":"7B","extras":{"bike":true}}'], [4, '{"seat":"9D"}'], [5, '{"seat":"1A","extras":{"bike":false,"meals":4}}'],
])

const test = {
  questions: [
    ask('What’s the difference between `->` and `->>`?', ['`->` gives JSON, `->>` gives text', '`->>` goes two levels deep', '`->` is older', 'There’s none'], 'So you use `->` on the way in, and `->>` for the last step.'),
    ask('Why is this wrong?', ['It compares text, and “9” comes after “12”', '`->>` can’t read numbers', '`<` doesn’t work here', 'It’s right'], 'Convert it first: `(body->>\'volts\')::int < 12`.', "SELECT id FROM signal_events\nWHERE body->>'volts' < '12';"),
    ask('When is a normal column better than `jsonb`?', ['When every row has the value', 'When the value is a number', 'When the table is large', 'Never'], 'A column has a type, can have rules, and is easier to search.'),
    ask('Which trains does `features && ARRAY[\'wifi\', \'cafe\']` find?', ['Those with at least one of the two', 'Those with both', 'Those with exactly these two', 'Those with neither'], '`&&` means “overlaps”. For both, use `@>`.'),
    ask('What does `to_tsvector(\'english\', \'The trains were running\')` keep?', ['`train` and `run`', 'All four words', '`trains` and `running`', 'Only `running`'], 'Small words are dropped, and the others are cut down to their basic form.'),
    ask('Why use `websearch_to_tsquery` for what people type?', ['It never fails, whatever they type', 'It’s the only one', 'It searches the web', 'It corrects their spelling'], '`to_tsquery` has a syntax of its own, and stops with an error on “harbour gate”.'),
    ask('What can a generated column use?', ['Other columns of the same row', 'Other tables', '`now()`', 'The row before'], 'It’s worked out when the row is saved, and only from the row itself.'),
    ask('A page needs one trip and its 40 passengers. How many queries should it take?', ['One', '41', '40', '2 per passenger'], 'Collect the passengers with `json_agg`, or at least fetch them all with a second query.'),
    ask('`title || \' \' || body`, and the body is `NULL`. What comes out?', ['`NULL`', 'The title', 'The title and a space', 'An error'], 'Anything joined with `NULL` is `NULL`. Use `COALESCE(body, \'\')`.'),
    ask('What does `unnest(features)` do?', ['It makes one row for each entry of the list', 'It empties the list', 'It sorts the list', 'It counts the entries'], 'Then you can group and count them like any other rows.'),
    ask('Somebody wants to store a price for each feature. What now?', ['Give features a table of their own', 'Add a second list with prices', 'Write the price into the text', 'Use a generated column'], 'Two lists that have to stay in the same order will get out of step one day.'),
  ],
  tasks: [
    {
      name: 'Bikes on board', tables: [], ...ORDERS,
      task: 'Find all orders with a `bike`, which means it’s `true` inside of `extras`. Show the `id`, and the `seat` as text.',
      starter: 'SELECT id, \nFROM orders\n',
      solution: "SELECT id, body->>'seat' AS seat FROM orders WHERE body @> '{\"extras\":{\"bike\":true}}'",
      also: "INSERT INTO orders VALUES (6, '{\"seat\":\"2B\",\"bike\":true}'), (7, '{\"seat\":\"5B\",\"extras\":{\"bike\":true}}')",
    },
    {
      name: 'The fleet, by kind', tables: ['trains'],
      task: 'Return one row for each `kind`, with a single column `page`: an object with the `kind`, and `trains`, a list of objects with `name` and `seats` (the capacity). Sort each list by name.',
      starter: 'SELECT json_build_object(\n  \n) AS page\nFROM trains\n',
      solution: "SELECT json_build_object('kind', kind, 'trains', json_agg(json_build_object('name', name, 'seats', capacity) ORDER BY name)) AS page FROM trains GROUP BY kind",
      also: "INSERT INTO trains VALUES (9, 'Avocet', 'local', 90, 90, 2024)",
    },
    {
      name: 'What’s popular', tables: [], ...EQUIPMENT,
      task: 'Show each `feature`, and how many `trains` have it. The most common comes first, and equal ones are in order of the alphabet.',
      starter: 'SELECT feature, \nFROM equipment\n',
      solution: 'SELECT feature, COUNT(*) AS trains FROM equipment, unnest(features) AS feature GROUP BY feature ORDER BY trains DESC, feature', ordered: true,
      also: "INSERT INTO equipment VALUES ('Lark', '{bikes,ski}'), ('Rook', '{bikes,ski}')",
    },
    {
      name: 'The tax, always right', tables: ['tickets'],
      task: 'Give `tickets` a generated column `tax` of the type `numeric`: 10 percent of the `price`, rounded to 2 decimals.',
      starter: 'ALTER TABLE tickets ',
      solution: 'ALTER TABLE tickets ADD COLUMN tax numeric GENERATED ALWAYS AS (ROUND(price * 0.1, 2)) STORED;',
      tests: [
        check('Every ticket has its tax', async t => t.assert.equal(await t.sql('SELECT id, tax FROM tickets WHERE id IN (1, 2, 8) ORDER BY id'), [{ id: 1, tax: 8.4 }, { id: 2, tax: 3.8 }, { id: 8, tax: 0.9 }], 'the tax')),
        check('It follows the price', async t => { await t.sql('UPDATE tickets SET price = 99.99 WHERE id = 1'); t.assert.equal(await t.sql('SELECT tax FROM tickets WHERE id = 1'), [{ tax: 10 }], 'the tax on 99.99') }),
        written('Postgres works it out', /generated\s+always/i, 'Use GENERATED ALWAYS AS.'),
      ],
    },
  ],
}

export default { lessons, build, test }
