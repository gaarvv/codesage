// Creates the tables. Runs before each build on Vercel.
import { neon } from '@neondatabase/serverless'
import { SCHEMA } from './schema.js'

if (process.env.DATABASE_URL) {
  const sql = neon(process.env.DATABASE_URL)
  for (const statement of SCHEMA) await sql.query(statement)
  console.log('The database tables are ready.')
} else {
  console.log('DATABASE_URL is not set, so there are no tables to create. Sign-in needs a database.')
}
