/* ============================================================
   CALLISTO ONE · ROOM RADIO
   The radio and emergency jobs built into the ship cockpit (bedroom) and the
   rover bay (backyard dome), so each room needs only one screen.
     - Hold Y on the controller (or T on a keyboard) to talk to Mission Control.
     - Messages from Mission Control chime and play by themselves.
     - Quick replies and the colony's daily diary are on the crew's journey screen.
     - During an emergency, this room's jobs pop up and the flight waits until they are done.
     - Red alert and the countdown show on this screen too.
   ============================================================ */
'use strict';
const RoomRadio = (() => {
  let room = null, mc = null, skew = 0, dock, jobs, flash, count, seen = null, playId = 0, held = false, diary = false, firstMc = true;
  let prog = {}, evId = 0, evSig = '', selCable = -1, holdT = 0, sirenT = 0, cdLast = -1, hereT = 0, toastT = 0, lastHeard = null, heardAt = 0;
  const now = () => Date.now() + skew;
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const esc2 = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const QUICK = () => room === 'colony' ? ['Copy that', 'Colony is safe', 'Ready for orders', 'We need help'] : ['Copy that', 'All good on the ship', 'Ready for orders', 'We need help'];
  const CABLE = [['ORANGE', '#F68842'], ['BLUE', '#BDD8EE'], ['YELLOW', '#C8B83E']];
  const who = () => (typeof player !== 'undefined' && player ? player.name : '');
  const ping = (a, b, c) => { try { beep(a, .12, 'sine', .12); if (b) beep(b, .12, 'sine', .12, .14); if (c) beep(c, .2, 'sine', .12, .28); } catch (e) {} };
  const here = () => { if (Date.now() - hereT > 60000) { hereT = Date.now(); fetch('/api/here', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room }) }).catch(() => {}); } };

  function init(r) {
    room = r;
    const css = document.createElement('style');
    css.textContent = `
#rr-dock{position:fixed;right:14px;top:12px;z-index:40;max-width:min(420px,44vw);display:flex;flex-direction:column;gap:6px;font-family:Poppins,system-ui,sans-serif;pointer-events:none}
#rr-dock .rr{background:rgba(7,11,26,.86);border:2px solid #3658A8;border-radius:12px;padding:8px 12px;color:#F7F4D1;font-size:14px;line-height:1.3}
#rr-dock .rr b{display:block;font-size:11px;letter-spacing:.12em;color:#BDD8EE}
#rr-dock .air{border-color:#ff6b5e;background:rgba(120,20,20,.85)}#rr-dock .air b{color:#ffb3ad}
#rr-dock .new{border-color:#F68842}#rr-dock .new b{color:#F68842}
#rr-dock .tr i{display:block;height:6px;border-radius:3px;background:#1c2446;margin-top:5px;overflow:hidden}#rr-dock .tr i u{display:block;height:100%;background:#C8B83E}
#rr-jobs{position:fixed;inset:0;z-index:45;display:none;align-items:center;justify-content:center;background:rgba(7,11,26,.82);font-family:Poppins,system-ui,sans-serif;color:#F7F4D1}
#rr-jobs.show{display:flex}
#rr-jobs .box{width:min(860px,92vw);background:#0d1533;border:3px solid #ff6b5e;border-radius:20px;padding:22px 26px;display:flex;flex-direction:column;gap:14px}
#rr-jobs .top{display:flex;justify-content:space-between;align-items:center;gap:12px}
#rr-jobs .top b{font-weight:800;font-size:30px;letter-spacing:.05em;color:#F68842}#rr-jobs .top span{font-size:40px;font-weight:700;font-variant-numeric:tabular-nums}
#rr-jobs .job{border:2px solid #3658A8;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
#rr-jobs .job.done{border-color:#6fdc8c}#rr-jobs h3{margin:0;font-size:14px;letter-spacing:.12em;color:#C8B83E}#rr-jobs p{margin:0;font-size:18px;font-weight:600}
#rr-jobs .row{display:flex;gap:14px;flex-wrap:wrap}
#rr-jobs .row button{flex:1;min-width:80px;min-height:70px;border-radius:12px;border:3px solid #BDD8EE;background:#111a3d;color:#F7F4D1;font:800 22px Poppins,system-ui,sans-serif;cursor:pointer;position:relative;overflow:hidden}
#rr-jobs .row button.hit{background:#6fdc8c;border-color:#6fdc8c;color:#0b1230}
#rr-jobs .row button.sel{box-shadow:0 0 0 4px #F7F4D1}
#rr-jobs .row button.nf,#rr-jobs .row button:focus{outline:4px solid #F68842;outline-offset:2px}
#rr-jobs .row button u{position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(111,220,140,.45)}#rr-jobs .row button span{position:relative}
#rr-jobs .code{font-size:22px;font-weight:800;letter-spacing:.06em;color:#F68842}#rr-jobs .dots{font-size:24px;letter-spacing:.3em;color:#6fdc8c}
#rr-jobs .end{font-size:26px;font-weight:700;text-align:center;padding:12px}
#rr-jobs small{color:#BDD8EE;font-size:14px}
#rr-flash{position:fixed;inset:0;z-index:44;pointer-events:none;display:none;box-shadow:inset 0 0 0 10px #ff4b3e;animation:rrp 1s steps(2) infinite}
@keyframes rrp{50%{box-shadow:inset 0 0 0 10px rgba(255,75,62,.15)}}
#rr-flash b{position:absolute;left:50%;top:12px;transform:translateX(-50%);background:#b3261e;color:#fff;font:800 20px Poppins,system-ui,sans-serif;letter-spacing:.1em;padding:6px 18px;border-radius:10px}
#rr-count{position:fixed;inset:0;z-index:46;display:none;align-items:center;justify-content:center;background:rgba(7,11,26,.88);pointer-events:none}
#rr-count b{font:800 min(60vw,50vh) Poppins,system-ui,sans-serif;color:#F68842;line-height:1}
.rr-quick{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:22px}.rr-quick .lab{font-size:13px;letter-spacing:.12em;color:#BDD8EE;font-weight:700;margin-right:4px}`;
    document.head.appendChild(css);
    dock = document.createElement('div'); dock.id = 'rr-dock'; document.body.appendChild(dock);
    jobs = document.createElement('div'); jobs.id = 'rr-jobs'; document.body.appendChild(jobs);
    flash = document.createElement('div'); flash.id = 'rr-flash'; flash.innerHTML = '<b>RED ALERT</b>'; document.body.appendChild(flash);
    count = document.createElement('div'); count.id = 'rr-count'; count.innerHTML = '<b></b>'; document.body.appendChild(count);
    addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.repeat && state !== 'name') { e.preventDefault(); down(); } }, true);
    addEventListener('keyup', e => { if (e.code === 'KeyT') up(); }, true);
    addEventListener('blur', () => { if (held) up(); });
    jobs.addEventListener('click', jobClick);
    jobs.addEventListener('pointerdown', e => { const b = e.target.closest('[data-hold]'); if (b) { e.preventDefault(); holdStart(b); } });
    addEventListener('pointerup', holdEnd); addEventListener('pointercancel', holdEnd);
    let ypr = false;
    setInterval(() => {                                                  // the controller: Y is TALK; holding fire on a HOLD button works too
      const gp = typeof pad === 'function' ? pad() : null, y = !!(gp && pb(gp, 'talk'));
      if (y && !ypr) down(); if (!y && ypr) up(); ypr = y;
      const fireHeld = (gp && (pb(gp, 'thrust') || pb(gp, 'action'))) || (typeof keys !== 'undefined' && (keys.has('Space') || keys.has('Enter')));
      const f = document.activeElement; if (busy() && f && f.dataset && f.dataset.hold) { if (fireHeld && !holdT) holdStart(f); if (!fireHeld && holdT && !holdPtr) holdEnd(); }
      draw();
    }, 100);
  }

  /* ---------- talking ---------- */
  async function down() {
    if (held || diary || !room) return; held = true; here();
    if (mc && mc.event && mc.event.state === 'active' && mc.event.type === 'blackout') { held = false; say('No signal! The radio is out.'); return; }
    Radio.stop(); playId = 0;
    const ok = await Radio.start(20, up);
    if (!ok) { held = false; say(Radio.can() ? 'The microphone is not switched on for this screen.' : 'This screen has no microphone. Use the quick replies.'); return; }
    if (!held) { up(); return; }
    ping(1040); draw();
  }
  async function up() { if (diary) return; held = false; if (Radio.recording()) send(); }
  async function send(extra) {
    const clip = await Radio.finish(); draw();
    if (!clip || clip.dur < .5) { say('Hold the TALK button down while you speak.'); return; }
    const r = await Radio.send(clip, room, 'mc', Object.assign({ who: who() }, extra || {}));
    if (r.ok) { ping(880, 1320); say(room === 'colony' ? 'Sent! It reaches Earth in 2 minutes.' : 'Sent to Mission Control.'); }
    else say(r.error === 'antenna' ? 'No signal. Mission Control must switch the antenna on.' : r.error === 'blackout' ? 'Radio blackout! The signal is lost.' : 'Message not sent. Try again.');
  }
  function quick(i) {
    here();
    fetch('/api/msg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: room, who: who(), text: QUICK()[i] }) })
      .then(r => r.json()).then(r => { if (r.ok) { ping(880, 1320); say(room === 'colony' ? 'Sent! It reaches Earth in 2 minutes.' : 'Sent to Mission Control.'); }
        else say(r.error === 'antenna' ? 'No signal. Mission Control must switch the antenna on.' : r.error === 'blackout' ? 'Radio blackout! The signal is lost.' : 'Message not sent.'); }, () => say('Message not sent.'));
  }
  async function toggleDiary() {
    if (held) return;
    if (diary) { diary = false; send({ diary: '1' }); refreshMenu(); return; }
    Radio.stop(); const ok = await Radio.start(60, () => { diary = false; send({ diary: '1' }); refreshMenu(); });
    if (!ok) { say('The microphone is not switched on for this screen.'); return; }
    diary = true; ping(1040); refreshMenu();
  }
  function refreshMenu() { const b = document.querySelector('[data-rr-diary]'); if (b) b.textContent = diary ? '■ Stop and send the diary' : '● Record the daily diary'; }
  /* the radio row on the journey screen; the page calls bind() after showing it */
  function menuHtml() {
    return '<div class="rr-quick"><span class="lab">RADIO TO MISSION CONTROL</span>' + QUICK().map((t, i) => '<button class="b" data-rr-q="' + i + '">' + t + '</button>').join('') +
      (room === 'colony' ? '<button class="b" data-rr-diary>' + (diary ? '■ Stop and send the diary' : '● Record the daily diary') + '</button>' : '') + '</div>' +
      '<p style="color:var(--sky);font-size:14px;margin:6px 0 0">Hold <kbd>' + talkBtn() + '</kbd> on the joystick (or <kbd>T</kbd>) to talk.' + (room === 'colony' ? ' Earth is far away: messages take 2 minutes.' : '') + '</p>';
  }
  function bind(root) { root.querySelectorAll('[data-rr-q]').forEach(b => b.onclick = () => quick(+b.dataset.rrQ)); const d = root.querySelector('[data-rr-diary]'); if (d) d.onclick = toggleDiary; }
  function say(t) { lastHeard = { t, sys: true }; heardAt = Date.now(); draw(); }

  /* ---------- messages arriving, and the dock in the corner ---------- */
  function onMc(m) {
    skew = m.now - Date.now(); mc = m;
    const inbox = m.msgs.filter(q => q.to === room && q.arriveAt <= now()), newest = inbox.length ? inbox[inbox.length - 1] : null;
    if (seen !== null && newest && newest.id > seen) {
      ping(784, 988, 1175); lastHeard = newest; heardAt = Date.now();
      if (newest.clip && !Radio.recording()) setTimeout(() => { playId = newest.id; draw(); Radio.play(newest.clip, () => { playId = 0; draw(); }); }, 900);
    }
    seen = newest ? newest.id : 0;
    if (firstMc) { firstMc = false; here(); }
    draw();
  }
  function draw() {
    if (!dock) return;
    const t = now(); let h = '';
    if (Radio.recording()) h += '<div class="rr air"><b>● ON AIR' + (diary ? ' · DAILY DIARY' : '') + '</b>' + mmss(Radio.seconds() * 1000 - 999) + ' · ' + (diary ? 'press the diary button again to send' : 'let go to send') + '</div>';
    if (mc) for (const q of mc.msgs.filter(q => q.from === room && q.arriveAt > t).slice(-1))
      h += '<div class="rr tr"><b>SIGNAL IN TRANSIT · TO EARTH</b>' + (q.clip ? (q.diary ? 'Daily diary' : 'Voice message') : '“' + esc2(q.text) + '”') + ' · arrives in ' + mmss(q.arriveAt - t) + '<i><u style="width:' + Math.min(100, (t - q.sentAt) / (q.arriveAt - q.sentAt) * 100) + '%"></u></i></div>';
    if (lastHeard && Date.now() - heardAt < (lastHeard.sys ? 4000 : 25000))
      h += lastHeard.sys ? '<div class="rr">' + esc2(lastHeard.t) + '</div>' : '<div class="rr new"><b>MISSION CONTROL' + (playId === lastHeard.id ? ' · PLAYING' : '') + '</b>' + (lastHeard.clip ? 'Voice message (' + mmss(lastHeard.dur * 1000) + ')' : '“' + esc2(lastHeard.text) + '”') + '</div>';
    if (!h && state === 'play') h = '<div class="rr" style="opacity:.75"><b>RADIO</b>Hold ' + talkBtn() + ' (or T) to talk</div>';
    if (dock.innerHTML !== h) dock.innerHTML = h;
    drawJobs(); drawAlarm();
  }

  /* ---------- emergencies: this room's jobs ---------- */
  const myJobs = () => mc && mc.event && mc.event.state === 'active' ? mc.event.tasks.filter(x => x.room === room) : [];
  const busy = () => !!(mc && mc.event && (mc.event.state === 'active' ? myJobs().some(x => !x.done) : myJobs().length && now() - mc.event.endedAt < 6000 && evId === mc.event.id));
  function jobHtml(t) {
    if (t.done) return '<div class="job done"><h3>' + esc2(t.title || t.label) + ' · DONE ✓</h3></div>';
    let h = '<div class="job"><h3>' + esc2(t.title || t.label) + '</h3><p>' + esc2(t.text) + '</p>';
    if (t.kind === 'order') { const n = prog[t.id] || 0;
      if (!t.secret) h += '<span class="code">' + t.seq.map((i, j) => j < n ? '✓' : esc2(t.labels[i])).join(' → ') + '</span>';
      else if (t.seq.length > 1) h += '<span class="dots">' + '●'.repeat(n) + '○'.repeat(t.seq.length - n) + '</span>';
      h += '<div class="row">' + t.labels.map((l, i) => '<button data-job="' + t.id + '" data-i="' + i + '">' + esc2(l) + '</button>').join('') + '</div>'; }
    else if (t.kind === 'hold') h += '<div class="row"><button data-hold="' + t.id + '"><u></u><span>HOLD · ' + esc2(t.label) + '</span></button></div>';
    else if (t.kind === 'match') { const m = prog[t.id] || [];
      h += '<div class="row">' + CABLE.map((c, i) => '<button data-cable="' + i + '" class="' + (m[i] ? 'hit' : selCable === i ? 'sel' : '') + '" style="' + (m[i] ? '' : 'color:' + c[1] + ';border-color:' + c[1]) + '">' + c[0] + ' CABLE</button>').join('') + '</div>' +
        '<div class="row">' + t.sockets.map(i => '<button data-socket="' + i + '" data-job="' + t.id + '" class="' + (m[i] ? 'hit' : '') + '" style="' + (m[i] ? '' : 'border-color:' + CABLE[i][1]) + '">' + (m[i] ? '✓' : '◯ ' + CABLE[i][0]) + '</button>').join('') + '</div>'; }
    return h + '</div>';
  }
  function drawJobs() {
    const e = mc && mc.event, show = busy();
    jobs.classList.toggle('show', show);
    if (!show) { evSig = ''; return; }
    if (e.id !== evId) { evId = e.id; prog = {}; selCable = -1; try { Voice.stop(); } catch (x) {} ping(440, 330); }
    const mine = myJobs(), sig = e.id + e.state + mine.map(x => (x.done ? 1 : 0) + JSON.stringify(prog[x.id] || 0)).join() + selCable;
    if (sig !== evSig) {
      evSig = sig; const focusKey = document.activeElement && jobs.contains(document.activeElement) ? [...jobs.querySelectorAll('button')].indexOf(document.activeElement) : -1;
      jobs.innerHTML = '<div class="box"><div class="top"><b>▲ ' + esc2(e.name) + '</b><span id="rr-tm"></span></div>' +
        (e.state === 'won' ? '<div class="end" style="color:#6fdc8c">ALL CLEAR! Everyone earns the ' + esc2(e.badge) + ' badge.</div>' : e.state !== 'active' ? '<div class="end">All clear. Systems are safe again.</div>' :
          mine.map(jobHtml).join('') + '<small>' + (state === 'play' ? 'Your flight is on hold until your jobs are done. ' : '') + 'Use the stick to pick, fire to press. Listen to Mission Control on the radio.</small>') + '</div>';
      const bs = [...jobs.querySelectorAll('button:not(:disabled)')], f = bs[Math.max(0, Math.min(focusKey, bs.length - 1))];
      if (f && typeof navFocus === 'function') navFocus(f);
    }
    const tm = document.getElementById('rr-tm'); if (tm) tm.textContent = e.state === 'active' ? mmss(e.endsAt - now()) : '';
  }
  function taskDone(t) { t.done = true; ping(784, 1175); evSig = '';
    fetch('/api/task', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, id: t.id }) }).catch(() => {}); drawJobs(); }
  function jobClick(e) {
    if (!mc || !mc.event || mc.event.state !== 'active') return;
    const cb = e.target.closest('[data-cable]'), sk = e.target.closest('[data-socket]'), ob = e.target.closest('[data-job][data-i]'), task = id => mc.event.tasks.find(x => x.room === room && x.id === id);
    if (cb) { selCable = +cb.dataset.cable; ping(660); evSig = ''; drawJobs(); return; }
    if (sk) { const t = task(sk.dataset.job); if (!t) return; const m = prog[t.id] = prog[t.id] || [];
      if (selCable < 0) { say('Pick a cable first.'); return; }
      if (+sk.dataset.socket === selCable) { m[selCable] = 1; ping(880); selCable = -1; if (CABLE.every((c, i) => m[i])) taskDone(t); else { evSig = ''; drawJobs(); } }
      else { ping(196); say('Wrong socket. Match the colours.'); selCable = -1; evSig = ''; drawJobs(); } return; }
    if (ob) { const t = task(ob.dataset.job); if (!t || t.done) return; const n = prog[t.id] || 0;
      if (+ob.dataset.i === t.seq[n]) { prog[t.id] = n + 1; ping(700 + n * 120); if (n + 1 >= t.seq.length) taskDone(t); else { evSig = ''; drawJobs(); } }
      else { prog[t.id] = 0; ping(196); say(t.secret ? (t.seq.length > 1 ? 'Wrong order. Start again, and ask Mission Control!' : 'Not that one. Ask Mission Control!') : 'Wrong button. Start the code again.'); evSig = ''; drawJobs(); } }
  }
  let holdPtr = false, holdBtn = null;
  function holdStart(b) {
    const t = mc && mc.event && mc.event.tasks.find(x => x.room === room && x.id === b.dataset.hold); if (!t || t.done || holdT) return;
    holdBtn = b; holdPtr = true; const t0 = performance.now(); ping(330);
    holdT = setInterval(() => { const f = (performance.now() - t0) / (t.secs * 1000); if (!document.body.contains(b)) { holdEnd(); return; }
      b.querySelector('u').style.width = Math.min(100, f * 100) + '%'; if (f >= 1) { holdEnd(); taskDone(t); } }, 50);
    setTimeout(() => { holdPtr = false; }, 150);
  }
  function holdEnd() { clearInterval(holdT); holdT = 0; holdPtr = false; if (holdBtn) { const u = holdBtn.querySelector('u'); if (u) u.style.width = '0'; holdBtn = null; } }

  /* ---------- red alert and the countdown ---------- */
  function drawAlarm() {
    const loud = mc && (mc.alert || (mc.event && mc.event.state === 'active'));
    flash.style.display = loud ? 'block' : 'none'; flash.querySelector('b').textContent = mc && mc.alert ? 'RED ALERT · ALL CREW TO STATIONS' : mc && mc.event ? '▲ ' + mc.event.name : '';
    if (loud && Date.now() - sirenT > (mc.alert ? 1400 : 6000)) { sirenT = Date.now(); try { beep(mc.alert ? 620 : 440, .3, 'sawtooth', .08); beep(440, .3, 'sawtooth', .08, .35); } catch (e) {} }
    const left = mc && mc.countdown ? mc.countdown - now() : -1e9;
    if (left > -3000) { const n = Math.ceil(left / 1000); count.style.display = 'flex'; count.firstChild.textContent = n > 0 ? Math.min(n, 10) : 'GO!';
      if (n !== cdLast) { cdLast = n; try { beep(n > 0 ? 660 : 1047, n > 0 ? .15 : .6, 'sine', .14); } catch (e) {} } }
    else { count.style.display = 'none'; cdLast = -1; }
  }
  return { init, onMc, busy, panel: () => busy() ? jobs : null, menuHtml, bind, quick, here };
})();
