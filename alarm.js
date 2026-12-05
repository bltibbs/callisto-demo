/* Callisto One: the emergency alarm. One look and one sound for every screen in the house.
   CallistoAlarm.update(event, redAlert, say)  - call it whenever the mission state arrives.
     event: the server's event object ({id, name, state: 'active'|'won'|'lost', endsAt}) or null
   A new emergency takes over the whole screen for a few seconds (klaxon, red wash, huge words), then stays as red
   warning bars and a pulsing red frame until it is fixed. Flashing stays under 2 per second (safe for photosensitive
   viewers) and is steady, not flashing, when the device asks for reduced motion. It never blocks clicks. */
const CallistoAlarm = (() => {
  let root = null, curId = null, state = '', ac = null, sirenT = 0, bigT = 0, endT = 0;
  const CSS = `
#cal-alarm{position:fixed;inset:0;z-index:9000;pointer-events:none;display:none;font-family:Callisto,Poppins,system-ui,'Segoe UI',sans-serif}
#cal-alarm.on,#cal-alarm.clear{display:block}
#cal-alarm .frame{position:absolute;inset:0;box-shadow:inset 0 0 150px 40px rgba(255,40,30,.75);animation:calpulse 1.1s ease-in-out infinite}
#cal-alarm .bar{position:absolute;left:0;right:0;height:54px;overflow:hidden;color:#fff;font-weight:800;font-size:26px;letter-spacing:.14em;line-height:54px;white-space:nowrap;
  background:repeating-linear-gradient(-45deg,#c81e1e 0 34px,#1a0505 34px 68px);background-size:96.2px 100%;animation:calstripe 1s linear infinite;text-shadow:0 2px 6px #000,0 0 3px #000}
#cal-alarm .bar.t{top:0}#cal-alarm .bar.b{bottom:0}
#cal-alarm .bar span{display:inline-block;padding-left:100%;animation:calmarq 14s linear infinite}
#cal-alarm .big{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:2vh;text-align:center;background:rgba(150,10,10,.82);animation:calwash .7s ease-in-out infinite alternate}
#cal-alarm.big .big{display:flex}
#cal-alarm .big b{font-size:min(13vw,22vh);font-weight:900;letter-spacing:.04em;color:#fff;text-shadow:0 0 40px rgba(0,0,0,.6);line-height:1}
#cal-alarm .big i{font-style:normal;font-size:min(6.5vw,11vh);font-weight:800;color:#ffd9a8;letter-spacing:.05em;line-height:1.05}
#cal-alarm .big u{text-decoration:none;font-size:min(3vw,5vh);font-weight:700;color:#fff;letter-spacing:.2em}
#cal-alarm.clear .frame{box-shadow:inset 0 0 150px 40px rgba(60,220,120,.7);animation:none}
#cal-alarm.clear .bar{background:#1d7a44;animation:none;text-align:center}#cal-alarm.clear .bar span{padding:0;animation:none}
#cal-alarm.lost .frame{box-shadow:inset 0 0 150px 40px rgba(246,136,66,.6)}#cal-alarm.lost .bar{background:#8a4a14}
@keyframes calpulse{0%,100%{opacity:.35}50%{opacity:1}}
@keyframes calwash{from{background:rgba(150,10,10,.86)}to{background:rgba(60,4,4,.78)}}
@keyframes calstripe{to{background-position:96.2px 0}}
@keyframes calmarq{to{transform:translateX(-100%)}}
@media (prefers-reduced-motion:reduce){#cal-alarm .frame,#cal-alarm .big,#cal-alarm .bar,#cal-alarm .bar span{animation:none}#cal-alarm .bar span{padding:0}#cal-alarm .bar{text-align:center}}`;
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function build() {
    if (root) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'cal-alarm'; root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '<div class="frame"></div><div class="bar t"><span></span></div><div class="bar b"><span></span></div><div class="big"><b>EMERGENCY</b><i></i><u>ALL CREW TO YOUR STATIONS</u></div>';
    document.body.appendChild(root);
  }
  function tone(f0, f1, dur, at, type, vol) {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (at || 0);
      o.type = type || 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .2, t + .03); g.gain.setValueAtTime(vol || .2, t + dur - .05); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + .02); } catch (e) {}
  }
  const klaxon = () => { for (let i = 0; i < 6; i++) tone(420, 880, .62, i * .8, 'sawtooth', .22); };       // the rising whoop of a ship's alarm
  const beep = () => { tone(880, 880, .14, 0, 'square', .12); tone(880, 880, .14, .22, 'square', .12); tone(660, 660, .2, .44, 'square', .12); };
  function set(cls) { build(); root.className = cls; state = cls; }
  function update(ev, alert, say) {
    const active = !!(ev && ev.state === 'active') || !!alert, id = ev ? ev.id : alert ? 'alert' : null, name = ev && ev.state === 'active' ? ev.name : alert ? 'RED ALERT' : '';
    if (active) {
      const text = ('⚠ EMERGENCY · ' + name + ' · FOLLOW THE JOBS ON SCREEN · ').repeat(6);
      if (id !== curId || !/\bon\b/.test(state)) {                    // a new emergency: take over the whole screen
        curId = id; clearTimeout(bigT); clearTimeout(endT); set('on big');
        root.querySelector('.big i').textContent = name; for (const s of root.querySelectorAll('.bar span')) s.textContent = text;
        klaxon(); sirenT = Date.now() + 5200;
        if (say) setTimeout(() => say('Emergency! Emergency! ' + name.toLowerCase() + '! All crew to your stations!'), 900);
        bigT = setTimeout(() => { if (/\bon\b/.test(state)) set('on'); }, 5200);
      } else if (Date.now() - sirenT > 4000) { sirenT = Date.now(); beep(); }
    } else if (/\bon\b/.test(state)) {                                 // it just ended
      clearTimeout(bigT); const won = !ev || ev.state === 'won';
      set('clear' + (won ? '' : ' lost'));
      for (const s of root.querySelectorAll('.bar span')) s.textContent = won ? '✔ ALL CLEAR · WELL DONE, CREW' : 'EMERGENCY OVER · THE SHIP IS DAMAGED BUT SAFE';
      if (won) { tone(523, 523, .15, 0, 'sine', .2); tone(659, 659, .15, .16, 'sine', .2); tone(784, 784, .3, .32, 'sine', .2); }
      endT = setTimeout(() => set(''), 6000);
    }
  }
  return { update };
})();
