export const folderOf = file => file.split('/')[0]
/** The folders of a project with several services, in their order. One that runs several times, under other names, comes after the others. */
export const foldersOf = (services, files) => {
  const there = [...new Set(files.map(folderOf))]
  return [...services.filter(s => there.includes(s)), ...there.filter(f => !services.includes(f))]
}
