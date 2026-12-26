import { Check, Coin } from '../components/Icons.jsx'
import { Crossing } from '../components/Rails.jsx'
import TrainArt from '../components/TrainArt.jsx'
import { ENGINES, LIVERIES, SPARE } from '../content/depot.js'
import { lineOf } from '../content/lines.js'
import { COINS } from '../game/rules.js'
import { suggest } from '../game/scores.js'
import { play } from '../game/sound.js'
import { buy, fit, owns, summary, useProgress } from '../game/store.js'

function Action({ item, kind, progress }) {
  const { coins, train } = progress
  if (train[kind] === item.id) return <p className="fitted"><Check size={18} />On your train</p>
  if (owns(item, progress)) return <button className="btn btn-quiet" onClick={() => { fit(kind, item); play('tap') }}>Use {item.name}</button>
  if (item.line) return <p className="quiet">Pass every build and test in {lineOf(item.line).name} to win this.</p>
  if (coins < item.price) return <p className="price" aria-label={`${item.price} coins. You need ${item.price - coins} more`}><Coin size={20} />{item.price}<small>{item.price - coins} more to go</small></p>
  return <button className="btn btn-main" aria-label={`Buy ${item.name} for ${item.price} coins`} onClick={() => { if (buy(item)) play('coin') }}>Buy for {item.price}<Coin size={20} /></button>
}

export default function Depot() {
  const progress = useProgress()
  const { train } = summary(progress)
  const country = suggest(progress)?.line ?? 'sql'
  return (
    <div className="depot">
      <header className="map-hero">
        <Crossing line={country} view="0 90 1200 330">
          <div className="map-name"><h1>The depot</h1><p>Make the train yours. You’ll see it at every stop.</p></div>
        </Crossing>
      </header>
      <div className="depot-body">
        <p className="purse"><Coin size={34} /><b>{progress.coins}</b><span>Each new star earns {COINS.star} coins, a daily job {COINS.job}, a promotion {COINS.promotion}, and a build or a passed test {COINS.build}.</span></p>
        <section aria-labelledby="engines">
          <h2 id="engines">Engines</h2>
          <ul className="shop shop-wide">
            {ENGINES.map(e => <li key={e.id} data-on={train.engine === e.id || undefined}><TrainArt train={{ ...train, engine: e.id, cars: 1 }} /><div><h3>{e.name}</h3><p className="quiet">{e.about}</p></div><Action item={e} kind="engine" progress={progress} /></li>)}
          </ul>
        </section>
        <section aria-labelledby="liveries">
          <h2 id="liveries">Liveries</h2>
          <ul className="shop">
            {LIVERIES.map(l => <li key={l.id} data-on={train.livery === l.id || undefined}><TrainArt train={{ ...train, livery: l.id, cars: 0 }} /><h3>{l.name}</h3><Action item={l} kind="livery" progress={progress} /></li>)}
          </ul>
        </section>
        <section aria-labelledby="extras">
          <h2 id="extras">Keep your streak</h2>
          <div className="spare">
            <svg viewBox="0 0 120 64" width="120" aria-hidden="true"><path d="M6 4h108a4 4 0 0 1 4 4v14a10 10 0 0 0 0 20v14a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V42a10 10 0 0 0 0-20V8a4 4 0 0 1 4-4Z" fill="#f5b301" /><path d="M84 10v44" stroke="#10231f" strokeWidth="3" strokeDasharray="4 5" /><path d="M20 22h46M20 33h46M20 44h26" stroke="#10231f" strokeWidth="5" strokeLinecap="round" /></svg>
            <div><h3>{SPARE.name}</h3><p>{SPARE.about} You have {progress.spares} of {SPARE.max}.</p></div>
            {progress.spares >= SPARE.max ? <p className="fitted"><Check size={18} />Fully stocked</p> : <Action item={SPARE} kind="spare" progress={progress} />}
          </div>
        </section>
      </div>
    </div>
  )
}
