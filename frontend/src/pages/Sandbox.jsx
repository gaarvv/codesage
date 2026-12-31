import { useState } from 'react'
import { Editor } from '../components/Code.jsx'
import { Spots, withFault } from '../components/fault.js'
import DataPeek from '../components/DataPeek.jsx'
import Grip, { Divider } from '../components/Grip.jsx'
import { Go } from '../components/Icons.jsx'
import Reset from '../components/Reset.jsx'
import { DataTable, Docs, Logs, Problem, Trace } from '../components/Output.jsx'
import { SageReview } from '../components/Sage.jsx'
import { reindent } from '../content/indent.js'
import { TABLES } from '../content/railway.js'
import { run } from '../engine/client.js'
import { countSandbox, useStep } from '../game/store.js'

const MODES = {
  sql: { name: 'Postgres', line: 'postgres', start: "-- The whole railway is here. Break anything you like: it resets on every run.\nSELECT s.city, COUNT(*) AS arrivals\nFROM trips t\nJOIN stations s ON s.id = t.destination_id\nGROUP BY s.city\nORDER BY arrivals DESC;\n" },
  mongo: { name: 'MongoDB', line: 'mongo', start: "// The last line is what gets printed.\ndb.passengers\n  .find({ points: { $gt: 500 } }, { name: 1, points: 1, _id: 0 })\n  .sort({ points: -1 })\n" },
  node: { name: 'Node.js', line: 'node', start: "// You can require 'express' and 'events' here.\nconst wait = ms => new Promise(r => setTimeout(r, ms))\n\nasync function main() {\n  console.log('Boarding')\n  await wait(200)\n  console.log('Departed')\n}\n\nmain()\n" },
  spring: { name: 'Spring Boot', line: 'spring', start: `// Lines like these two are sent to your app as requests.
// GET /trains/2
// POST /trains {"name":"Linnet"}

record Train(int id, String name) {}
record NewTrain(String name) {}

@RestController
@RequestMapping("/trains")
class TrainController {
  private final List<Train> trains = new ArrayList<>(List.of(new Train(1, "Kestrel"), new Train(2, "Wren")));

  @GetMapping("/{id}")
  ResponseEntity<Train> one(@PathVariable int id) {
    return ResponseEntity.of(trains.stream().filter(t -> t.id() == id).findFirst());
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  Train add(@RequestBody NewTrain train) {
    Train saved = new Train(trains.size() + 1, train.name());
    trains.add(saved);
    return saved;
  }
}
` },
}
const EVERY_TABLE = { tables: Object.keys(TABLES) }
const EVERY_COLLECTION = { collections: ['trains', 'trips', 'passengers'] }
const SCHEMA = Object.fromEntries(Object.entries(TABLES).map(([n, t]) => [n, t.columns.map(c => c[0])]))

export default function Sandbox() {
  const step = useStep()
  const [mode, setMode] = useState('sql')
  const [drafts, setDrafts] = useState(() => Object.fromEntries(Object.entries(MODES).map(([k, m]) => [k, reindent(m.start, step, k)])))
  const [results, setResults] = useState({})
  const [busy, setBusy] = useState(false)
  const [round, setRound] = useState(0) // Goes up with every reset, so the editor opens anew.
  const result = results[mode]
  const light = result?.fault
  const show = at => setResults(r => ({ ...r, [mode]: { ...r[mode], fault: { ...at, asked: true } } }))
  const first = reindent(MODES[mode].start, step, mode)
  const write = code => setDrafts(d => ({ ...d, [mode]: code }))
  const swap = code => { write(code); setRound(n => n + 1) }

  const go = async () => {
    if (busy) return
    setBusy(true)
    const outcome = await run(mode, drafts[mode]).catch(e => ({ failure: e.message }))
    setResults(r => ({ ...r, [mode]: withFault(outcome, drafts[mode]) }))
    setBusy(false)
    countSandbox()
  }

  return (
    <div className="play sandbox" data-line={MODES[mode].line}>
      <article className="brief">
        <h1>Sandbox</h1>
        <p className="story">No task and no score. Try things out on the railway’s data.</p>
        <div className="tabs tabs-big" role="group" aria-label="Engine">
          {Object.entries(MODES).map(([k, m]) => <button key={k} aria-pressed={k === mode} onClick={() => setMode(k)} disabled={busy}>{m.name}</button>)}
        </div>
        {mode === 'sql' && <DataPeek key="sql" level={EVERY_TABLE} />}
        {mode === 'mongo' && <DataPeek key="mongo" level={EVERY_COLLECTION} />}
        {mode === 'mongo' && <p className="quiet">This is a small MongoDB in your browser. It knows queries, pipelines, rules and indexes, but it has no transactions, users or copies on other servers.</p>}
        {mode === 'node' && <p className="quiet">This is Node-style JavaScript in your browser. <code>express</code> and <code>events</code> are small versions of the real ones, and there are no files or network ports.</p>}
        {mode === 'spring' && <p className="quiet">This is a small version of Java and Spring Boot, written for these lessons. It knows the parts taught here. Imports are added for you.</p>}
        <SageReview key={`sage-${mode}`} language={mode} code={drafts[mode]} disabled={!drafts[mode].trim()} />
      </article>
      <Divider name="sandbox" left="Data" right="Code" />
      <div className="bench">
        <section className="bench-code" aria-label="Your code">
          <div className="bench-bar">
            <button className="btn btn-main" onClick={go} disabled={busy || !drafts[mode].trim()}><Go size={17} />{busy ? 'Running…' : 'Run'}</button>
            <span className="quiet wide-only">Ctrl or ⌘ + Enter runs your code</span>
            <Reset key={mode} value={drafts[mode]} fresh={drafts[mode] === first} onReset={() => swap(first)} onBack={swap} />
          </div>
          <Editor key={`${mode} ${round}`} kind={mode} schema={SCHEMA} value={drafts[mode]} onChange={write} onRun={go} fault={light} label="Code editor. Press Escape then Tab to leave." />
        </section>
        <Grip name="sandbox" label="the output" />
        <Spots value={{ show }}><section className="bench-out" aria-label="Output" aria-live="polite">
          {!result && <p className="quiet">{busy ? 'Starting the engine. Postgres downloads about 5 MB the first time.' : 'Run your code to see the result here.'}</p>}
          {result?.failure && <div className="problem"><b>{result.failure}</b></div>}
          {result?.error && <Problem error={result.error} />}
          {result && !result.error && !result.failure && (
            <>
              {mode === 'sql' && (result.table ? <DataTable table={result.table} caption="Result" /> : <p className="quiet">Done. {result.affected} {result.affected === 1 ? 'row' : 'rows'} changed.</p>)}
              {mode === 'mongo' && <Docs docs={result.docs} />}
              {mode === 'node' && (result.logs.length ? <Logs logs={result.logs} /> : <p className="quiet">Finished without printing anything. Use console.log() to see a value.</p>)}
              {mode === 'spring' && <>{result.trace.length ? <Trace trace={result.trace} /> : <p className="quiet">The app started. To send it a request, add a comment such as <code>// GET /trains/1</code>. <code>// WAIT 3s</code> lets time go by.</p>}<Logs logs={result.logs} /></>}
            </>
          )}
        </section></Spots>
      </div>
    </div>
  )
}
