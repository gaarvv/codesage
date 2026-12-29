// Marks an interview. The code is one letter for each moment, 'a' for the first reply, and a
// '-' where nothing was said yet. A reply with a `why` could be better, and that says why.
export const warm = async () => true

export const lettersOf = (code, moments) => moments.map((_, i) => { const at = 'abc'.indexOf(code?.[i]); return at < 0 ? null : at })
export const codeOf = picks => picks.map(at => (at === null ? '-' : 'abc'[at])).join('')

export async function grade({ level: { moments }, code }) {
  const tests = lettersOf(code, moments).map((at, i) => {
    const { name, replies } = moments[i]
    const { why } = replies[at] ?? { why: 'You haven’t said anything here yet.' }
    return why ? { name, ok: false, message: why } : { name, ok: true }
  })
  const weak = tests.filter(t => !t.ok).length
  return { ok: !weak, message: weak ? `${weak} of your ${tests.length} answers could be better. Below, you see why.` : null, tests, logs: [] }
}

/** What was said, as text: for Sage, and for the answer. */
export const wordsOf = ({ moments }, code) => lettersOf(code, moments).map((at, i) => `Interviewer: ${moments[i].asks}\nMe: ${at === null ? '…' : moments[i].replies[at].say}`).join('\n\n')
