/* ============================================================
   CALLISTO ONE · RADIO
   Shared by Mission Control and the ship and colony radios:
   record a voice message while a button is held, send it, play messages back.
   ============================================================ */
'use strict';
const Radio = (() => {
  let stream = null, rec = null, chunks = [], t0 = 0, capT = 0, player = null, onCap = null;
  let actx = null, an = null, buf = null, meterT = 0, lvl = 0, peak = 0, quiet = 0, auto = false, loud = 0, heardCb = null, heardAt = 0, recEnd = 0;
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
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); an = null; meter(); return true; }
    catch (e) { stream = null; return false; }
  }
  /* how loud the microphone is right now. Used for two things: a message sends itself once the speaker has stopped
     talking, and the page can be told when somebody talks into the microphone without pressing TALK first. */
  function meter() {
    if (an || !stream) return;
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); an = actx.createAnalyser(); an.fftSize = 1024; actx.createMediaStreamSource(stream).connect(an); buf = new Float32Array(an.fftSize); } catch (e) { an = null; }
    if (!meterT) meterT = setInterval(tick, 100);
  }
  function tick() {
    if (!an) return;
    try { if (actx.state === 'suspended') actx.resume(); an.getFloatTimeDomainData(buf); } catch (e) { return; }
    let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    lvl = lvl * .5 + Math.sqrt(s / buf.length) * .5;
    if (rec) {
      loud = 0; if (!auto) return;
      peak = Math.max(peak, lvl);
      quiet = peak > .03 && lvl < Math.max(.012, peak * .2) ? quiet + 100 : 0;
      if (seconds() > 1.5 && quiet >= 2200 && onCap) { clearTimeout(capT); const f = onCap; onCap = null; f(); }
    } else if (heardCb && !player && Date.now() - recEnd > 4000) {
      loud = lvl > .1 ? loud + 100 : Math.max(0, loud - 50);
      if (loud >= 800 && Date.now() - heardAt > 20000) { heardAt = Date.now(); loud = 0; try { heardCb(); } catch (e) {} }
    }
  }
  /* keep the microphone open and call fn when somebody talks into it without pressing TALK */
  async function listen(fn) { heardCb = fn; return ready(); }
  const level = () => lvl;
  /* start recording; it stops by itself after maxSec and calls whenFull. With quietStop it also stops once the speaker has gone quiet. */
  async function start(maxSec, whenFull, quietStop) {
    if (rec) return true;
    if (!(await ready())) return false;
    stop();
    chunks = []; rec = new MediaRecorder(stream, { mimeType: TYPE, audioBitsPerSecond: 32000 });
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.start(); t0 = performance.now(); onCap = whenFull; auto = !!quietStop; peak = 0; quiet = 0; meter();
    capT = setTimeout(() => { const f = onCap; onCap = null; if (f) f(); }, (maxSec || 20) * 1000);
    return true;
  }
  const recording = () => !!rec;
  const seconds = () => rec ? (performance.now() - t0) / 1000 : 0;
  /* stop recording: gives back { blob, dur } or null if nothing was recorded */
  function finish() {
    clearTimeout(capT); onCap = null;
    const r = rec; rec = null; recEnd = Date.now();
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
  /* play a message; whenDone runs when it ends (or cannot play).
     It goes out through the same sound path as the beeps and alarms (Web Audio), a little louder than recorded, because
     the plain audio player was reporting "played" on the garage PC while nothing came out of the speakers. If that path
     fails, the plain player is used instead. Every outcome is reported to the server's radio-play log. */
  let outCtx = null;
  function play(file, whenDone) {
    stop();
    const note = t => { try { fetch('/api/clog', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: location.pathname, clip: file, what: t }) }).then(r=>{try{if(r&&r.body)r.body.cancel().catch(()=>{})}catch(e){}}).catch(() => {}); } catch (e) {} };
    const me = player = { pause() { try { if (this.src) this.src.stop(); } catch (e) {} try { if (this.el) this.el.pause(); } catch (e) {} } };
    const end = () => { if (player === me) player = null; if (whenDone) { const f = whenDone; whenDone = null; f(); } };
    const plain = why => { if (player !== me) return; note('web audio failed (' + why + '), using the plain player');
      const a = me.el = new Audio('/api/voice/' + file); a.onended = () => { note('plain player: played to the end'); end(); }; a.onerror = () => { note('plain player: could not load'); end(); };
      a.play().catch(e => { note('plain player refused: ' + (e && e.name)); end(); }); };
    (async () => {
      try {
        outCtx = outCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (outCtx.state !== 'running') await outCtx.resume();
        const buf = await outCtx.decodeAudioData(await (await fetch('/api/voice/' + file, { cache: 'no-store' })).arrayBuffer());
        if (player !== me) return;                                   // stopped while it was loading
        const src = me.src = outCtx.createBufferSource(), gain = outCtx.createGain(), comp = outCtx.createDynamicsCompressor();
        src.buffer = buf; gain.gain.value = 2.2; src.connect(gain); gain.connect(comp); comp.connect(outCtx.destination);
        src.onended = () => { if (player === me) note('played to the end, ' + buf.duration.toFixed(1) + 's, sound path ' + outCtx.state); end(); };
        src.start(); note('started, ' + buf.duration.toFixed(1) + 's, sound path ' + outCtx.state);
      } catch (e) { plain(e && (e.name || e.message) || 'error'); }
    })();
  }
  function stop() { if (player) { try { player.pause(); } catch (e) {} player = null; } }
  const playing = () => !!player;
  return { can, ready, start, recording, seconds, finish, cancel, send, play, stop, playing, listen, level };
})();
