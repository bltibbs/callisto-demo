/* ============================================================
   CALLISTO ONE · RADIO
   Shared by Mission Control and the ship and colony radios:
   record a voice message while a button is held, send it, play messages back.
   ============================================================ */
'use strict';
const Radio = (() => {
  let stream = null, rec = null, chunks = [], t0 = 0, capT = 0, player = null, onCap = null;
  const TYPE = (() => {
    if (!window.MediaRecorder) return '';
    for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']) if (MediaRecorder.isTypeSupported(t)) return t;
    return '';
  })();
  const can = () => !!(TYPE && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  /* ask for the microphone once and keep it ready, so TALK starts instantly */
  async function ready() {
    if (stream && stream.active) return true;
    if (!can()) return false;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); return true; }
    catch (e) { stream = null; return false; }
  }
  /* start recording; it stops by itself after maxSec and calls whenFull */
  async function start(maxSec, whenFull) {
    if (rec) return true;
    if (!(await ready())) return false;
    stop();
    chunks = []; rec = new MediaRecorder(stream, { mimeType: TYPE, audioBitsPerSecond: 32000 });
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.start(); t0 = performance.now(); onCap = whenFull;
    capT = setTimeout(() => { const f = onCap; onCap = null; if (f) f(); }, (maxSec || 20) * 1000);
    return true;
  }
  const recording = () => !!rec;
  const seconds = () => rec ? (performance.now() - t0) / 1000 : 0;
  /* stop recording: gives back { blob, dur } or null if nothing was recorded */
  function finish() {
    clearTimeout(capT); onCap = null;
    const r = rec; rec = null;
    if (!r) return Promise.resolve(null);
    const dur = (performance.now() - t0) / 1000;
    return new Promise(done => {
      r.onstop = () => done(chunks.length ? { blob: new Blob(chunks, { type: TYPE.split(';')[0] }), dur } : null);
      try { r.stop(); } catch (e) { done(null); }
    });
  }
  function cancel() { clearTimeout(capT); onCap = null; const r = rec; rec = null; if (r) try { r.onstop = null; r.stop(); } catch (e) {} }
  /* send a recording to the mission server */
  function send(clip, from, to, extra) {
    const q = new URLSearchParams(Object.assign({ from, to: to || 'mc', dur: clip.dur.toFixed(1) }, extra || {}));
    return fetch('/api/voice?' + q, { method: 'POST', headers: { 'Content-Type': clip.blob.type }, body: clip.blob })
      .then(r => r.json().catch(() => ({ ok: r.ok })), () => ({ ok: false, error: 'offline' }));
  }
  /* play a message; whenDone runs when it ends (or cannot play) */
  function play(file, whenDone) {
    stop();
    const a = player = new Audio('/api/voice/' + file);
    const end = () => { if (player === a) player = null; if (whenDone) { const f = whenDone; whenDone = null; f(); } };
    a.onended = end; a.onerror = end;
    a.play().catch(end);
  }
  function stop() { if (player) { try { player.pause(); } catch (e) {} player = null; } }
  const playing = () => !!player;
  return { can, ready, start, recording, seconds, finish, cancel, send, play, stop, playing };
})();
