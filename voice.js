// Voice input using the browser's own speech recognition (Chrome, Edge, Safari).
// Same shape as Claude's dictation: start(), stop(), onFinal, onPartial, onState.
window.webDict = function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  let rec = null, want = false, fin = [], par = [], sta = [];
  const emit = (arr, v) => arr.forEach(f => { try { f(v); } catch (e) {} });
  function make() {
    const r = new SR();
    r.continuous = true; r.interimResults = true; r.lang = navigator.language || 'en-US';
    r.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) emit(fin, { text: t.trim() }); else interim += t;
      }
      emit(par, { text: interim.trim() });
    };
    r.onend = () => {
      if (want) { try { r.start(); return; } catch (e) {} }
      emit(sta, { state: 'idle', reason: want ? 'ended' : 'stopped' }); want = false;
    };
    return r;
  }
  return {
    start() {
      return new Promise((res, rej) => {
        rec = make(); want = true;
        rec.onstart = () => { emit(sta, { state: 'listening' }); res(); };
        rec.onerror = e => {
          if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { want = false; const er = new Error('not_granted'); er.code = 'not_granted'; rej(er); }
          else if (e.error === 'no-speech' || e.error === 'aborted') { /* keep going */ }
          else { want = false; rej(new Error(e.error)); }
        };
        try { rec.start(); } catch (e) { rej(e); }
      });
    },
    stop() { want = false; if (rec) { try { rec.stop(); } catch (e) {} } return new Promise(r => setTimeout(r, 400)); },
    onFinal(f) { fin.push(f); }, onPartial(f) { par.push(f); }, onState(f) { sta.push(f); }
  };
};

// Voice input through the DREAMRITE AI server (better accuracy than the
// browser's own recognition, and it works in every browser with a microphone).
// Records in short pieces, turns each into a small 16 kHz WAV, and sends it to
// /transcribe. Text appears piece by piece; stop() waits for the last piece.
window.serverDict = function (api, getCode) {
  if (!api || !window.MediaRecorder || !navigator.mediaDevices) return null;
  const PIECE_MS = 25000;
  let stream = null, mr = null, want = false, timer = null, chain = Promise.resolve(), fin = [], par = [], sta = [];
  const emit = (arr, v) => arr.forEach(f => { try { f(v); } catch (e) {} });
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';

  async function toWav(blob) {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    let buf;
    try { buf = await ac.decodeAudioData(await blob.arrayBuffer()); } finally { try { ac.close(); } catch (e) {} }
    const rate = 16000, len = Math.max(1, Math.ceil(buf.duration * rate));
    const off = new OfflineAudioContext(1, len, rate);
    const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const s = (o, t) => { for (let i = 0; i < t.length; i++) out.setUint8(o + i, t.charCodeAt(i)); };
    s(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
    s(36, 'data'); out.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
    return new Blob([out], { type: 'audio/wav' });
  }

  async function send(blob) {
    if (!blob || blob.size < 2000) return;
    emit(par, { text: 'Transcribing…' });
    try {
      let body = blob, type = blob.type || 'audio/webm';
      try { body = await toWav(blob); type = 'audio/wav'; } catch (e) { /* send the original recording */ }
      const r = await fetch(api + '/transcribe', { method: 'POST', headers: { 'Content-Type': type, 'X-Invite': getCode() }, body });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Transcription failed (' + r.status + ').');
      if (d.text) emit(fin, { text: d.text });
    } catch (e) {
      try { window.DR_AI && window.DR_AI.toast(String(e.message || e)); } catch (x) {}
    }
    emit(par, { text: '' });
  }

  function piece() {
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const parts = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    rec.onstop = () => { const b = new Blob(parts, { type: rec.mimeType || mime }); chain = chain.then(() => send(b)); };
    rec.start();
    mr = rec;
    timer = setTimeout(() => { if (want) { rec.stop(); piece(); } }, PIECE_MS);
  }

  return {
    async start() {
      if (!getCode()) { const er = new Error('An invite code is needed for voice.'); er.code = 'no_invite'; throw er; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { const er = new Error('not_granted'); er.code = 'not_granted'; throw er; }
      want = true; piece(); emit(sta, { state: 'listening' });
    },
    async stop() {
      want = false; clearTimeout(timer);
      if (mr && mr.state !== 'inactive') {
        const done = new Promise(r => { const prev = mr.onstop; mr.onstop = e => { prev(e); r(); }; });
        mr.stop(); await done;
      }
      if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
      await chain;
      emit(sta, { state: 'idle', reason: 'stopped' });
    },
    onFinal(f) { fin.push(f); }, onPartial(f) { par.push(f); }, onState(f) { sta.push(f); }
  };
};
