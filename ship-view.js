/* ============================================================
   CALLISTO ONE · THE VIEW FROM THE SHIP
   What the passengers see out of the window, wherever the ship is:
     pad      on the launch pad, and the climb to space (and the fiery ride back down)
     orbit    circling the Earth by the supply station: the Earth swings in and out of view,
              and the Sun rises and sets behind it once every lap
     callisto circling Callisto, with Jupiter in the sky
     surface  parked on Callisto beside the colony dome
     cruise   deep space between the two worlds
   One lap of the Earth takes 4 minutes here (the real station takes 92).
   ============================================================ */
'use strict';
const ShipView = (() => {
  const { clamp, mix, smooth, n3, TAU } = Planets, RAD = Math.PI / 180;
  const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const norm = v => { const m = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / m, v[1] / m, v[2] / m]; };
  let g, W, H, cx, cy, Rp, ppr, DPR = 1, HW = 0, WIDE = false;      // HW = half the width of the glass, for a round porthole or a wide windshield

  /* ---------- planets: made the first time a view needs them ---------- */
  const balls = {};
  function ball(name, px) {
    px = Math.max(8, Math.round(px));
    let b = balls[name];
    if (!b) { b = balls[name] = { sphere: null, asked: false, px: 0 }; }
    if (!b.asked) { b.asked = true;
      const kind = name === 'earth' ? 'earth' : name === 'jupiter' ? 'gas' : 'rock', tilt = name === 'earth' ? .41 : .05;
      Planets.map(name, t => { if (name === 'earth') Planets.map('clouds', c => { b.tex = t; b.clouds = c; b.kind = kind; b.tilt = tilt; }); else { b.tex = t; b.kind = kind; b.tilt = tilt; } }); }
    if (b.tex && (!b.sphere || Math.abs(b.px - px) > px * .12)) { b.sphere = Planets.Sphere(px, b.tex, b.kind, b.tilt, b.clouds); b.px = px; b.fresh = false; }
    return b.sphere ? b : null;
  }
  /* keep a planet turning: redraw it a little every picture, and start again when a pass is finished */
  function turn(b, rot, rot2, L, ms) {
    const s = b.sphere;
    if (!s.busy) s.begin(rot, rot2, L);
    if (!b.fresh) { while (!s.work(50)); b.fresh = true; return; }          // the very first picture is drawn all at once
    s.work(ms);
  }
  function put(b, x, y, r) { g.drawImage(b.sphere.cv, x - r * b.sphere.D / (2 * b.sphere.R), y - r * b.sphere.D / (2 * b.sphere.R), r * b.sphere.D / b.sphere.R, r * b.sphere.D / b.sphere.R); }

  /* ---------- the sky ---------- */
  let seed = 11; const rnd = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const STARS = Array.from({ length: 2600 }, () => { const band = rnd() < .45, a = rnd() * TAU, m = Math.pow(rnd(), 6);
    return { a, e: band ? Math.sin(a * 1 + 1) * .35 + (rnd() - .5) * .35 : (rnd() - .5) * 1.5, r: .5 + m * 1.6, b: .45 + rnd() * .5 + m * .3, t: rnd(), p: rnd() * 9 }; });
  const MILKY = Array.from({ length: 34 }, (_, i) => { const a = i / 34 * TAU; return { a, e: Math.sin(a + 1) * .35 + (rnd() - .5) * .2, r: .25 + rnd() * .3, c: i % 3 }; });
  function glow(x, y, r0, r1, col, col2) { const q = g.createRadialGradient(x, y, r0, x, y, r1); q.addColorStop(0, col); q.addColorStop(1, col2 || 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r1, 0, TAU); g.fill(); }
  function sky(look, time, dim, lift) {
    g.fillStyle = '#02030a'; g.fillRect(-W, -H, W * 3, H * 3);      // oversized, so a leaning view never shows a bare edge
    const k = 1 - dim * .8, reach = HW * 1.45 / ppr + .1;
    for (const m of MILKY) { const dx = wrap(m.a - look); if (Math.abs(dx) > reach + m.r) continue;
      glow(cx + dx * ppr, cy - (m.e + (lift || 0)) * ppr, 0, m.r * ppr, ['rgba(70,100,190,' + .10 * k + ')', 'rgba(150,60,90,' + .06 * k + ')', 'rgba(190,210,240,' + .05 * k + ')'][m.c]); }
    for (const s of STARS) { const dx = wrap(s.a - look); if (dx > reach || dx < -reach) continue;
      const x = cx + dx * ppr, y = cy - (s.e + (lift || 0)) * ppr, a = s.b * k * (s.r > 1.2 ? .75 + .25 * Math.sin(time * 1.3 + s.p) : 1);
      g.fillStyle = s.t < .12 ? 'rgba(255,214,170,' + a + ')' : s.t < .28 ? 'rgba(180,205,255,' + a + ')' : 'rgba(255,255,255,' + a + ')';
      const r = s.r * Rp / 330; g.beginPath(); g.arc(x, y, Math.max(.7, r), 0, TAU); g.fill(); }
  }
  function sun(x, y, vis, size) {
    if (vis <= 0) return;
    const r = (size || 1) * Rp * .022;
    glow(x, y, 0, Rp * 1.5, 'rgba(255,236,200,' + .22 * vis + ')');
    glow(x, y, 0, Rp * .5, 'rgba(255,244,220,' + .55 * vis + ')');
    g.save(); g.translate(x, y); g.rotate(.35);                                   // a soft four-pointed sparkle, like a bright light seen through thick glass
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); const len = Rp * (i % 2 ? .1 : .16) * (size || 1), q = g.createLinearGradient(0, 0, len, 0); q.addColorStop(0, 'rgba(255,248,230,' + .4 * vis + ')'); q.addColorStop(1, 'rgba(255,248,230,0)');
      g.fillStyle = q; g.beginPath(); g.moveTo(0, -r * .7); g.lineTo(len, 0); g.lineTo(0, r * .7); g.closePath(); g.fill(); }
    g.restore();
    glow(x, y, r * .6, r * 4, 'rgba(255,255,255,' + vis + ')'); g.fillStyle = 'rgba(255,255,250,' + vis + ')'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    // (no glass reflections: they looked like glitches floating in the sky)
  }
  /* the thin bright line of air you see when the Sun is just behind the edge of the Earth */
  function dawn(xe, ye, Re, xs, ys) {
    const d = Math.hypot(xs - xe, ys - ye) - Re, near = Math.exp(-Math.pow((d + Re * .02) / (Re * .16), 2));
    if (near < .03) return 0;
    const a = Math.atan2(ys - ye, xs - xe);
    g.save(); g.lineCap = 'round'; g.shadowBlur = Rp * .05;
    for (const [span, lw, col] of [[1.0, .012, '80,150,255'], [.6, .01, '255,150,70'], [.3, .008, '255,225,170'], [.13, .006, '255,255,245']]) {
      g.shadowColor = 'rgb(' + col + ')'; g.strokeStyle = 'rgba(' + col + ',' + near * .9 + ')'; g.lineWidth = Rp * lw; g.beginPath(); g.arc(xe, ye, Re + Rp * .003, a - span * near, a + span * near); g.stroke(); }
    g.restore(); return near;
  }
  function stationArt(x, y, s, lit, time) {
    g.save(); g.translate(x, y); g.rotate(Math.sin(time * .05) * .25 - .2); g.scale(s, s);
    const metal = lit > .3 ? '#e9ecf2' : '#59607a', dark = lit > .3 ? '#9aa1b3' : '#2c3147', panel = lit > .3 ? '#2f55ad' : '#162447', line = lit > .3 ? '#9bb8f5' : '#33467e';
    g.fillStyle = dark; g.fillRect(-150, -3, 300, 6);
    for (const sx of [-150, -112, 82, 120]) for (const sy of [-64, 10]) { g.fillStyle = panel; g.fillRect(sx, sy, 30, 54); g.strokeStyle = line; g.lineWidth = 1;
      for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(sx, sy + i * 9); g.lineTo(sx + 30, sy + i * 9); g.stroke(); } g.beginPath(); g.moveTo(sx + 15, sy); g.lineTo(sx + 15, sy + 54); g.stroke(); }
    g.fillStyle = metal; g.beginPath(); g.roundRect(-46, -15, 92, 30, 13); g.fill();
    g.beginPath(); g.roundRect(-13, -62, 26, 50, 10); g.fill(); g.beginPath(); g.roundRect(-11, 12, 22, 40, 9); g.fill();
    g.fillStyle = dark; g.fillRect(-46, -3, 92, 2); g.fillRect(-2, -62, 2, 50);
    g.fillStyle = '#F68842'; g.fillRect(-7, 50, 14, 5);
    g.fillStyle = lit > .3 ? '#1b2a52' : '#ffd98a'; for (const wx of [-30, -14, 14, 30]) { g.beginPath(); g.arc(wx, 6, 3.2, 0, TAU); g.fill(); }
    if (Math.floor(time * 1.2) % 2) { g.fillStyle = '#ff5b4d'; g.beginPath(); g.arc(0, -66, 2.6, 0, TAU); g.fill(); }
    g.restore();
  }

  /* the Callisto One transfer ship, seen from below as you come up to dock: white hull, orange stripe, lit windows, the docking port underneath */
  function motherArt(x, y, s, lit, time) {
    g.save(); g.translate(x, y); g.scale(s, s);
    const hull = g.createLinearGradient(0, -60, 0, 60); hull.addColorStop(0, lit ? '#b9b49a' : '#5a5a52'); hull.addColorStop(.45, lit ? '#F7F4D1' : '#8a8770'); hull.addColorStop(.85, lit ? '#fffdf0' : '#9c9a86'); hull.addColorStop(1, lit ? '#c9c4a8' : '#5f5d50');
    g.fillStyle = '#3a3f4d'; for (const yy of [-28, 0, 28]) { g.beginPath(); g.moveTo(-216, yy - 10); g.lineTo(-262, yy - 16); g.lineTo(-262, yy + 16); g.lineTo(-216, yy + 10); g.closePath(); g.fill(); }      // engine bells at the back
    g.fillStyle = hull; g.beginPath(); g.roundRect(-220, -60, 440, 120, [20, 60, 60, 20]); g.fill();
    g.fillStyle = '#F68842'; g.fillRect(-216, -38, 412, 10); g.fillStyle = '#3658A8'; g.fillRect(-216, -24, 408, 4);
    for (let wx = -168; wx <= 120; wx += 36) { g.fillStyle = '#3658A8'; g.beginPath(); g.arc(wx, 2, 9, 0, TAU); g.fill(); g.fillStyle = lit ? '#BDD8EE' : '#ffd98a'; g.beginPath(); g.arc(wx, 2, 7, 0, TAU); g.fill(); }
    g.fillStyle = '#3658A8'; g.beginPath(); g.ellipse(180, 0, 20, 14, 0, 0, TAU); g.fill(); g.fillStyle = '#BDD8EE'; g.beginPath(); g.ellipse(182, -2, 16, 10, 0, 0, TAU); g.fill();
    g.fillStyle = lit ? '#3658A8' : '#8fa3d8'; g.font = '800 26px Callisto,Poppins,system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('CALLISTO ONE', -20, 46);
    g.fillStyle = '#9aa1b3'; g.fillRect(-80, -78, 6, 20); g.beginPath(); g.ellipse(-77, -80, 20, 6, 0, 0, TAU); g.fill();          // the radio dish on top
    g.fillStyle = '#c9cedb'; g.fillRect(-16, 58, 32, 16);                                                                               // the docking port underneath, blinking green
    g.fillStyle = Math.floor(time * 10) % 2 ? '#6fdc8c' : '#2c6b41'; g.fillRect(-16, 72, 32, 6);
    g.restore();
  }

  /* ---------- circling a world: Earth with the station, or Callisto with Jupiter in the sky ---------- */
  function orbit(time, o) {
    const lap = TAU * time / o.period, toBody = lap + Math.PI;                 // which way the world is, as we go round it
    /* The ship turns slowly as it goes round, so the world drifts out of the window and back twice a lap.
       The turn is timed so that the edge of the world is in view just as the Sun slips behind it and when it comes out again. */
    const sl = Math.sin(lap), sway = o.sway * sl * sl * sl * (o.dockD != null ? .35 : 1);
    const look = toBody + sway + (o.turn || 0), Re = o.size * ppr * (o.zoom || 1);
    const xe = cx - sway * ppr, ye = cy + Re * (o.below == null ? .42 : o.below);
    const sunA = wrap(0 - look), xs = cx + sunA * ppr, ys = cy - .1 * ppr;
    const alpha = wrap(0 - toBody), L = norm([Math.sin(alpha), -.28, -Math.cos(alpha)]);
    const inView = Math.abs(sunA) * ppr < HW * 1.2;
    const hid = clamp((Math.hypot(xs - xe, ys - ye) - Re) / (Rp * .03) + .5, 0, 1), vis = inView ? hid : 0;
    sky(look, time, vis * .85);
    if (o.jupiter) { const ja = wrap(2.3 - look), jb = ball('jupiter', Math.min(300, .16 * ppr * DPR));
      if (jb && Math.abs(ja) * ppr < HW * 1.6) { const a2 = wrap(0 - 2.3); turn(jb, -time * .05, 0, norm([Math.sin(a2), -.2, -Math.cos(a2)]), 1.5); put(jb, cx + ja * ppr, cy - .17 * ppr, .16 * ppr); } }
    sun(xs, ys, vis, o.sunSize);
    const b = ball(o.body, Math.min(o.cap || 600, o.size * ppr * DPR));
    if (b) {
      turn(b, lap * 1.0 + time * .004, lap * 1.03 + time * .006, L, 4);
      if (o.air) glow(xe + L[0] * Re * .02, ye + L[1] * Re * .02, Re * .97, Re * 1.06, 'rgba(90,160,255,' + (.16 + .3 * clamp(L[2] + .6, 0, 1)) + ')');
      put(b, xe, ye, Re);
      if (o.air && inView) dawn(xe, ye, Re, xs, ys);
    }
    if (o.station) { const lit = clamp(Math.hypot(xs - xe, ys - ye) / Re - .9, 0, 1) > 0 ? 1 : 0;
      if (o.dockD != null) {                                                    // flying up to dock: the station sits dead ahead and grows as you close in
        if (o.rel != null && Math.abs(o.rel) * ppr > HW * 1.3) {} else { const k2 = clamp(300 / (o.dockD + 45), .45, 5), dx0 = o.rel != null ? o.rel * ppr : WIDE ? -HW * .25 : 0; g.save(); g.translate(dx0, 0); (o.target === 'mother' ? motherArt : stationArt)(cx + Math.sin(time * .3) * Rp * .01, cy - Rp * .06, Rp / 620 * k2, lit, time * .2);
        g.strokeStyle = 'rgba(111,220,140,.85)'; g.lineWidth = Rp * .005; const r = Rp * .05; g.beginPath(); g.arc(cx, cy - Rp * .06, r, 0, TAU); g.moveTo(cx - r * 2, cy - Rp * .06); g.lineTo(cx - r * .5, cy - Rp * .06); g.moveTo(cx + r * .5, cy - Rp * .06); g.lineTo(cx + r * 2, cy - Rp * .06); g.stroke(); g.restore(); }      // in the cockpit the station sits where it really is
      } else stationArt(cx + Rp * (.26 + .05 * Math.sin(time * .07)) - sway * ppr * .45, cy - Rp * (.2 + .04 * Math.cos(time * .05)), Rp / 620 * (o.stationScale || 1), lit, time); }
    if (vis > 0) { g.fillStyle = 'rgba(255,238,205,' + .05 * vis + ')'; g.fillRect(-W, -H, W * 3, H * 3); }
  }

  /* ---------- low over the ground: a flat plane in perspective, seen from hc metres up ----------
     Used close to the ground: lifting off Earth, landing back on it, and coming down to Callisto (or leaving it).
     Rows of ground are placed at real distances, so the ground really does fall away as the ship climbs.
     gx slides the ground sideways when the ship drifts left or right. */
  const CRATERS = Array.from({ length: 140 }, () => ({ x: (rnd() - .5) * 9000, z: 30 + Math.pow(rnd(), 1.6) * 9000, r: 8 + Math.pow(rnd(), 3) * 260 }));
  const CRATER_ORDER = CRATERS.slice().sort((p, q) => q.z - p.z);
  const FIELDS = ['#5a7d40', '#64843f', '#6f8848', '#56763b', '#7a8650', '#5f7f45', '#748a4e', '#8b8a5a'];
  function ground(time, hc, hz, alpha, kind, gx) {
    if (alpha <= 0) return;
    hc = Math.max(1.2, hc); gx = gx || 0;
    const f = Rp * 1.25, bot = H + 4, moon = kind === 'callisto';
    g.save(); g.globalAlpha = alpha;
    const base = g.createLinearGradient(0, hz, 0, bot);
    if (moon) { base.addColorStop(0, '#3c3834'); base.addColorStop(.25, '#5a534c'); base.addColorStop(1, '#6e665d'); }
    else { base.addColorStop(0, '#9db4c4'); base.addColorStop(.06, '#6f8a6a'); base.addColorStop(.3, '#5b7a42'); base.addColorStop(1, '#4b6a34'); }
    g.fillStyle = base; g.fillRect(-W, hz, W * 3, bot - hz + H);
    if (!moon) {                                                    // farm fields and roads, in rows that crowd toward the horizon
      const fw = 260, cols = 34, sh = Math.floor(gx / fw), off = gx - sh * fw;
      for (let i = 0; i < 46; i++) {
        const z0 = 40 * Math.pow(1.17, i), z1 = z0 * 1.17, y0 = hz + f * hc / z1, y1 = hz + f * hc / z0;
        if (y1 - y0 < .6) break; if (y0 > bot) continue;
        const ri = n3(i, 17, 3) * fw;                                       // each row of fields is shifted, so they make a patchwork, not a chessboard
        for (let j = -cols; j <= cols; j++) {
          const X0 = j * fw - off - ri, X1 = X0 + fw;
          const xa0 = cx + f * X0 / z0, xa1 = cx + f * X1 / z0, xb0 = cx + f * X0 / z1, xb1 = cx + f * X1 / z1;
          if (Math.max(xa0, xb0) > W + 20 || Math.min(xa1, xb1) < -20) continue;
          const jj = j + sh; g.fillStyle = FIELDS[(Math.abs(jj * 7 + i * 13) + (Math.abs(jj * i) & 3)) % FIELDS.length];
          g.beginPath(); g.moveTo(xa0, y1 + .5); g.lineTo(xa1 + .5, y1 + .5); g.lineTo(xb1 + .5, y0); g.lineTo(xb0, y0); g.closePath(); g.fill();
        }
      }
      g.strokeStyle = 'rgba(205,200,180,.45)'; g.lineWidth = Math.max(.6, Rp * .002); g.beginPath();     // two long roads running out to the horizon
      for (const X of [-380 - gx, 900 - gx]) { g.moveTo(cx + f * X / 40, hz + f * hc / 40); g.lineTo(cx, hz); }
      g.stroke();
      g.fillStyle = 'rgba(70,95,120,.55)';                                                                  // far hills on the horizon
      g.beginPath(); g.moveTo(-W, hz); for (let x = -W; x <= 2 * W; x += W / 60) g.lineTo(x, hz - Rp * .02 * (.4 + Planets.fbm(x / W * 5 + 3, 4, 1, 3))); g.lineTo(2 * W, hz); g.closePath(); g.fill();
    } else {                                                        // the moon: grey dust and craters of every size, nearest drawn last
      for (const c of CRATER_ORDER) {
        const z = c.z, x = cx + f * ((((c.x - gx + 4500) % 9000) + 9000) % 9000 - 4500) / z, y = hz + f * hc / z, rx = f * c.r / z, ry = Math.max(.4, rx * Math.min(1, hc / z) * .9 + rx * .04);
        if (y > bot + ry || x < -rx - W * .2 || x > W * 1.2 + rx || rx < .5) continue;
        g.fillStyle = 'rgba(22,20,18,.5)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(225,212,192,.5)'; g.lineWidth = Math.max(.6, Math.min(rx, ry * 3) * .09); g.beginPath(); g.ellipse(x, y, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      }
      if (hc < 30) { const dust = 1 - hc / 30;                                                              // the engine blows dust off the ground just before touchdown
        for (let i = 0; i < 30; i++) { const t = (time * (.6 + n3(i, 1, 1)) + n3(i, 2, 2)) % 1, sd = n3(i, 3, 3) < .5 ? -1 : 1;
          glow(cx + sd * (Rp * .1 + t * HW * 1.1), H - Rp * (.02 + n3(i, 4, 4) * .12), 0, Rp * (.06 + t * .12), 'rgba(170,160,145,' + .35 * dust * (1 - t) + ')'); } }
    }
    const hzG = g.createLinearGradient(0, hz - Rp * .03, 0, hz + Rp * .06);                              // haze where the ground meets the sky
    hzG.addColorStop(0, moon ? 'rgba(0,0,0,0)' : 'rgba(170,205,235,0)'); hzG.addColorStop(.35, moon ? 'rgba(90,85,80,.25)' : 'rgba(185,212,235,.75)'); hzG.addColorStop(1, moon ? 'rgba(0,0,0,0)' : 'rgba(185,212,235,0)');
    g.fillStyle = hzG; g.fillRect(-W, hz - Rp * .03, W * 3, Rp * .09);
    g.restore();
  }
  /* the cloud deck 2 km up: above the window on the pad, rushing past on the way through, then spread out below */
  const CLOUDS = Array.from({ length: 70 }, () => ({ x: (rnd() - .5) * 30000, z: 400 + Math.pow(rnd(), 1.3) * 24000, w: 300 + rnd() * 1400 }));
  const CLOUD_ORDER = CLOUDS.slice().sort((p, q) => q.z - p.z);
  function clouds(hc, hz, alpha, time) {
    if (alpha <= 0) return;
    const f = Rp * 1.25, DECK = 2000, dh = hc - DECK;
    g.save(); g.globalAlpha = alpha;
    for (const c of CLOUD_ORDER) {
      const x = cx + f * (c.x + time * 4) / c.z, y = hz + f * dh / c.z, rx = f * c.w / c.z, ry = Math.max(rx * .12, rx * Math.min(1, Math.abs(dh) / c.z) * .8);
      if (x < -rx || x > W + rx || y < -ry || y > H + ry) continue;
      g.save(); g.translate(x, y); g.scale(1, clamp(ry / rx, .18, 1));           // a soft heap of puffs, squashed flat by distance
      for (let k = 0; k < 5; k++) { const ox = (k - 2) * rx * .32 + (n3(k, c.z, 1) - .5) * rx * .2, oy = -Math.sin(k / 4 * Math.PI) * rx * .18;
        glow(ox, oy, 0, Math.max(1.5, rx * (.42 + .12 * Math.sin(k * 2.1 + c.w))), 'rgba(255,255,255,' + (dh > 0 ? .55 : .5) + ')'); }
      g.restore();
    }
    const inside = Math.exp(-Math.pow(dh / 220, 2));                                                     // flying through the deck: white all round
    if (inside > .02) { g.fillStyle = 'rgba(240,244,250,' + inside * .85 + ')'; g.fillRect(-W, -H, W * 3, H * 3); }
    g.restore();
  }

  /* ---------- the launch pad, the climb to space, and the ride back down ---------- */
  const PUFFS = Array.from({ length: 16 }, (_, i) => ({ x: rnd(), y: rnd(), s: .5 + rnd(), d: .4 + rnd() * .6 }));
  function climb(time, a, v, alt, gx) {
    const real = alt != null;      // the cockpit and window know the real height; older callers only know a
    a = clamp(a, 0, 1);
    const top = [mix(38, 2, smooth(0, .8, a)), mix(104, 3, smooth(0, .8, a)), mix(196, 10, smooth(0, .85, a))], low = [mix(150, 4, smooth(.1, 1, a)), mix(200, 14, smooth(.1, 1, a)), mix(240, 40, smooth(.15, 1, a))];
    const sk = g.createLinearGradient(0, cy - Rp, 0, cy + Rp); sk.addColorStop(0, 'rgb(' + top.map(Math.round) + ')'); sk.addColorStop(1, 'rgb(' + low.map(Math.round) + ')'); g.fillStyle = sk; g.fillRect(-W, -H, W * 3, H * 3);
    const dark = smooth(.45, .9, a);
    if (dark > 0) { g.save(); g.globalAlpha = dark; for (const s of STARS) { const dx = wrap(s.a - 1); if (Math.abs(dx) * ppr > HW * 1.1) continue; g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + dx * ppr, cy - s.e * ppr, Math.max(.6, s.r * Rp / 500), 0, TAU); g.fill(); } g.restore(); }
    sun(cx + Rp * .5, cy - Rp * .5, 1, 1.3 + (1 - a) * .8);
    /* the ground falls away and bends into a curve */
    const Rh = Rp * mix(40, 2.6, Math.pow(a, .6)), top0 = cy + Rp * mix(.34, .46, a), yc = top0 + Rh;
    const air = g.createRadialGradient(cx, yc, Rh, cx, yc, Rh + Rp * mix(.5, .09, a)); air.addColorStop(0, 'rgba(150,205,255,' + mix(.9, .75, a) + ')'); air.addColorStop(1, 'rgba(150,205,255,0)');
    g.fillStyle = air; g.beginPath(); g.arc(cx, yc, Rh + Rp * .5, 0, TAU); g.fill();
    const sea = g.createLinearGradient(0, top0, 0, cy + Rp); sea.addColorStop(0, a < .3 ? '#3f8fce' : '#2a73c4'); sea.addColorStop(.25, '#1c5cab'); sea.addColorStop(1, '#0a2f66');
    g.fillStyle = sea; g.beginPath(); g.arc(cx, yc, Rh, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(cx, yc, Rh, 0, TAU); g.clip();                                           // cloud decks far below
    for (let i = 0; i < 40; i++) { const u = n3(i * 7.3, 1, 2), w = n3(i * 3.1, 5, 9), x = cx + (u - .5) * HW * 2.6 + Math.sin(time * .02 + i) * 6, y = top0 + Rp * (.03 + w * w * .55) * mix(1, .8, a);
      g.fillStyle = 'rgba(255,255,255,' + mix(.5, .34, a) * (.4 + n3(i, 3, 3) * .6) + ')'; g.beginPath(); g.ellipse(x, y, Rp * (.06 + u * .16) * mix(1.4, .6, a), Rp * (.008 + w * .02) * mix(1.6, .6, a), 0, 0, TAU); g.fill(); }
    g.restore();
    /* clouds rushing past the window on the way up or down */
    const through = real ? 0 : 1 - smooth(.02, .22, a);
    if (through > 0 && a > .002) for (const p of PUFFS) { const y = cy - Rp * 1.3 + ((p.y + a * 26 * p.d * (v < 0 ? -1 : 1)) % 1 + 1) % 1 * Rp * 2.6, x = cx + (p.x - .5) * HW * 2.2;
      glow(x, y, 0, Rp * .5 * p.s, 'rgba(255,255,255,' + .5 * through + ')'); }
    if (real) {      // near the ground: fields, roads and the cloud deck, at their true distances; they fade into the curved Earth higher up
      const ga = 1 - smooth(.09, .24, a), hz = cy + Rp * mix(.08, .37, smooth(0, .24, a));
      ground(time, 25 + alt, hz, ga, 'earth', gx); clouds(25 + alt, hz, Math.min(1, ga * 1.5), time);
    }
    const dyT = real ? Rp * 1.25 * alt / 45 : (a < .004 ? 0 : 1e9);
    if (dyT < Rp * 2.4) { g.save(); g.translate(0, dyT);                                                    // the tower beside the window, dropping away as the ship rises
      for (const p of PUFFS.slice(0, 7)) glow(cx + (((p.x + time * .004 * p.d) % 1) - .5) * HW * 2.4, cy - Rp * (.1 + p.y * .6), 0, Rp * .28 * p.s, 'rgba(255,255,255,.75)');
      g.strokeStyle = '#3b4252'; g.fillStyle = '#2c3240'; const tx = cx - Rp * .72, tw = Rp * .2; g.fillRect(tx, cy - Rp, Rp * .03, Rp * 2); g.fillRect(tx + tw, cy - Rp, Rp * .03, Rp * 2);
      g.lineWidth = Rp * .012; for (let i = -8; i < 8; i++) { const y = cy + i * Rp * .13; g.beginPath(); g.moveTo(tx, y); g.lineTo(tx + tw, y + Rp * .13); g.moveTo(tx + tw, y); g.lineTo(tx, y + Rp * .13); g.moveTo(tx, y); g.lineTo(tx + tw, y); g.stroke(); }
      g.fillStyle = '#F68842'; g.fillRect(tx + tw, cy - Rp * .05, Rp * .5, Rp * .035); g.fillStyle = '#3b4252'; g.fillRect(tx + tw, cy - Rp * .015, Rp * .5, Rp * .012);
      g.restore();
    }
  }
  function fire(time, a) {                                             // the glow of air heating up around the ship on the way home
    const heat = Math.exp(-Math.pow((a - .55) / .2, 2)); if (heat < .03) return;
    const q = g.createRadialGradient(cx, cy, Rp * .25, cx, cy, Rp * 1.05); q.addColorStop(0, 'rgba(255,170,90,0)'); q.addColorStop(.7, 'rgba(255,120,60,' + .5 * heat + ')'); q.addColorStop(1, 'rgba(255,90,140,' + .85 * heat + ')');
    g.fillStyle = q; g.fillRect(-W, -H, W * 3, H * 3);
    g.strokeStyle = 'rgba(255,220,170,' + .5 * heat + ')'; g.lineWidth = Rp * .006; g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const an = n3(i, 1, 1) * TAU, t = (time * (1.2 + n3(i, 2, 2)) + n3(i, 3, 3)) % 1, r0 = Rp * (.35 + t * .6); g.beginPath(); g.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0); g.lineTo(cx + Math.cos(an) * (r0 + Rp * .12), cy + Math.sin(an) * (r0 + Rp * .12)); g.stroke(); }
  }

  /* ---------- parked on Callisto ---------- */
  let pan = 0;
  function ridge(base, amp, f, off, col, edge) {
    g.beginPath(); g.moveTo(cx - Rp * 1.1, cy + Rp * 1.2);
    for (let x = -1.1; x <= 1.11; x += .02) { const u = x * f + off; g.lineTo(cx + x * Rp, cy + Rp * (base - amp * (Planets.fbm(u, f * 3.7, 1, 4) - .35) * 2)); }
    g.lineTo(cx + Rp * 1.1, cy + Rp * 1.2); g.closePath(); g.fillStyle = col; g.fill();
    if (edge) { g.strokeStyle = edge; g.lineWidth = Rp * .004; g.beginPath(); for (let x = -1.1; x <= 1.11; x += .02) { const u = x * f + off, y = cy + Rp * (base - amp * (Planets.fbm(u, f * 3.7, 1, 4) - .35) * 2); if (x === -1.1) g.moveTo(cx + x * Rp, y); else g.lineTo(cx + x * Rp, y); } g.stroke(); }
  }
  function surface(time, speed, dt) {
    pan += speed * dt * .004;
    sky(1.9 + pan * .02, time, .15, -.25);
    const jb = ball('jupiter', Math.min(420, Rp * .34 * DPR)), Ls = norm([-.8, -.22, .5]);
    if (jb) { turn(jb, -time * .06, 0, Ls, 3); glow(cx + Rp * .34, cy - Rp * .4, Rp * .3, Rp * .5, 'rgba(246,190,140,.10)'); put(jb, cx + Rp * .34, cy - Rp * .4, Rp * .34); }
    sun(cx - Rp * .62, cy - Rp * .28, 1, .55);
    ridge(.2, .1, .8, 3 + pan * .15, g.createLinearGradient(0, cy, 0, cy + Rp * .5) && '#4c4640', 'rgba(205,190,170,.5)');
    ridge(.3, .09, 1.5, 8 + pan * .35, '#3d3833', 'rgba(190,175,158,.4)');
    /* the colony dome, far across the plain */
    const dx = cx - Rp * (.2 + ((pan * .35) % 3)), dy = cy + Rp * .36, dr = Rp * .11;
    glow(dx, dy, 0, dr * 2.4, 'rgba(255,200,120,.16)');
    g.save(); g.beginPath(); g.rect(dx - dr * 1.2, dy - dr * 1.2, dr * 2.4, dr * 1.2); g.clip();
    const dg = g.createRadialGradient(dx, dy, dr * .1, dx, dy, dr); dg.addColorStop(0, 'rgba(255,214,150,.95)'); dg.addColorStop(1, 'rgba(120,150,200,.55)'); g.fillStyle = dg; g.beginPath(); g.arc(dx, dy, dr, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(20,26,51,.75)'; g.lineWidth = Rp * .003;
    for (let i = 0; i <= 6; i++) { const a0 = Math.PI + i * Math.PI / 6; g.beginPath(); g.moveTo(dx, dy - dr); g.quadraticCurveTo(dx + Math.cos(a0) * dr * .9, dy - dr * .5, dx + Math.cos(a0) * dr, dy); g.stroke(); }
    for (const k of [.38, .72]) { g.beginPath(); g.ellipse(dx, dy, dr * Math.sqrt(1 - k * k), dr * k, 0, Math.PI, TAU); g.stroke(); }
    g.restore();
    g.strokeStyle = '#8f98ad'; g.lineWidth = Rp * .004; g.beginPath(); g.moveTo(dx + dr * 1.4, dy); g.lineTo(dx + dr * 1.4, dy - dr * .9); g.stroke();
    if (Math.floor(time * 1.5) % 2) { g.fillStyle = '#ff5b4d'; g.beginPath(); g.arc(dx + dr * 1.4, dy - dr * .9, Rp * .006, 0, TAU); g.fill(); }
    /* the near ground, lit low from the left, with craters and glints of ice */
    const gr = g.createLinearGradient(0, cy + Rp * .36, 0, cy + Rp); gr.addColorStop(0, '#5a524b'); gr.addColorStop(1, '#2a2623');
    ridge(.42, .035, 2.6, 20 + pan, gr, 'rgba(225,210,190,.55)');
    for (let i = 0; i < 9; i++) { const u = ((n3(i, 7, 1) * 3 - pan * (.5 + i * .07)) % 2.4 + 2.4) % 2.4 - 1.2, d = .5 + n3(i, 8, 2) * .48, x = cx + u * Rp, y = cy + Rp * d, r = Rp * (.03 + n3(i, 9, 3) * .09) * (d * 1.5);
      g.fillStyle = 'rgba(20,18,16,.55)'; g.beginPath(); g.ellipse(x, y, r, r * .26, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(230,215,195,.5)'; g.lineWidth = Rp * .004; g.beginPath(); g.ellipse(x, y, r, r * .26, 0, -.3, Math.PI * .75); g.stroke(); }
    for (let i = 0; i < 40; i++) { const u = ((n3(i, 4, 4) * 3 - pan * .8) % 2.4 + 2.4) % 2.4 - 1.2, d = .46 + n3(i, 5, 5) * .5, tw = Math.pow(Math.max(0, Math.sin(time * (1 + n3(i, 6, 6) * 2) + i)), 6);
      g.fillStyle = 'rgba(210,235,255,' + (.25 + .75 * tw) + ')'; g.beginPath(); g.arc(cx + u * Rp, cy + Rp * d, Rp * .003 * (1 + tw), 0, TAU); g.fill(); }
  }

  /* ---------- deep space between Earth and Jupiter ---------- */
  function cruise(time) {
    const look = 1.2 + Math.sin(time * .02) * .5 + time * .004;
    const sa = wrap(0 - look), vis = Math.abs(sa) * ppr < HW * 1.2 ? 1 : 0;
    sky(look, time, vis * .5);
    sun(cx + sa * ppr, cy - .1 * ppr, vis, .6);
    const ja = wrap(2.3 - look), jb = ball('jupiter', Math.min(200, .07 * ppr * DPR));
    if (jb && Math.abs(ja) * ppr < HW * 1.3) { const a2 = wrap(0 - 2.3); turn(jb, -time * .05, 0, norm([Math.sin(a2), -.2, -Math.cos(a2)]), 1.5); put(jb, cx + ja * ppr, cy + .1 * ppr, .07 * ppr); }
    const ea = wrap(.5 - look); if (Math.abs(ea) * ppr < HW) { glow(cx + ea * ppr, cy + .2 * ppr, 0, Rp * .03, 'rgba(120,180,255,.8)'); g.fillStyle = '#cfe4ff'; g.beginPath(); g.arc(cx + ea * ppr, cy + .2 * ppr, Rp * .005, 0, TAU); g.fill(); }
  }

  /* our own ship, as seen by a camera bolted to its side: used on the Mission Control screen */
  function hull(time, lit) {
    const u = Math.min(W, H) / 560, y0 = cy + H * .09;
    const hg = g.createLinearGradient(0, y0 - 40 * u, 0, y0 + 50 * u); hg.addColorStop(0, lit ? '#eef0f4' : '#6a7186'); hg.addColorStop(.5, lit ? '#b9bfcc' : '#474d61'); hg.addColorStop(1, lit ? '#5d6478' : '#22263a');
    g.fillStyle = lit ? '#2f55ad' : '#162447'; g.strokeStyle = lit ? '#9bb8f5' : '#33467e'; g.lineWidth = 2 * u;              // solar panel hanging below
    g.beginPath(); g.moveTo(120 * u, y0 + 44 * u); g.lineTo(60 * u, y0 + 170 * u); g.lineTo(210 * u, y0 + 170 * u); g.lineTo(225 * u, y0 + 44 * u); g.closePath(); g.fill(); g.stroke();
    for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(lerp2(120, 60, i / 5) * u, y0 + (44 + 126 * i / 5) * u); g.lineTo(lerp2(225, 210, i / 5) * u, y0 + (44 + 126 * i / 5) * u); g.stroke(); }
    g.fillStyle = hg; g.beginPath(); g.moveTo(-20, y0 - 22 * u); g.lineTo(400 * u, y0 - 46 * u); g.quadraticCurveTo(520 * u, y0 - 50 * u, 580 * u, y0); g.quadraticCurveTo(520 * u, y0 + 50 * u, 400 * u, y0 + 46 * u); g.lineTo(-20, y0 + 60 * u); g.closePath(); g.fill();
    g.fillStyle = '#F68842'; g.fillRect(70 * u, y0 - 24 * u, 150 * u, 10 * u);
    g.fillStyle = lit ? '#1b2a52' : '#ffd98a'; for (const wx of [250, 300, 350]) { g.beginPath(); g.arc(wx * u, y0 - 2 * u, 9 * u, 0, TAU); g.fill(); }
    g.fillStyle = lit ? '#3658A8' : '#8fa3d8'; g.font = '800 ' + 22 * u + 'px Callisto,Poppins,system-ui,sans-serif'; g.textAlign = 'left'; try { g.letterSpacing = 2 * u + 'px'; } catch (e) {} g.fillText('CALLISTO ONE', 78 * u, y0 + 30 * u); try { g.letterSpacing = '0px'; } catch (e) {}
    if (Math.floor(time * 1.3) % 2) { g.fillStyle = '#ff5b4d'; g.beginPath(); g.arc(584 * u, y0, 4 * u, 0, TAU); g.fill(); }
  }
  const lerp2 = (a, b, t) => a + (b - a) * t;

  /* draw the window. view = { scene, a, speed, v, station, shake, wide, cam, dockD } */

  function draw(ctx, w, h, dpr, time, dt, view) {
    g = ctx; W = w; H = h; DPR = dpr || 1; cx = W / 2; cy = H / 2; WIDE = !!(view.wide || view.cam);
    Rp = Math.min(W, H) * (WIDE ? .75 : .455); ppr = 2 * Rp / (75 * RAD); HW = WIDE ? W / 2 : Rp;      // a porthole, or a wide windshield / camera picture
    const sh = (view.shake || 0) * Rp * .006;
    g.save(); if (sh) g.translate((n3(time * 31, 1, 1) - .5) * sh, (n3(time * 29, 2, 2) - .5) * sh);
    if (view.roll) { g.translate(cx, cy); g.rotate(view.roll); g.scale(1.25, 1.25); g.translate(-cx, -cy); }      // the horizon leans when the ship leans
    const s = view.scene;
    if (s === 'pad') { climb(time, view.a || 0, view.v || 1, view.alt, view.gx); if (view.entry) fire(time, view.a || 0); }
    else if (s === 'orbit') orbit(time, { body: 'earth', size: (WIDE ? 31 : 44) * RAD, period: 240, sway: WIDE ? 2.2 : 1.75, below: WIDE ? .74 : .5, air: true, station: view.station && !view.cam, dockD: view.dockD, rel: view.rel, turn: view.turn, stationScale: view.stationScale, cap: 620 });
    else if (s === 'callisto') {
      const a = view.a == null ? 1 : clamp(view.a, 0, 1), low = view.alt != null && a < .62;
      /* high up: the ball of the moon swells and sinks lower in the window as the ship comes down (or the other way, leaving) */
      const near = view.alt != null ? smooth(1, .6, a) : clamp(1 - a, 0, 1);
      orbit(time, { body: 'callisto', size: (WIDE ? 32 : 46) * RAD, period: 300, station: view.dockD != null, target: 'mother', dockD: view.dockD, rel: view.rel, turn: view.turn, sway: mix(1.75, view.alt != null ? 0 : .2, near), zoom: view.alt != null ? mix(1, 2.93, near) : 1 + near * 2.2,
        below: low && a < .55 ? 60 : view.alt != null ? mix(.42, 1.12, near) : mix(.42, .9, near), jupiter: true, sunSize: .55, cap: 620 });
      if (low) {      /* low down: the curve of the horizon flattens out and the horizon rises toward eye level as the ground rushes up */
        const k = a / .6, hz = cy + Rp * mix(.02, .3, k), Rh = Rp * mix(60, 2.5, Math.pow(k, .7));
        g.save(); g.beginPath(); g.arc(cx, hz + Rh, Rh, 0, TAU); g.clip();
        ground(time, view.alt, hz, 1 - smooth(.55, .62, a), 'callisto', view.gx); g.restore(); } }
    else if (s === 'surface') surface(time, view.speed || 0, dt || 0);
    else cruise(time);
    if (view.cam) { if (s === 'orbit') stationArt(cx + Rp * .5, cy - Rp * .3, Rp / 900, 1, time); hull(time, s !== 'cruise' || true); }
    g.restore();
  }
  return { draw };
})();
