# DREAMRITE

A private, voice-first dream journal.

## What's here

| File | What it does |
|---|---|
| `index.html` | The app: record by voice or typing, archive, calendar, patterns, visions gallery |
| `auth.js` | Sign-in screen (Google, or try without an account) |
| `voice.js` | Voice input using the browser's speech recognition (Chrome, Edge, Safari) |
| `standalone.js` | Account card and sign-out on the Profile page |
| `admin.html` | Admin panel: usage stats, counts only, never dream text |
| `config.js` | Settings: Google Client ID, admin emails, guest mode |

## How it works today

- Every account starts with an empty journal.
- No database yet: each journal is saved in the browser where it was written.
- Features that need a server stay hidden until one is added: Proofread, Enhance, Interpret, Extract, Visualize.

## Try it on your computer

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080

## Turn on Google sign-in

1. Go to Google Cloud Console → APIs & Services → Credentials.
2. Create an OAuth client ID of type "Web application".
3. Under "Authorized JavaScript origins", add `http://localhost:8080` and your site's address.
4. Paste the Client ID into `config.js` as `GOOGLE_CLIENT_ID`.
5. Add your email to `ADMIN_EMAILS` to see the admin panel.

## Next steps

- Database, so journals sync across devices and the admin panel covers everyone.
- A small server that holds the Anthropic and image keys for Proofread, Enhance, Interpret and Visualize.
- Feedback button, image credit limits per account, opt-in dream sharing.

## AI server (`server/`)

A small Cloudflare Worker that runs the AI features for friends, paid with one
fal.ai key that never appears in the website.

- **Text** (Proofread, Enhance, Interpret, Extract): DeepSeek V4.1 Flash through
  fal's OpenRouter endpoint (~$0.0005 a tap). Change `TEXT_MODEL` in
  `server/wrangler.toml` to swap models (e.g. `qwen/qwen3.7-flash`).
- **Voice**: once `AI_SERVER` is set, the mic records in 25-second pieces and the
  server transcribes them. With a `DEEPSEEK_KEY` secret it uses DeepSeek's
  speech-to-text; without one it uses Cloudflare's Whisper (no extra account).
  Audio is never stored. Daily limit: `VOICE_PER_DAY` pieces.
- **Images** (Visualize): Z-Image Turbo (~$0.005) or FLUX Schnell (~$0.003).
- Friends enter an **invite code** once. Each code gets a daily limit
  (`TEXT_PER_DAY`, `IMAGES_PER_DAY`). Only daily counters are stored, never dreams.
- Only the site addresses in `ALLOWED_ORIGINS` can call it.

Set up (once):

```bash
cd server
npx wrangler login
npx wrangler kv namespace create LIMITS   # paste the id into wrangler.toml
npx wrangler secret put FAL_KEY           # paste your fal key when asked
npx wrangler secret put INVITE_CODES      # e.g. luna-7k2,orbit-91x
npx wrangler secret put DEEPSEEK_KEY      # optional, for DeepSeek voice
npx wrangler deploy
```

Then put the address it prints into `AI_SERVER` in `config.js`.

Note: images are shown from fal's file links, which may expire after some time.
