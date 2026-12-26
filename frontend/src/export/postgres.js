// A Postgres for the learner's own computer. The Node.js and the Postgres projects share it.
export const LOCAL = 'postgres://postgres:postgres@localhost:5432/postgres'
export const COMPOSE = `# A Postgres for your own computer: docker compose up -d
services:
  database:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: postgres
    ports:
      - "127.0.0.1:5432:5432"
    volumes:
      - data:/var/lib/postgresql/data
volumes:
  data:
`
