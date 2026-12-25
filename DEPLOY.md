# Deploy Resilient 24/7 (Works Without Your PC On)

To keep **Resilient** running permanently across all phones and networks without your PC turned on, deploy the project to any Node 22 / Docker cloud host.

## Option 1: Render (Fastest Web UI — No CLI Needed)
1. Push `rural-edelivery-web` to a GitHub repository (private or public).
2. Sign in at https://dashboard.render.com and click **New → Blueprint** (or **New → Web Service**).
3. Select your GitHub repository — Render reads `render.yaml` / `Dockerfile` automatically.
   - Or if using Native Node runtime instead of Docker:
     - **Build Command:** `npm run build`
     - **Start Command:** `npm start`
     - **Environment Variables:** `JWT_SECRET=<any-long-secret>`, `DATA_DIR=./backend/data`
4. Click **Deploy**. You will get a permanent URL such as `https://resilient-rural-edelivery.onrender.com`.

> **Tip:** To preserve SQLite data across redeploys on Render, attach a Persistent Disk mounted at `/data` (or swap `db.js` to a hosted database like Turso/PostgreSQL).

## Option 2: Railway
1. Push this folder to GitHub, open https://railway.app → **New Project → Deploy from GitHub Repo**.
2. Railway detects `Dockerfile` automatically. Add a Volume mounted at `/data` and generate a public domain under **Settings → Networking**.

## Connect `Resilient.apk` to Your Permanent Cloud URL
1. Open `Resilient.apk` on any Android phone.
2. Tap **Synced / Offline Mode** in the top-right corner.
3. Enter your permanent `https://...` URL and tap **Test & Connect Server**.
   *(Or share your permanent URL with me and I can bake it directly into `Resilient.apk` so every new install connects automatically.)*
