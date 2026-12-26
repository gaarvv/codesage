// The learner's project: one set of files for each course, which grows with every build.

/** The files a build begins with: what was there before, plus its own new files. */
export function setOut(build, before) {
  const files = { ...before }
  for (const gone of build.drops ?? []) delete files[gone]
  for (const [name, code] of Object.entries(build.adds ?? {})) files[name] ??= code
  return files
}

/**
 * What to open a build with. `practice` means the work isn't saved into the
 * project, because the project belongs to a later build, or to one much earlier.
 */
export function openBuild(build, { files, at }) {
  if (at === build.number) return { files, practice: null }
  if (at > build.number) return { files: setOut(build, build.before), practice: 'later' }
  if (at === build.number - 1) return { files: setOut(build, at ? files : {}), practice: null }
  return { files: setOut(build, build.before), practice: at ? 'gap' : null }
}

/** The answer counts for something, but not for everything. */
export const SHOWN_LIMIT = 60
