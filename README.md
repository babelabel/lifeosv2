# Life OS — PWA

Your personal life-OS app, ready to install on your Pixel as a real home-screen app.

This is a standalone version of the Claude artifact. It uses:
- `localStorage` instead of Claude's artifact storage (your data lives on your device)
- Google Gemini API instead of Anthropic API (free tier covers personal use)
- PWA manifest + service worker (so it installs to your home screen)

---

## Step 1 — Get a free Gemini API key (30 seconds)

1. Go to **https://aistudio.google.com/apikey**
2. Sign in with any Google account
3. Click "Create API key"
4. Copy the key (starts with `AIza...`)

You'll paste it into the app the first time you tap the Aura button. The key stays in your browser's localStorage — it never leaves your device.

The Gemini free tier gives you plenty of requests per day for personal use. If you ever hit the limit, switch to a different model name in `src/App.jsx` (search for `gemini-2.0-flash` — you can swap to `gemini-1.5-flash-8b` for higher free limits).

---

## Step 2 — Deploy it (pick one path)

### Path A — You have a computer (easiest, ~10 min)

Requires Node.js 18+ installed. Get it from nodejs.org if you don't have it.

```bash
# In the project folder:
npm install
npm run dev          # test locally at http://localhost:5173
npm run build        # build for production into ./dist
```

To put it online for free:

1. Create a free account at **vercel.com** (sign in with GitHub)
2. Install the Vercel CLI: `npm i -g vercel`
3. From the project folder, run: `vercel`
4. Answer the prompts (defaults are fine)
5. Vercel gives you a URL like `lifeos-xyz.vercel.app`

That URL is your app. Open it on your Pixel.

### Path B — No computer, deploy from phone (slower but works)

1. Create a free **GitHub** account on github.com
2. Create a new repository called `lifeos`
3. Upload all the files in this folder via the GitHub web UI (the "Add file" → "Upload files" button on the repo page)
4. Go to **vercel.com**, sign in with GitHub
5. Click "Add New" → "Project" → select your `lifeos` repo
6. Click "Deploy"
7. Vercel gives you a URL

### Path C — Test instantly without deploying (StackBlitz)

1. Go to **stackblitz.com**
2. Click "New" → "Vite" → "React"
3. Replace the generated files with the ones from this folder
4. StackBlitz gives you a live preview URL you can open on your phone

---

## Step 3 — Install on your Pixel

1. Open your Vercel URL in **Chrome on the Pixel**
2. Tap the three-dot menu in Chrome
3. Tap **"Install app"** (or "Add to home screen" depending on Chrome version)
4. The Life OS icon appears on your home screen
5. Tap it — opens full-screen like a native app

Your data persists in the app's storage. It works offline for everything except the Aura AI chat (that needs internet to reach Gemini).

---

## Project structure

```
lifeos-pwa/
├── package.json          # dependencies
├── vite.config.js        # PWA config — defines the manifest
├── tailwind.config.js    # Tailwind setup
├── postcss.config.js
├── index.html            # entry point
├── public/
│   └── icon.svg          # app icon
└── src/
    ├── main.jsx          # mounts <App /> into #root
    ├── index.css         # Tailwind directives + base styles
    └── App.jsx           # the entire app — 2300+ lines, one file
```

The whole app is one big `App.jsx`. That's intentional — keeps it editable by AI in one shot. If you want it split into smaller files later, ask me.

---

## Where to edit things

| What you want to change | Where it lives in App.jsx |
|---|---|
| XP rewards per action | `XP_REWARDS` constant near the top |
| Rank tiers and aura thresholds | `RANKS` array |
| Daily quests pool | `ALL_QUESTS` array |
| Workout exercises | `WORKOUT_LIBRARY` |
| Aura agent's behavior / personality | `systemPrompt` inside `AIAgent` |
| Available AI actions | `executeAction` function |
| Theme colors | `themeVars` object |

---

## Troubleshooting

**"Install app" doesn't appear in Chrome menu**
Make sure you're on the deployed URL (https), not localhost. PWAs need HTTPS.

**Aura agent says "API 400" or "API 403"**
Your Gemini key is invalid or expired. Go to Profile → reset all data, or manually clear it from your browser settings, and re-enter a fresh key.

**Aura says "API 429"**
You hit the Gemini free tier rate limit. Wait a few minutes, or swap to `gemini-1.5-flash-8b` in App.jsx for higher limits.

**Data disappeared**
Browser data was cleared. Your localStorage is per-browser-per-domain. Don't use incognito mode for the installed app.

**I broke something**
Send the error back to Claude (whatever model you're chatting with) along with this README — Claude can fix it.
