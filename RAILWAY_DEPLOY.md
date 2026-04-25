# Railway Deployment Guide — Concern & Bonus CRM

This is a complete step-by-step guide to deploy this app on Railway with a custom domain.

---

## 0. What you'll deploy

Three services on Railway:
1. **MongoDB** (Railway's MongoDB plugin)
2. **Backend** — FastAPI (Python)
3. **Frontend** — React (built and served as static)

---

## 1. Push to GitHub

```bash
cd /app
git init
git add .
git commit -m "Initial CRM"
git branch -M main
# Create a new repo on github.com, then:
git remote add origin https://github.com/<your-user>/<repo>.git
git push -u origin main
```

---

## 2. Sign up & install Railway

1. Go to **https://railway.app** → Sign in with GitHub.
2. Click **New Project** → **Deploy from GitHub repo** → select your repo.

---

## 3. Add MongoDB

1. In your project, click **+ New** → **Database** → **Add MongoDB**.
2. Once provisioned, click the MongoDB service → **Variables** tab and copy `MONGO_URL` (or `MONGO_PUBLIC_URL`).

---

## 4. Deploy the Backend service

1. Click **+ New** → **GitHub Repo** → select the same repo (Railway will create a second service).
2. Open the new service → **Settings**:
   - **Root Directory**: `backend`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn server:app --host 0.0.0.0 --port $PORT`
3. **Variables** tab — add:
   ```
   MONGO_URL=<paste from MongoDB service>
   DB_NAME=crm_database
   JWT_SECRET=<generate 64 hex chars: `openssl rand -hex 32`>
   ADMIN_USER_ID=admin
   ADMIN_PASSWORD=<your-strong-password>
   ADMIN_NAME=Super Admin
   CORS_ORIGINS=*
   ```
4. **Settings → Networking** → click **Generate Domain**. You'll get something like `https://your-backend-production.up.railway.app`. Copy it.
5. Wait for the deploy to complete. Visit `<backend-url>/api/` — you should see `{"ok": true, "service": "Concern & Bonus CRM"}`.

---

## 5. Deploy the Frontend service

1. Click **+ New** → **GitHub Repo** → same repo (third service).
2. Open the new service → **Settings**:
   - **Root Directory**: `frontend`
   - **Build Command**: `yarn install && yarn build`
   - **Start Command**: `npx serve -s build -l $PORT`
3. **Variables** tab:
   ```
   REACT_APP_BACKEND_URL=<paste backend Railway URL from step 4.4>
   ```
4. **Settings → Networking** → click **Generate Domain**.
5. Wait for the build to complete. Visit the frontend URL — log in with `admin` / your admin password.

> ⚠️ If `npx serve` fails, change the **Start Command** to:
> `yarn global add serve && serve -s build -l $PORT`

---

## 6. Tighten CORS (recommended)

Go back to the **backend** service variables and replace:
```
CORS_ORIGINS=https://<your-frontend>.up.railway.app
```
Then redeploy.

---

## 7. Custom Domain

1. Buy a domain (Namecheap, GoDaddy, Porkbun, etc.).
2. In Railway → **frontend service** → **Settings → Networking → + Custom Domain**.
3. Enter your domain (e.g., `crm.yourdomain.com`). Railway will show a CNAME target.
4. In your domain registrar's DNS panel, add:
   ```
   Type: CNAME
   Name: crm  (or @ for root — use ALIAS/ANAME if registrar supports it)
   Value: <railway provided value>
   ```
5. Wait 1-30 minutes for DNS to propagate. Railway issues SSL automatically.
6. Optionally, point a separate subdomain (e.g., `api.yourdomain.com`) to the **backend** service, then update `REACT_APP_BACKEND_URL` to that subdomain and redeploy the frontend.

---

## 8. Verify production

- Visit `https://crm.yourdomain.com` — login screen loads.
- Login with admin → create a team → create a staff → log out → login as staff → verify team-scoped access.
- Add a concern → status flow works → check Notifications.
- Try Export → CSV / Excel downloads.

---

## Common Issues

| Symptom | Fix |
|---|---|
| Login fails: "Invalid userId or password" | Ensure `ADMIN_PASSWORD` env var matches. Backend re-hashes on startup if changed. |
| Frontend shows "Network Error" | `REACT_APP_BACKEND_URL` is wrong, or CORS blocks. Check backend `/api/` is reachable. |
| "No teams assigned" on staff login | Admin must assign at least one team in Settings → Staff. |
| Bonus duplicate error | Same userId already has a bonus today. Use a different userId or wait until tomorrow. |
| MongoDB connection error | Ensure `MONGO_URL` from Railway MongoDB plugin is pasted correctly. |

---

## Local Development

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn server:app --reload --port 8001

# Frontend
cd frontend
yarn install
yarn start
```

Set `.env` for both as documented above.

---

## Maintenance

- **Backups**: Railway MongoDB has auto backups on Pro plan; otherwise use `mongodump` periodically.
- **Update password**: change `ADMIN_PASSWORD` env var → redeploy backend → it auto-rotates the hash.
- **Add more admins**: currently only one super_admin is seeded. Create staff with all permissions for additional power users, or insert via Mongo shell.
