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
