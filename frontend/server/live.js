// The API with the real database and Google's real keys, for Vercel.
import { neon } from '@neondatabase/serverless'
import { createRemoteJWKSet } from 'jose'
import { GITHUB_APP, GOOGLE_CLIENT_ID } from '../src/config.js'
import { createApi } from './api.js'
import { createGithub } from './github.js'

let sql
const query = (text, params) => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set. Connect a Neon database to the project.')
  sql ??= neon(process.env.DATABASE_URL)
  return sql.query(text, params)
}

export const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export const api = createApi({ query, keys: googleKeys, clientId: GOOGLE_CLIENT_ID })
export const github = createGithub({ clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET, slug: GITHUB_APP })
