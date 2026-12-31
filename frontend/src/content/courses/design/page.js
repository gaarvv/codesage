// The web pages that come with the builds. Each is one file, and works in the window
// beside the editor as well as from the real server that a learner takes home.
const BASE = String.raw`* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.5 system-ui, sans-serif; color: #1d2430; background: var(--ground); }
main { max-width: 48rem; margin: 0 auto; padding: 1.25rem; }
h1 { margin: 0; font-size: 1.6rem; line-height: 1.2; }
button, input, select { font: inherit; }
button { padding: .55rem 1rem; border: 0; border-radius: .5rem; background: var(--main); color: #fff; font-weight: 600; cursor: pointer; }
button.quiet { background: transparent; color: var(--main); box-shadow: inset 0 0 0 2px var(--main); }
input, select { padding: .5rem .7rem; border: 1px solid #6f7a88; border-radius: .5rem; background: #fff; color: inherit; }
:focus-visible { outline: 3px solid var(--main); outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }`

const CALL = String.raw`const $ = id => document.getElementById(id)

/** Sends one request, and gives back the answer. A refusal becomes an error with its message. */
async function call(method, url, body) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const answer = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(answer.error || answer.detail || 'The server answered ' + response.status)
  return answer
}`

/** One page. None of the four may contain a backtick, as they’re also shown to learners as they are. */
export const page = ({ title, style, body, script }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
${BASE}

${style.trim()}
</style>
</head>
<body>
${body.trim()}
<script>
${CALL}

${script.trim()}
</script>
</body>
</html>
`
