// DREAMRITE settings. Fill these in to turn features on.
window.DREAMRITE_CONFIG = {
  // Google sign-in: create an OAuth "Web application" client in Google Cloud
  // (APIs & Services → Credentials) and paste its Client ID here.
  // Add your site's address (and http://localhost:8080 for testing) to
  // "Authorized JavaScript origins".
  GOOGLE_CLIENT_ID: "",

  // Google accounts (emails) that can open the admin panel.
  // Note: without a server this only hides the panel; it is not a lock.
  ADMIN_EMAILS: [],

  // Let people try the app without signing in (saved on their device only).
  ALLOW_GUEST: true,

  // Address of your DREAMRITE AI server (the Cloudflare Worker in /server),
  // e.g. "https://dreamrite-ai.yourname.workers.dev". Empty = AI buttons hidden.
  AI_SERVER: ""
};
