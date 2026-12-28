# Deployment Guide — PaperMind & CodeSage

Both projects follow the same pattern:
- **Backend** → Render.com (free tier)
- **Frontend** → Vercel (free tier)

---

## Step 0 — Get your free Groq API key

1. Go to https://console.groq.com
2. Sign up (free, no credit card)
3. Click **API Keys → Create API Key**
4. Copy the key — you'll need it for both backends

---

## PAPERMIND

### Backend (Render)

1. Push `papermind/backend/` to a new GitHub repo named `papermind-backend`
2. Go to https://render.com → **New → Web Service**
3. Connect your GitHub repo
4. Fill in:
   - **Name:** `papermind-backend`
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Click **Environment → Add Environment Variable**:
   - Key: `GROQ_API_KEY`
   - Value: (your key from Step 0)
6. Click **Deploy**
7. Wait ~3 minutes. Copy your URL: `https://papermind-backend-xxxx.onrender.com`

> ⚠️ First request after cold start takes ~60 seconds (model download). Normal after that.

### Frontend (Vercel)

1. Push `papermind/frontend/` to a new GitHub repo named `papermind-frontend`
2. Go to https://vercel.com → **Add New Project**
3. Import your `papermind-frontend` repo
4. In **Environment Variables**, add:
   - Key: `VITE_API_URL`
   - Value: `https://papermind-backend-xxxx.onrender.com` (your Render URL)
5. Click **Deploy**
6. Your live URL: `https://papermind-frontend.vercel.app` (or custom name)

---

## CODESAGE

### Backend (Render)

1. Push `codesage/backend/` to a new GitHub repo named `codesage-backend`
2. Go to https://render.com → **New → Web Service**
3. Connect your GitHub repo
4. Fill in:
   - **Name:** `codesage-backend`
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Environment Variables:
   - Key: `GROQ_API_KEY`
   - Value: (your key from Step 0)
6. Deploy. Copy URL: `https://codesage-backend-r2fj.onrender.com`

> CodeSage backend is lightweight — no model download, starts fast.

### Frontend (Vercel)

1. Vercel → **Add New Project** → import the `codesage` repo
2. Set **Root Directory** to `frontend`. Vercel detects Vite and needs no other settings
3. Deploy

The backend's address is in `frontend/.env.production`. Change it there if you host your own.

### Sign in with Google

Without these steps the game works, but the sign-in button stays hidden.

1. **Database.** In the Vercel project, open **Storage → Create Database → Neon**. Pick the free plan and the region **Washington, D.C. (iad1)**, which is where the API runs. Turn **Managed Better Auth** off, as CodeSage has its own sign-in. Then connect it to the project. This adds `DATABASE_URL`. The build creates the tables
2. **Google.** In [Google Cloud Console](https://console.cloud.google.com/auth/clients), create a project and set the audience to **External**. Don't upload a logo, or Google wants to verify the app first. Create a client of type **Web application** with your site's address and `http://localhost`, `http://localhost:5173` as **Authorized JavaScript origins**. Leave the redirect URIs empty
3. On the **Audience** page, press **Publish app**, so anyone can sign in
4. Put the client ID in `frontend/src/config.js` and deploy. It isn't a secret. The client *secret* isn't used, so don't copy it anywhere

### Upload to GitHub

Without these steps learners can download their project as a ZIP, but the upload button stays hidden.

1. Open [Register new GitHub App](https://github.com/settings/apps/new). Give it a name and your site's address as **Homepage URL**
2. **Callback URL:** `https://your-site/api/github`. Leave **Expire user authorization tokens** on, and turn on **Request user authorization (OAuth) during installation**
3. Under **Webhook**, turn off **Active**
4. **Repository permissions:** set **Administration** and **Contents** to **Read and write**. Administration is what lets it create a repository. Nothing else is needed
5. **Where can this GitHub App be installed?** Choose **Any account**, then create it
6. On the app's page, copy the **Client ID**, and press **Generate a new client secret**
7. In Vercel, open **Settings → Environment Variables** and add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. The secret belongs only there, never in the code
8. Put the app's name, as in `github.com/apps/NAME`, in `GITHUB_APP` in `frontend/src/config.js`, and deploy

Changing the secret later disconnects everyone. They only have to connect again.

### Protect the AI tutor

Each visitor can ask Sage 5 questions a minute and 50 a day. That works by itself. To change the numbers, edit `LIMITS` in `backend/services/guard.py`. They're counted in the server's memory, so they start again when it restarts, and everyone behind one address, such as a school, shares them.

A bot check on top of that keeps programs out. It's Cloudflare Turnstile, which is free and doesn't need a domain at Cloudflare:

1. Make a [Cloudflare account](https://dash.cloudflare.com/sign-up), open **Turnstile** and press **Add widget**
2. **Hostnames:** your site's address without `https://`, such as `codesage-gaarvv.vercel.app`. **Widget mode:** **Managed**
3. Put the **site key** in `TURNSTILE_SITE_KEY` in `frontend/src/config.js`, and deploy the site. It isn't a secret
4. When the site is live, open the backend on Render, go to **Environment** and add the **secret key** as `TURNSTILE_SECRET_KEY`. Render restarts the backend by itself

Keep to that order. With the secret in place first, the live site can't ask Sage anything. To turn the check off again, remove `TURNSTILE_SECRET_KEY`.

### What accounts cost

Neon's free plan gives 100 compute-hours a month. The database sleeps after five quiet minutes and uses the least when awake, which comes to about 400 hours of someone playing while signed in. After that it stops until the next month. The game carries on in the browser and saves when the database is back.

---

## After deploying both

1. Test PaperMind: upload a PDF → ask a question
2. Test CodeSage: solve the first stop, then press "Ask Sage" on any level
3. Add live URLs to your resume
4. Add live URLs and screenshots to GitHub READMEs
5. Start applying!

---

## Running locally (for development)

### Backend
```bash
cd papermind/backend          # or codesage/backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env and add your GROQ_API_KEY
uvicorn main:app --reload     # CodeSage: add --port 8001
```
Backend runs at http://localhost:8000 (PaperMind) or :8001 (CodeSage)

### Frontend
```bash
cd papermind/frontend         # or codesage/frontend
npm install
cp .env.example .env.local
# Edit .env.local: VITE_API_URL=http://localhost:8000   (CodeSage: 8001)
npm run dev
```
Frontend runs at http://localhost:5173

---

## Common issues

| Problem | Fix |
|---------|-----|
| "GROQ_API_KEY not found" | Add env variable in Render dashboard |
| "model ... does not exist" / "decommissioned" (CodeSage) | Groq retired the model — set `GROQ_MODEL` in the Render dashboard to a current one |
| CORS error in browser | Backend is not running — check Render logs |
| First PaperMind request times out | Wait 90 seconds, try again (model loading) |
| No visits in Vercel's **Analytics** tab | Switch on Web Analytics there, then deploy again. The counter is only built in on Vercel, skips automated browsers, and ad blockers may stop it |
| Vercel shows blank page | Check VITE_API_URL is set correctly in Vercel env |
| "No text found" on PDF | PDF is image-based (scanned). Use a text-based PDF |
| Google says "origin isn't allowed" | Add the exact address, with `https://` and no slash at the end, to the client's JavaScript origins. It can take a few minutes |
| Signing in fails with "on our side" | Check that `DATABASE_URL` is set in Vercel, then deploy again so the tables are created |
| GitHub answers "redirect_uri is not associated" | The app's callback URL must be your site's address followed by `/api/github` |
| Sage says it couldn't check that you're a person | The site's address must be in the widget's hostnames, and both keys must be from the same widget. The backend's log says if Cloudflare refuses the secret |
| Render service sleeping | Free tier sleeps after 15 min — first request is slow |
