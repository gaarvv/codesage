// What the depot sells. Coins come from stars and daily jobs.
export const ENGINES = [
  { id: 'puffer', name: 'Little Puffer', about: 'A small tank engine with a big heart.', price: 0 },
  { id: 'railcar', name: 'Valley Railcar', about: 'Smooth, quiet and always on time.', price: 200 },
  { id: 'arrow', name: 'Silver Arrow', about: 'A streamlined classic from the golden age.', price: 400 },
  { id: 'bullet', name: 'Northern Bullet', about: 'Three hundred kilometres an hour, and it looks it.', price: 700 },
]

// `line` means the livery is a reward for finishing that line.
export const LIVERIES = [
  { id: 'moss', name: 'Company green', price: 0, body: '#1f6f5a', stripe: '#f7e6b5', roof: '#123f35' },
  { id: 'poppy', name: 'Poppy', price: 80, body: '#d8402f', stripe: '#fff3d9', roof: '#7d1d15' },
  { id: 'toffee', name: 'Toffee and cream', price: 100, body: '#f2dfb4', stripe: '#7a4524', roof: '#5a3119' },
  { id: 'midnight', name: 'Midnight', price: 150, body: '#1e2d5c', stripe: '#f5c542', roof: '#101a38' },
  { id: 'violet', name: 'Violet hour', price: 150, body: '#6c43b0', stripe: '#ffd1e3', roof: '#3b2168' },
  { id: 'harbour', name: 'Harbour gold', line: 'sql', body: '#f5b301', stripe: '#15454f', roof: '#15454f' },
  { id: 'alpine', name: 'Alpine blue', line: 'postgres', body: '#2563c9', stripe: '#ffffff', roof: '#163a7a' },
  { id: 'canopy', name: 'Canopy', line: 'mongo', body: '#12925a', stripe: '#fbe4a4', roof: '#0b5232' },
  { id: 'neon', name: 'Neon', line: 'node', body: '#231a4b', stripe: '#ff6a45', roof: '#120c2b' },
  { id: 'blossom', name: 'Blossom', line: 'spring', body: '#ee86b0', stripe: '#fff6f3', roof: '#b03a70' },
]

export const SPARE = { id: 'spare', name: 'Spare ticket', about: 'Miss a day, and a spare ticket keeps your streak alive.', price: 60, max: 2 }

export const engineById = id => ENGINES.find(e => e.id === id) ?? ENGINES[0]
export const liveryById = id => LIVERIES.find(l => l.id === id) ?? LIVERIES[0]
