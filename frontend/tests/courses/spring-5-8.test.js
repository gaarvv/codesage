import { checkCourse } from './check.js'

await checkCourse('spring', n => n >= 5 && n <= 10)
