// DREAMRITE AI server — a Cloudflare Worker.
// Holds the fal key so the public website never sees it.
// Friends need an invite code; each code has a daily limit.
//
// Secrets (set with `npx wrangler secret put NAME`):
//   FAL_KEY       your fal.ai API key
//   INVITE_CODES  comma-separated codes, e.g. "luna-7k2,orbit-91x"
//   DEEPSEEK_KEY  optional: DeepSeek API key for voice transcription.
//                 Without it, voice uses Cloudflare's Whisper (the AI binding).
// Settings (in wrangler.toml [vars]): ALLOWED_ORIGINS, TEXT_MODEL,
//   TEXT_PER_DAY, IMAGES_PER_DAY.
// Storage: KV namespace bound as LIMITS (daily counters only — no dream text).

const IMAGE_MODELS = {
  'z-image-turbo': 'fal-ai/z-image/turbo',
  'flux-schnell': 'fal-ai/flux/schnell',
};
const SIZES = { '16:9': 'landscape_16_9', '1:1': 'square_hd', '9:16': 'portrait_16_9', '4:3': 'landscape_4_3' };
const MAX_PROMPT = 12000;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : (allowed[0] || ''),
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Invite',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && !allowed.includes(origin)) return json({ error: 'origin_not_allowed' }, 403);

    const url = new URL(req.url);
    const codes = (env.INVITE_CODES || '').split(',').map(s => s.trim()).filter(Boolean);
    const code = (req.headers.get('X-Invite') || '').trim();
    if (!code || !codes.includes(code)) return json({ error: 'bad_invite', message: 'That invite code isn’t valid.' }, 401);
    if (!env.FAL_KEY && url.pathname !== '/transcribe') return json({ error: 'not_configured', message: 'The AI server has no fal key yet.' }, 503);

    const day = new Date().toISOString().slice(0, 10);
    const limits = { text: +env.TEXT_PER_DAY || 60, image: +env.IMAGES_PER_DAY || 10, voice: +env.VOICE_PER_DAY || 240 };
    const key = kind => `${day}:${kind}:${code}`;
    const used = async kind => env.LIMITS ? +(await env.LIMITS.get(key(kind)) || 0) : 0;
    const bump = async kind => { if (env.LIMITS) await env.LIMITS.put(key(kind), String((await used(kind)) + 1), { expirationTtl: 60 * 60 * 48 }); };

    try {
      if (url.pathname === '/status' && req.method === 'GET') {
        return json({ ok: true, textLeft: limits.text - await used('text'), imagesLeft: limits.image - await used('image'), textModel: env.TEXT_MODEL });
      }
      if (req.method !== 'POST') return json({ error: 'not_found' }, 404);

      // Voice: one short audio piece (≤ ~2 min, ≤ 8 MB) in, text out. Audio is not stored.
      if (url.pathname === '/transcribe') {
        if (await used('voice') >= limits.voice) return json({ error: 'limit', message: 'Daily voice limit reached. Try again tomorrow.' }, 429);
        const audio = await req.arrayBuffer();
        if (!audio.byteLength) return json({ error: 'empty_audio' }, 400);
        if (audio.byteLength > 8 * 1024 * 1024) return json({ error: 'too_big', message: 'That recording piece is too long.' }, 413);
        const type = req.headers.get('Content-Type') || 'audio/wav';
        let text = '';
        if (env.DEEPSEEK_KEY) {
          const form = new FormData();
          form.append('file', new Blob([audio], { type }), type.includes('wav') ? 'speech.wav' : type.includes('mp4') ? 'speech.m4a' : 'speech.webm');
          const r = await fetch('https://api.deepseek.com/v1/tools/asr', { method: 'POST', headers: { Authorization: 'Bearer ' + env.DEEPSEEK_KEY }, body: form });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) return json({ error: 'upstream', message: 'Voice transcription didn’t answer (' + r.status + ').' }, 502);
          text = d.text || '';
        } else if (env.AI) {
          const bytes = new Uint8Array(audio); let bin = '';
          for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          const d = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: btoa(bin) });
          text = (d && d.text) || '';
        } else {
          return json({ error: 'not_configured', message: 'Voice isn’t set up on the AI server yet.' }, 503);
        }
        await bump('voice');
        return json({ text: text.trim() });
      }

      if (!env.FAL_KEY) return json({ error: 'not_configured', message: 'The AI server has no fal key yet.' }, 503);
      const body = await req.json().catch(() => ({}));
      const prompt = typeof body.prompt === 'string' ? body.prompt.slice(0, MAX_PROMPT) : '';
      if (!prompt.trim()) return json({ error: 'empty_prompt' }, 400);

      if (url.pathname === '/text') {
        if (await used('text') >= limits.text) return json({ error: 'limit', message: 'Daily AI limit reached. Try again tomorrow.' }, 429);
        const r = await fetch('https://fal.run/openrouter/router/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: 'Key ' + env.FAL_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: env.TEXT_MODEL || 'deepseek/deepseek-v4.1-flash',
            max_tokens: 2000,
            messages: [
              { role: 'system', content: 'You help people with their private dream journal. Follow the instructions exactly.' + (body.json ? ' Reply with only valid JSON, no code fences.' : '') },
              { role: 'user', content: prompt },
            ],
          }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return json({ error: 'upstream', message: 'The text model didn’t answer (' + r.status + ').' }, 502);
        await bump('text');
        const text = (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content || '').trim();
        return json({ text });
      }

      if (url.pathname === '/image') {
        if (await used('image') >= limits.image) return json({ error: 'limit', message: 'Daily image limit reached. Try again tomorrow.' }, 429);
        const model = IMAGE_MODELS[body.model] || IMAGE_MODELS['z-image-turbo'];
        const r = await fetch('https://fal.run/' + model, {
          method: 'POST',
          headers: { Authorization: 'Key ' + env.FAL_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: prompt.slice(0, 3000), image_size: SIZES[body.aspectRatio] || 'landscape_16_9', num_images: 1, output_format: 'jpeg', enable_safety_checker: true }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return json({ error: 'upstream', message: 'The image model didn’t answer (' + r.status + ').' }, 502);
        await bump('image');
        if (Array.isArray(d.has_nsfw_concepts) && d.has_nsfw_concepts[0]) return json({ error: 'moderation', message: 'Blocked by the image filter.' });
        const img = d.images && d.images[0];
        if (!img || !img.url) return json({ error: 'no_image', message: 'No image came back.' }, 502);
        return json({ url: img.url });
      }
      return json({ error: 'not_found' }, 404);
    } catch (e) {
      return json({ error: 'server', message: 'Something went wrong on the server.' }, 500);
    }
  },
};
