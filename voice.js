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
