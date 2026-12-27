// The parts of a README that every kind of project shares.
export const code = (text, language = 'bash') => `\`\`\`${language}\n${text}\n\`\`\``
export const address = (verb, path) => ({ verb, path: `/${path}`.replace(/\/+/g, '/').replace(/(?<=.)\/$/, '') })

/** @param first what comes before everything about running it. */
export function readme({ project, stage, site, first = [], run, settings = [], test, api = [], more = [] }) {
  return `${[
    `# ${project.name}`,
    project.about,
    ...first,
    '## Run it', ...run,
    ...(settings.length ? ['These settings come from environment variables:', `| Name | If it isn’t set |\n| --- | --- |\n${settings.map(([name, otherwise]) => `| \`${name}\` | ${otherwise?.text ?? (otherwise ? `\`${otherwise}\`` : 'the app doesn’t start')} |`).join('\n')}`] : []),
    '## Test it', code(test),
    ...(api.length ? ['## What it answers', `| Method | Address |\n| --- | --- |\n${api.map(r => `| ${r.verb} | \`${r.path}\` |`).join('\n')}`] : []),
    ...more,
    '## About', `I built this step by step while learning on [CodeSage](${site}). ${stage}`,
  ].join('\n\n')}\n`
}
