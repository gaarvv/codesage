// The two tables behind sign-in. Safe to run again and again.
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS learners (
     id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     google_id   text NOT NULL UNIQUE,
     name        text NOT NULL,
     progress    jsonb NOT NULL DEFAULT '{}',
     version     integer NOT NULL DEFAULT 0,
     save_id     text,
     created_at  timestamptz NOT NULL DEFAULT now(),
     updated_at  timestamptz NOT NULL DEFAULT now()
   )`,
  // Deleting a learner deletes their sessions too.
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash  text PRIMARY KEY,
     learner_id  bigint NOT NULL REFERENCES learners ON DELETE CASCADE,
     expires_at  timestamptz NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS sessions_learner ON sessions (learner_id)',
  'CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at)',
]
