# Google sign-in: design

**Why.** Progress lived in one browser, so a new phone or a cleared browser meant starting again.

**Goal.** A learner can sign in with Google and find the same stars, coins, streak, train and saved code on any device.

**Not goals.** Passwords or other sign-in providers, public leaderboards, payments.

**Must never happen.** Someone loses a finished level by signing in, or the next person on a shared computer gets the last person's progress.

## Approaches

| Option | For | Against |
|---|---|---|
| **API routes on Vercel with Neon Postgres (chosen)** | Same address as the site, so a plain cookie works. Wakes fast. It's the stack the lessons teach | A small server to look after |
| The Render service with a Render database | Already exists | Free databases are deleted after 30 days, and the server sleeps |
| Firebase | Least server code | One more service, a large script, and the backend is hidden |

## How it works

1. Google's button gives the browser a signed token. `POST /api/session` checks its signature, issuer and audience, finds or creates the learner, and sets a session cookie.
2. The session is a random value in an `HttpOnly` cookie. Only its hash is stored, so a leaked database can't be used to sign in.
3. The game still writes to `localStorage` first, so it stays instant and works offline. `src/game/account.js` sends changes a few seconds later.
4. Every save has its own ID and names the version it was based on. If another device saved in between, the server answers 409 with its copy, and the browser joins the two and tries again. If the answer to a save is lost, the ID shows later that it did arrive, so it isn't counted twice.
5. One tab saves at a time. A closing page sends what it has straight away.

**Joining two copies.** Best stars per level, best game scores, and every day, stamp and purchase from both. XP and coins are worked out again from the levels, then each side's extras (games, jobs, spending) are added, so no stop is paid twice and spent coins stay spent.

**Signing out** saves first, then clears the browser's copy. If the save fails, it says so and stays signed in. If a session ends by itself, progress stays in the browser and joins the account at the next sign-in, but only if it's the same person.

**Data kept:** Google's ID for the person, first name, progress, and when each was created. Not the email address. Deleting the account removes all of it.

**Limits.** Progress is worked out in the browser, so it can be faked. Fine for one's own progress, not for a leaderboard.

## Order of work

1. `server/`: tables, token check, session, progress, delete. Tests on a real Postgres (PGlite).
2. `src/game/merge.js` and `account.js`: joining and syncing. Tests with two simulated browsers against the real API code.
3. Screens: header button, first-level prompt, account section in the logbook, privacy page.
4. Deployment: tables are created during the build; sign-in stays hidden until `GOOGLE_CLIENT_ID` is set.
