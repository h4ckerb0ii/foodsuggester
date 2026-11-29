# FoodMap — Cloudflare Deployment Guide

## Prerequisites

- A free [Cloudflare account](https://dash.cloudflare.com/sign-up)
- A free [GitHub account](https://github.com/signup)
- [Node.js](https://nodejs.org) installed (for Wrangler CLI)

---

## Step 1 — Install Wrangler CLI

Open a terminal and run:

```bash
npm install -g wrangler
```

Then log in to your Cloudflare account:

```bash
wrangler login
```

A browser window will open — approve the login.

---

## Step 2 — Push your code to GitHub

In the root project folder (`C:\Users\DTPT\Desktop\Claude`), run:

```bash
git init
git add .
git commit -m "initial commit"
```

Go to [github.com/new](https://github.com/new) and create a new **empty** repository (no README, no .gitignore).

Then push your code:

```bash
git remote add origin https://github.com/YOUR_USERNAME/foodmap.git
git branch -M main
git push -u origin main
```

> Replace `YOUR_USERNAME` with your GitHub username.

---

## Step 3 — Create the D1 Database

Run this command to create a Cloudflare D1 (SQLite) database:

```bash
wrangler d1 create foodmap
```

You will see output like this:

```
✅ Successfully created DB 'foodmap'

[[d1_databases]]
binding = "DB"
database_name = "foodmap"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Copy the `database_id` value. Open `wrangler.toml` and replace `REPLACE_WITH_YOUR_DATABASE_ID` with it:

```toml
[[d1_databases]]
binding = "DB"
database_name = "foodmap"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"   ← paste here
```

---

## Step 4 — Apply the Database Schema

Run the schema file against your remote D1 database:

```bash
wrangler d1 execute foodmap --remote --file=schema.sql
```

You should see:

```
✅ Successfully executed SQL
```

---

## Step 5 — Deploy on Cloudflare Pages

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com)
2. In the left sidebar click **Workers & Pages**
3. Click **Create** → select the **Pages** tab → click **Connect to Git**
4. Authorise Cloudflare to access your GitHub and select your `foodmap` repository
5. Configure the build settings:

   | Setting | Value |
   |---|---|
   | Production branch | `main` |
   | Build command | *(leave blank)* |
   | Build output directory | `food-places-sorter` |

6. Click **Save and Deploy**

Cloudflare will deploy your site. After it finishes you will get a URL like `https://foodmap.pages.dev`.

---

## Step 6 — Bind D1 to your Pages Project

The Pages Functions need permission to access the database.

1. In your Pages project go to **Settings → Functions**
2. Scroll down to **D1 database bindings**
3. Click **Add binding** and fill in:

   | Variable name | D1 database |
   |---|---|
   | `DB` | `foodmap` |

4. Click **Save**
5. Go to **Deployments** → find the latest deployment → click the **three-dot menu** → **Retry deployment**

The retry is required so the Functions pick up the new binding.

---

## Step 7 — Verify the API is working

Open your browser and go to:

```
https://foodmap.pages.dev/api/ping
```

You should see:

```json
{ "ok": true, "service": "FoodMap Sync", "version": 1 }
```

If you see this, the backend is live and connected to the database.

---

## Step 8 — Enable Cloud Sync in the App

1. Open your app at `https://foodmap.pages.dev`
2. Click the **⚙️ gear icon** in the top-right corner
3. Scroll to the **Cloud Sync** section
4. Enter a passphrase (at least 6 characters, e.g. `my-foodmap-2024`)
5. Click **Test** to confirm the connection works
6. Click **Save** — the app will sync immediately

### Syncing on another device

1. Open `https://foodmap.pages.dev` on the other device
2. Click **⚙️ Settings → Cloud Sync**
3. Enter the **exact same passphrase**
4. Click **Save** — all your places will appear

---

## Updating the App

Whenever you make changes to the code, push to GitHub and Cloudflare redeploys automatically:

```bash
git add .
git commit -m "describe what changed"
git push
```

Cloudflare detects the push and redeploys within ~30 seconds. Watch it live in the **Deployments** tab.

---

## Rolling Back

If something breaks after an update:

1. Go to your Pages project → **Deployments** tab
2. Find any older deployment
3. Click the **three-dot menu** → **Rollback to this deployment**

The rollback is instant. Your D1 data is unaffected.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `/api/ping` returns 500 | D1 binding not set — redo Step 6 |
| Sync says "Could not connect" | Check the binding name is exactly `DB` (uppercase) |
| Places don't appear after sync | Make sure you're using the same passphrase on both devices |
| Build fails on Cloudflare | Ensure build command is blank and output directory is `food-places-sorter` |
| `wrangler login` doesn't open browser | Run `wrangler login --no-browser` and follow the printed URL |

---

## Free Tier Limits

| Resource | Cloudflare Free Limit |
|---|---|
| Pages requests | Unlimited |
| Pages bandwidth | Unlimited |
| D1 reads | 5 million / day |
| D1 writes | 100,000 / day |
| D1 storage | 5 GB |
| Workers (Functions) invocations | 100,000 / day |

For a personal food tracker these limits are effectively unlimited.
