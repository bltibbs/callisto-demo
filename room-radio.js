/* ============================================================
   CALLISTO ONE · ROOM RADIO
   The radio and emergency jobs built into the ship cockpit (bedroom) and the
   rover bay (backyard dome), so each room needs only one screen.
     - Hold the TALK button on the joystick to talk to Mission Control.
     - Messages from Mission Control chime and play by themselves.
     - Quick replies and the colony's daily diary are on the crew's journey screen.
     - During an emergency, this room's jobs pop up and the flight waits until they are done.
     - Red alert and the countdown show on this screen too.
   ============================================================ */
'use strict';
const RoomRadio = (() => {
  let room = null, mc = null, skew = 0, dock, jobs, flash, count, seen = null, playId = 0, held = false, diary = false, firstMc = true;
  let kbFire = false;
  const hasPad = () => true;      // every instruction is worded for the joystick: the rooms have no keyboards for players (Brian, 2026-12-04). The keyboard keys still work for testing.
  const fireName = () => hasPad() ? 'the FIRE button on the joystick' : 'the SPACE bar on the keyboard';
  const forKeys = t => hasPad() ? t : String(t).replace(/the FIRE button on the joystick/g, 'the SPACE bar on the keyboard').replace(/hold fire/gi, 'hold the space bar');
  let jobAt = 0, jobFirst = false, tipN = 0, listening = false;
  let prog = {}, evId = 0, evSig = '', selCable = -1, holdT = 0, sirenT = 0, cdLast = -1, hereT = 0, toastT = 0, lastHeard = null, heardAt = 0;
  const now = () => Date.now() + skew;
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const esc2 = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const QUICK = () => room === 'colony' ? ['Copy that', 'Colony is safe', 'Ready for orders', 'We need help'] : ['Copy that', 'All good on the ship', 'Ready for orders', 'We need help'];
  const CABLE = [['ORANGE', '#F68842'], ['BLUE', '#BDD8EE'], ['YELLOW', '#C8B83E']];
  const who = () => (typeof player !== 'undefined' && player ? player.name : '');
  const ping = (a, b, c) => { try { beep(a, .12, 'sine', .12); if (b) beep(b, .12, 'sine', .12, .14); if (c) beep(c, .2, 'sine', .12, .28); } catch (e) {} };
  const here = () => { if (Date.now() - hereT > 60000) { hereT = Date.now(); fetch('/api/here', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room }) }).then(r=>{try{if(r&&r.body)r.body.cancel().catch(()=>{})}catch(e){}}).catch(() => {}); } };

  function init(r) {
    room = r;
    const css = document.createElement('style');
    css.textContent = `
#rr-dock{position:fixed;right:14px;top:12px;z-index:40;max-width:min(420px,44vw);display:flex;flex-direction:column;gap:6px;font-family:Callisto,Poppins,system-ui,sans-serif;pointer-events:none}
#rr-dock .rr{background:rgba(7,11,26,.86);border:2px solid #3658A8;border-radius:12px;padding:8px 12px;color:#F7F4D1;font-size:14px;line-height:1.3}
#rr-dock .rr b{display:block;font-size:11px;letter-spacing:.12em;color:#BDD8EE}
#rr-dock .air{border-color:#ff6b5e;background:rgba(120,20,20,.85)}#rr-dock .air b{color:#ffb3ad}
#rr-dock .big{font-size:20px;font-weight:700;padding:12px 16px}#rr-dock .big b{font-size:15px}
#rr-dock .new{border-color:#F68842}#rr-dock .new b{color:#F68842}
#rr-dock .tr i{display:block;height:6px;border-radius:3px;background:#1c2446;margin-top:5px;overflow:hidden}#rr-dock .tr i u{display:block;height:100%;background:#C8B83E}
#rr-jobs{position:fixed;inset:0;z-index:45;display:none;align-items:center;justify-content:center;background:rgba(7,11,26,.82);font-family:Callisto,Poppins,system-ui,sans-serif;color:#F7F4D1}
#rr-jobs.show{display:flex}
#rr-jobs .box{width:min(860px,92vw);background:#0d1533;border:3px solid #ff6b5e;border-radius:20px;padding:22px 26px;display:flex;flex-direction:column;gap:14px}
#rr-jobs .top{display:flex;justify-content:space-between;align-items:center;gap:12px}
#rr-jobs .top b{font-weight:800;font-size:30px;letter-spacing:.05em;color:#F68842}#rr-jobs .top span{font-size:40px;font-weight:700;font-variant-numeric:tabular-nums}
#rr-jobs .job{border:2px solid #3658A8;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
#rr-jobs .job.done{border-color:#6fdc8c}#rr-jobs h3{margin:0;font-size:14px;letter-spacing:.12em;color:#C8B83E}#rr-jobs p{margin:0;font-size:18px;font-weight:600}
#rr-jobs .row{display:flex;gap:14px;flex-wrap:wrap}
#rr-jobs .row button{flex:1;min-width:80px;min-height:70px;border-radius:12px;border:3px solid #BDD8EE;background:#111a3d;color:#F7F4D1;font:800 22px Callisto,Poppins,system-ui,sans-serif;cursor:pointer;position:relative;overflow:hidden}
#rr-jobs .row button.hit{background:#6fdc8c;border-color:#6fdc8c;color:#0b1230}
#rr-jobs .row button.sel{box-shadow:0 0 0 4px #F7F4D1}
#rr-jobs .row button.nf,#rr-jobs .row button:focus{outline:4px solid #F68842;outline-offset:2px}
#rr-jobs .row button u{position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(111,220,140,.45)}#rr-jobs .row button span{position:relative}
#rr-jobs .info{flex:1;border:3px solid #F68842;border-radius:12px;padding:10px 14px;display:flex;flex-direction:column;align-items:center;gap:2px}#rr-jobs .info i{font-style:normal;font-size:15px;font-weight:700;letter-spacing:.08em;color:#BDD8EE}#rr-jobs .info b{font-size:64px;font-weight:800;line-height:1;color:#F68842}
#rr-jobs .code{font-size:22px;font-weight:800;letter-spacing:.06em;color:#F68842}#rr-jobs .dots{font-size:24px;letter-spacing:.3em;color:#6fdc8c}
#rr-jobs .end{font-size:26px;font-weight:700;text-align:center;padding:12px}
#rr-jobs small{color:#BDD8EE;font-size:14px}
#rr-jobs .job.hinted{border-color:#F68842;border-style:dashed}#rr-jobs p.hint{font-size:17px;color:#F7F4D1;border-left:4px solid #F68842;padding-left:10px}#rr-jobs p.hint b{color:#F68842;letter-spacing:.08em;margin-right:6px}
#rr-jobs .hintrow{display:flex;align-items:center;gap:12px;color:#BDD8EE;font-size:14px}#rr-jobs .hintrow button{min-height:44px;padding:6px 18px;border-radius:10px;border:2px solid #F68842;background:#111a3d;color:#F68842;font:800 16px Callisto,Poppins,system-ui,sans-serif;cursor:pointer}#rr-jobs .hintrow button.nf,#rr-jobs .hintrow button:focus{outline:4px solid #F68842;outline-offset:2px}
#rr-flash{position:fixed;inset:0;z-index:44;pointer-events:none;display:none;box-shadow:inset 0 0 0 10px #ff4b3e;animation:rrp 1s steps(2) infinite}
@keyframes rrp{50%{box-shadow:inset 0 0 0 10px rgba(255,75,62,.15)}}
#rr-flash b{position:absolute;left:50%;top:12px;transform:translateX(-50%);background:#b3261e;color:#fff;font:800 20px Callisto,Poppins,system-ui,sans-serif;letter-spacing:.1em;padding:6px 18px;border-radius:10px}
#rr-count{position:fixed;inset:0;z-index:46;display:none;align-items:center;justify-content:center;background:rgba(7,11,26,.88);pointer-events:none}
#rr-count b{font:800 min(60vw,50vh) Callisto,Poppins,system-ui,sans-serif;color:#F68842;line-height:1}
.rr-quick{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:22px}.rr-quick .lab{font-size:13px;letter-spacing:.12em;color:#BDD8EE;font-weight:700;margin-right:4px}`;
    document.head.appendChild(css);
    dock = document.createElement('div'); dock.id = 'rr-dock'; document.body.appendChild(dock);
    jobs = document.createElement('div'); jobs.id = 'rr-jobs'; document.body.appendChild(jobs);
    flash = document.createElement('div'); flash.id = 'rr-flash'; flash.innerHTML = '<b>RED ALERT</b>'; document.body.appendChild(flash);
    count = document.createElement('div'); count.id = 'rr-count'; count.innerHTML = '<b></b>'; document.body.appendChild(count);
    addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.repeat && state !== 'name') { e.preventDefault(); down(); } }, true);
    addEventListener('keyup', e => { if (e.code === 'KeyT') up(); }, true);
    addEventListener('blur', () => { if (held) up(); kbFire = false; });
    addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') kbFire = true; }, true);      // holding Space (or Enter) is the keyboard's FIRE for the hold jobs
    addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') kbFire = false; }, true);
    addEventListener('keydown', e => { if (e.code === 'KeyH' && !e.repeat && busy() && state !== 'name') { e.preventDefault(); askHint(); } }, true);      // H: a hint for the job on screen
    jobs.addEventListener('click', jobClick);
    jobs.addEventListener('pointerdown', e => { const b = e.target.closest('[data-hold]'); if (b) { e.preventDefault(); holdStart(b, true); } });      // held with the mouse or a finger
    addEventListener('pointerup', holdEnd); addEventListener('pointercancel', holdEnd);
    let ypr = false;
    setInterval(() => {                                                  // the controller: Y is TALK; holding fire on a HOLD button works too
      const gp = typeof pad === 'function' ? pad() : null, y = !!(gp && pb(gp, 'talk'));
      if (y && !ypr) down(); if (!y && ypr) up(); ypr = y;
      const fireHeld = (gp && (pb(gp, 'thrust') || pb(gp, 'action'))) || kbFire || (typeof keys !== 'undefined' && (keys.has('Space') || keys.has('Enter')));
      if (busy()) { const a = document.activeElement, hs = [...jobs.querySelectorAll('[data-hold]')];      // the hold button under the stick, or the only one there is
        const f = a && a.dataset && a.dataset.hold ? a : jobs.querySelector('[data-hold].nf') || (hs.length === 1 && !jobs.querySelector('button:not([data-hold]):not([data-hint])') ? hs[0] : hs.length && !(a && jobs.contains(a)) ? hs[0] : null);
        if (f) { if (fireHeld && !holdT) holdStart(f); if (!fireHeld && holdT && !holdPtr) holdEnd(); } }
      draw();
    }, 100);
  }

  /* the ship's computer voice: emergency jobs and button messages are read out loud */
  function speak(t) {
    if (!window.speechSynthesis || (typeof save !== 'undefined' && save && save.muted)) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t), v = speechSynthesis.getVoices().filter(x => /^en/i.test(x.lang));
      u.voice = v.find(x => /Google US English|Samantha|Aria|Jenny|Zira/i.test(x.name)) || v[0] || null; u.rate = 1; u.pitch = 1.05; speechSynthesis.speak(u); } catch (e) {}
  }
  const talkHow = () => hasPad() ? 'hold ' + talkBtn() + ' on the joystick while you talk' : 'hold the T key on the keyboard while you talk';
  /* hints: the server raises a job's hint level when it has sat too long or HINT is asked for (the HINT button; the H key also works for testing).
     1 = said again in plainer words, 2 = the answer is shown, 3 = the computer does it. */
  let hintSeen = {};
  function askHint() { ping(660); fetch('/api/hint', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room }) }).then(r=>{try{if(r&&r.body)r.body.cancel().catch(()=>{})}catch(e){}}).catch(() => {}); }
  function hintText(x) {
    const pick = hasPad() ? 'Move the stick to a button and press fire.' : 'Use the arrow keys to pick a button and press the space bar.';
    if (x.kind === 'hold') return hasPad() ? 'Point the stick at the big button, then hold the fire button down until the bar is full. Do not let go early.' : 'Hold the space bar down until the bar is full. Do not let go early.';
    if (x.kind === 'order') { if (x.secret) return 'Only Mission Control knows the answer. To ask them, ' + talkHow() + '. Then listen.';
      return (x.seq.length > 1 ? 'Press these in order: ' + x.seq.map(i => x.labels[i]).join(', then ') + '. ' : 'Press ' + x.labels[x.seq[0]] + '. ') + pick; }
    if (x.kind === 'match') { if (x.secret) return 'Only Mission Control has the wiring chart. To ask them, ' + talkHow() + '.';
      return x.map ? CABLE.map((c, i) => c[0].toLowerCase() + ' cable goes in socket ' + (x.map[i] + 1)).join('. ') + '. Pick a cable first, then its socket.' : 'Pick a cable, then press the socket with the same colour. Do all three.'; }
    if (x.kind === 'info') return 'Read these numbers to Mission Control. To talk, ' + talkHow() + '.';
    return forKeys(x.text); }
  function sayHints() {
    const e = mc && mc.event; if (!e || e.state !== 'active') return;
    for (const x of e.tasks) { if (x.room !== room || !x.hint) continue; const key = e.id + x.id + x.hint; if (hintSeen[key]) continue; hintSeen[key] = 1;
      ping(988, 1175); evSig = '';
      speak(x.hint >= 3 ? 'The computer did that job for you.' : (x.hint === 2 ? (x.shown ? 'Here is the answer. ' : 'Here is more help. ') : 'Here is a hint. ') + hintText(x));
      jobAt = Math.max(jobAt, Date.now() + 14000); } }
  function sayJobs(first) {
    const e = mc && mc.event; if (!e || e.state !== 'active') return;
    const mine = myJobs().filter(x => !x.done); if (!mine.length) return;
    const N = ['First', 'Next', 'Then', 'And then'], p = [];
    if (first) p.push((e.obstacle ? 'Trouble! ' : 'Emergency on the ship. ') + e.name.toLowerCase() + '. Here is how to fix it.');
    mine.forEach((x, i) => { p.push((mine.length > 1 ? N[Math.min(i, 3)] + ': ' : first ? '' : 'You still need to do this: ') + forKeys(x.text));
      if (x.kind === 'info') p.push(x.lines.map(l => l[0].toLowerCase() + ', ' + l[1]).join('. ') + '. To talk, ' + talkHow() + '.');
      else if (x.kind === 'hold' && hasPad()) p.push('Point the stick at the button and hold fire.');
      if (x.secret) p.push('Mission Control has the answer. Listen for it on the radio. To ask them, ' + talkHow() + '.'); });
    if (first && mine.some(x => x.kind !== 'info' && x.kind !== 'hold')) p.push(hasPad() ? 'Move the stick to pick a button. Press fire to push it.' : 'Use the arrow keys to pick a button. Press the space bar to push it.');
    speak(p.join(' '));
  }

  /* ---------- talking ---------- */
  let downAt = 0, tapMode = false;
  async function down() {
    if (tapMode && Radio.recording() && !diary) { tapMode = false; held = false; send(); return; }      // tapped to start: a second tap sends
    if (held || diary || !room) return; held = true; downAt = Date.now(); here();
    if (mc && mc.event && mc.event.state === 'active' && mc.event.type === 'blackout') { held = false; say('No signal! The radio is out.'); return; }
    Radio.stop(); playId = 0; try { speechSynthesis.cancel(); } catch (e) {}
    const ok = await Radio.start(20, () => { tapMode = false; held = false; send(); }, true);      // it also sends by itself once the speaker has gone quiet
    if (!ok) { held = false; say(Radio.can() ? 'The microphone is not switched on for this screen.' : 'This screen has no microphone. Use the quick replies.'); return; }
    if (!held) { up(); return; }
    ping(1040); draw();
  }
  async function up() { if (diary) return; held = false; if (!Radio.recording()) return;
    if (Date.now() - downAt < 700) { tapMode = true; draw(); return; }      // a quick tap: keep listening until they stop talking or tap again
    tapMode = false; send(); }
  async function send(extra) {
    const clip = await Radio.finish(); draw();
    if (!clip || clip.dur < .5) { say('Too short. Press the talk button, then speak.'); return; }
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
      '<p style="color:var(--sky);font-size:14px;margin:6px 0 0">Hold <kbd>' + talkBtn() + '</kbd> on the joystick to talk.' + (room === 'colony' ? ' Earth is far away: messages take 2 minutes.' : '') + '</p>';
  }
  function bind(root) { root.querySelectorAll('[data-rr-q]').forEach(b => b.onclick = () => quick(+b.dataset.rrQ)); const d = root.querySelector('[data-rr-diary]'); if (d) d.onclick = toggleDiary; }
  function say(t) { lastHeard = { t, sys: true }; heardAt = Date.now(); draw(); }

  /* ---------- messages arriving, and the dock in the corner ---------- */
  function onMc(m) {
    skew = m.now - Date.now(); mc = m;
    const inbox = m.msgs.filter(q => q.to === room && q.arriveAt <= now()), newest = inbox.length ? inbox[inbox.length - 1] : null;
    if (seen !== null && newest && newest.id > seen) {
      ping(784, 988, 1175); lastHeard = newest; heardAt = Date.now(); jobAt = Math.max(jobAt, Date.now() + ((newest.dur || 3) + 5) * 1000);
      if (newest.clip && !Radio.recording()) setTimeout(() => { try { speechSynthesis.cancel(); } catch (e) {} playId = newest.id; draw(); Radio.play(newest.clip, () => { playId = 0; draw(); }); }, 900);
      else if (!newest.clip && newest.text && window.speechSynthesis && !Radio.recording()) setTimeout(() => {      // a button message from Mission Control is read out loud
        speak('Mission Control says: ' + newest.text);
      }, 900);
    }
    seen = newest ? newest.id : 0;
    if (firstMc) { firstMc = false; here(); }
    draw();
  }
  function draw() {
    if (!dock) return;
    const t = now(); let h = '';
    if (Radio.recording()) h += '<div class="rr air big"><b>● ON AIR' + (diary ? ' · DAILY DIARY' : ' · TALK NOW') + '</b>' + mmss(Radio.seconds() * 1000 - 999) + ' · ' + (diary ? 'press the diary button again to send' : (tapMode ? 'Talk now. It sends when you stop talking.' : 'Mission Control can hear you. Let go to send.')) + '</div>';
    if (mc) for (const q of mc.msgs.filter(q => q.from === room && q.arriveAt > t).slice(-1))
      h += '<div class="rr tr"><b>SIGNAL IN TRANSIT · TO EARTH</b>' + (q.clip ? (q.diary ? 'Daily diary' : 'Voice message') : '“' + esc2(q.text) + '”') + ' · arrives in ' + mmss(q.arriveAt - t) + '<i><u style="width:' + Math.min(100, (t - q.sentAt) / (q.arriveAt - q.sentAt) * 100) + '%"></u></i></div>';
    if (lastHeard && Date.now() - heardAt < (lastHeard.sys ? (lastHeard.big ? 7000 : 4000) : 25000))
      h += lastHeard.sys ? '<div class="rr' + (lastHeard.big ? ' new big' : '') + '">' + esc2(lastHeard.t) + '</div>' : '<div class="rr new"><b>MISSION CONTROL' + (playId === lastHeard.id ? ' · PLAYING' : '') + '</b>' + (lastHeard.clip ? 'Voice message (' + mmss(lastHeard.dur * 1000) + ')' : '“' + esc2(lastHeard.text) + '”') + '<br><span style="color:#BDD8EE">To answer: hold ' + talkBtn() + ' and talk</span></div>';
    if (!h && state === 'play') h = '<div class="rr" style="opacity:.75"><b>RADIO</b>Hold ' + talkBtn() + ' (or T) to talk</div>';
    if (dock.innerHTML !== h) dock.innerHTML = h;
    drawJobs(); drawAlarm();
  }

  /* ---------- emergencies: this room's jobs ---------- */
  const myJobs = () => mc && mc.event && mc.event.state === 'active' ? mc.event.tasks.filter(x => x.room === room) : [];
  const busy = () => !!(mc && mc.event && (mc.event.state === 'active' ? myJobs().some(x => !x.done) : myJobs().length && now() - mc.event.endedAt < 6000 && evId === mc.event.id));
  function jobHtml(t) {
    if (t.done) return '<div class="job done"><h3>' + esc2(t.title || t.label) + ' · DONE ✓' + (t.byComputer ? ' (the computer did it)' : '') + '</h3></div>';
    let h = '<div class="job' + (t.hint ? ' hinted' : '') + '"><h3>' + esc2(t.title || t.label) + '</h3><p>' + esc2(forKeys(t.text)) + '</p>' + (t.hint ? '<p class="hint"><b>HINT</b> ' + esc2(hintText(t)) + '</p>' : '');
    if (t.kind === 'order') { const n = prog[t.id] || 0;
      if (!t.secret) h += '<span class="code">' + t.seq.map((i, j) => j < n ? '✓' : esc2(t.labels[i])).join(' → ') + '</span>';
      else if (t.seq.length > 1) h += '<span class="dots">' + '●'.repeat(n) + '○'.repeat(t.seq.length - n) + '</span>';
      h += '<div class="row">' + t.labels.map((l, i) => '<button data-job="' + t.id + '" data-i="' + i + '">' + esc2(l) + '</button>').join('') + '</div>'; }
    else if (t.kind === 'hold') h += '<div class="row"><button data-hold="' + t.id + '"><u></u><span>' + (hasPad() ? 'HOLD FIRE' : 'HOLD THE SPACE BAR') + ' · ' + esc2(t.label) + '</span></button></div>';
    else if (t.kind === 'info') h += '<div class="row">' + t.lines.map(l => '<div class="info"><i>' + esc2(l[0]) + '</i><b>' + esc2(l[1]) + '</b></div>').join('') + '</div>';
    else if (t.kind === 'match' && t.map) { const m = prog[t.id] || [], own = i => t.map.indexOf(i);      // socket i belongs to cable own(i); when it is a secret only Mission Control knows which
      h += '<div class="row">' + CABLE.map((c, i) => '<button data-cable="' + i + '" class="' + (m[i] ? 'hit' : selCable === i ? 'sel' : '') + '" style="' + (m[i] ? '' : 'color:' + c[1] + ';border-color:' + c[1]) + '">' + c[0] + ' CABLE</button>').join('') + '</div>' +
        '<div class="row">' + t.sockets.map(i => '<button data-socket="' + i + '" data-job="' + t.id + '" class="' + (m[own(i)] ? 'hit' : '') + '" style="' + (m[own(i)] || t.secret ? '' : 'border-color:' + CABLE[own(i)][1]) + '">' + (m[own(i)] ? '✓ ' + CABLE[own(i)][0] : 'SOCKET ' + (i + 1) + (t.secret ? '' : ' · ' + CABLE[own(i)][0])) + '</button>').join('') + '</div>'; }
    else if (t.kind === 'match') { const m = prog[t.id] || [];
      h += '<div class="row">' + CABLE.map((c, i) => '<button data-cable="' + i + '" class="' + (m[i] ? 'hit' : selCable === i ? 'sel' : '') + '" style="' + (m[i] ? '' : 'color:' + c[1] + ';border-color:' + c[1]) + '">' + c[0] + ' CABLE</button>').join('') + '</div>' +
        '<div class="row">' + t.sockets.map(i => '<button data-socket="' + i + '" data-job="' + t.id + '" class="' + (m[i] ? 'hit' : '') + '" style="' + (m[i] ? '' : 'border-color:' + CABLE[i][1]) + '">' + (m[i] ? '✓' : '◯ ' + CABLE[i][0]) + '</button>').join('') + '</div>'; }
    return h + '</div>';
  }
  function drawJobs() {
    const e = mc && mc.event, show = busy();
    if (e && e.state === 'active' && !jobFirst && evId === e.id) sayHints();      // before the panel can close: the last job may just have been done by the computer
    jobs.classList.toggle('show', show);
    if (!show) { evSig = ''; return; }
    if (e.id !== evId) { evId = e.id; hintSeen = {}; prog = {}; selCable = -1; try { Voice.stop(); } catch (x) {} ping(440, 330); jobAt = Date.now() + 5600; jobFirst = true; }
    if (e.state === 'active' && Date.now() >= jobAt) { if (Radio.recording() || playId) jobAt = Date.now() + 4000; else { sayJobs(jobFirst); jobFirst = false; jobAt = Date.now() + 35000; } }      // read the jobs out, and again every so often until they are done
    const mine = myJobs(), sig = e.id + e.state + mine.map(x => (x.done ? 1 : 0) + '' + (x.hint || 0) + (x.secret ? 's' : '') + JSON.stringify(prog[x.id] || 0)).join() + selCable + hasPad();
    if (sig !== evSig) {
      evSig = sig; const focusKey = document.activeElement && jobs.contains(document.activeElement) ? [...jobs.querySelectorAll('button')].indexOf(document.activeElement) : -1;
      jobs.innerHTML = '<div class="box"><div class="top"><b>▲ ' + esc2(e.name) + '</b><span id="rr-tm"></span></div>' +
        (e.state === 'won' ? '<div class="end" style="color:#6fdc8c">ALL CLEAR! Everyone earns the ' + esc2(e.badge) + ' medal.</div>' : e.state !== 'active' ? '<div class="end">All clear. Systems are safe again.</div>' :
          mine.map(jobHtml).join('') + '<div class="hintrow"><button data-hint>HINT' + (hasPad() ? '' : ' (H key)') + '</button><span>Stuck? Ask for a hint. Help also comes by itself.</span></div><small>' + (state === 'play' ? 'Your flight is on hold until your jobs are done. ' : '') + (mc.solo ? 'Solo mode: the computer is doing Mission Control\'s jobs. ' : '') + (hasPad() ? 'Use the stick to pick, fire to press.' : 'Use the arrow keys to pick, the SPACE bar to press.') + (mc.solo ? '' : ' Listen to Mission Control on the radio.') + '</small>') + '</div>';
      const bs = [...jobs.querySelectorAll('button:not(:disabled)')], f = bs[Math.max(0, Math.min(focusKey, bs.length - 1))];
      if (f && typeof navFocus === 'function') navFocus(f);
    }
    const tm = document.getElementById('rr-tm'); if (tm) tm.textContent = e.state === 'active' ? mmss(e.endsAt - now()) : '';
  }
  function taskDone(t) { t.done = true; ping(784, 1175); evSig = ''; if (myJobs().some(x => !x.done)) jobAt = Date.now() + 900; else speak('Job done. Good work.');
    fetch('/api/task', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, id: t.id }) }).then(r=>{try{if(r&&r.body)r.body.cancel().catch(()=>{})}catch(e){}}).catch(() => {}); drawJobs(); }
  function jobClick(e) {
    if (!mc || !mc.event || mc.event.state !== 'active') return;
    if (e.target.closest('[data-hint]')) { askHint(); return; }
    const cb = e.target.closest('[data-cable]'), sk = e.target.closest('[data-socket]'), ob = e.target.closest('[data-job][data-i]'), task = id => mc.event.tasks.find(x => x.room === room && x.id === id);
    if (cb) { selCable = +cb.dataset.cable; ping(660); evSig = ''; drawJobs(); return; }
    if (sk) { const t = task(sk.dataset.job); if (!t) return; const m = prog[t.id] = prog[t.id] || [];
      if (selCable < 0) { say('Pick a cable first.'); return; }
      if (+sk.dataset.socket === (t.map ? t.map[selCable] : selCable)) { m[selCable] = 1; ping(880); selCable = -1; if (CABLE.every((c, i) => m[i])) taskDone(t); else { evSig = ''; drawJobs(); } }
      else { ping(196); say(t.secret ? 'Wrong socket. Ask Mission Control for the wiring chart.' : 'Wrong socket. Match the colours.'); if (t.secret) speak('Wrong socket. Ask Mission Control which socket.'); selCable = -1; evSig = ''; drawJobs(); } return; }
    if (ob) { const t = task(ob.dataset.job); if (!t || t.done) return; const n = prog[t.id] || 0;
      if (+ob.dataset.i === t.seq[n]) { prog[t.id] = n + 1; ping(700 + n * 120); if (n + 1 >= t.seq.length) taskDone(t); else { evSig = ''; drawJobs(); } }
      else { prog[t.id] = 0; ping(196); if (t.secret) speak(t.seq.length > 1 ? 'Wrong order. Start again. Ask Mission Control for the order.' : 'Not that one. Ask Mission Control which one.'); say(t.secret ? (t.seq.length > 1 ? 'Wrong order. Start again, and ask Mission Control!' : 'Not that one. Ask Mission Control!') : 'Wrong button. Start the code again.'); evSig = ''; drawJobs(); } }
  }
  let holdPtr = false, holdBtn = null;
  function holdStart(b, byPointer) {
    const t = mc && mc.event && mc.event.tasks.find(x => x.room === room && x.id === b.dataset.hold); if (!t || t.done || holdT) return;
    holdBtn = b; holdPtr = !!byPointer; const t0 = performance.now(); ping(330);      // a mouse hold lasts until the mouse lets go; it used to be cancelled after a moment by the joystick check
    holdT = setInterval(() => { const f = (performance.now() - t0) / (t.secs * 1000); if (!document.body.contains(b)) { holdEnd(); return; }
      b.querySelector('u').style.width = Math.min(100, f * 100) + '%'; if (f >= 1) { holdEnd(); taskDone(t); } }, 50);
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
