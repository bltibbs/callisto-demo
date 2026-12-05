/* Callisto One: the rocket on the launch pad at dawn, seen from Mission Control.
   PadView.draw(ctx, W, H, time, {x: where the rocket stands (0..1 across), dim: darken the middle for text}) */
const PadView = (() => {
  const TAU = Math.PI * 2;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const STARS = Array.from({ length: 150 }, () => ({ x: rnd(), y: rnd() * .62, r: .5 + rnd() * 1.3, p: rnd() * TAU, s: .6 + rnd() * 1.6 }));
  const HILLS = Array.from({ length: 25 }, (_, i) => .5 + .5 * Math.sin(i * 1.7) * Math.cos(i * .6 + 1) + rnd() * .25);
  const PUFFS = Array.from({ length: 14 }, () => ({ p: rnd(), y: rnd(), s: .6 + rnd() * .8 }));

  function rocket(g, x, base, h, time) {
    const w = h * .105, top = base - h, nose = h * .17, bw = w * .62, bh = h * .46;
    const body = (cx, cw, y0, y1) => { const s = g.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
      s.addColorStop(0, '#9aa3b8'); s.addColorStop(.3, '#f4f5f8'); s.addColorStop(.62, '#dfe3ec'); s.addColorStop(1, '#6f7891');
      g.fillStyle = s; g.fillRect(cx - cw / 2, y0, cw, y1 - y0); };
    for (const d of [-1, 1]) {                                            // the two side boosters
      const cx = x + d * (w / 2 + bw / 2 - 1), y0 = base - bh;
      body(cx, bw, y0, base - h * .03);
      g.fillStyle = '#3658A8'; g.beginPath(); g.moveTo(cx - bw / 2, y0); g.quadraticCurveTo(cx, y0 - bw * 1.9, cx + bw / 2, y0); g.fill();
      g.fillStyle = '#3658A8'; g.fillRect(cx - bw / 2, base - h * .12, bw, h * .02);
      g.fillStyle = '#2c3040'; g.beginPath(); g.moveTo(cx - bw * .3, base - h * .03); g.lineTo(cx + bw * .3, base - h * .03); g.lineTo(cx + bw * .45, base); g.lineTo(cx - bw * .45, base); g.fill();
      g.fillStyle = '#8D182D'; g.beginPath(); g.moveTo(cx + d * bw / 2, base - h * .16); g.lineTo(cx + d * bw * 1.25, base - h * .02); g.lineTo(cx + d * bw / 2, base - h * .04); g.fill();   // fin
    }
    body(x, w, top + nose, base - h * .035);
    g.fillStyle = '#F68842'; g.beginPath(); g.moveTo(x - w / 2, top + nose); g.bezierCurveTo(x - w / 2, top + nose * .45, x - w * .12, top + nose * .08, x, top);
    g.bezierCurveTo(x + w * .12, top + nose * .08, x + w / 2, top + nose * .45, x + w / 2, top + nose); g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(x - w * .17, top + nose * .62, w * .06, nose * .26, .12, 0, TAU); g.fill();
    g.fillStyle = '#3658A8'; g.fillRect(x - w / 2, top + nose, w, h * .035); g.fillRect(x - w / 2, base - h * .5, w, h * .012); g.fillRect(x - w / 2, base - h * .2, w, h * .05);
    g.fillStyle = '#F68842'; g.fillRect(x - w / 2, base - h * .215, w, h * .012);
    g.fillStyle = '#10182f'; g.beginPath(); g.arc(x, top + nose + h * .085, w * .2, 0, TAU); g.fill();              // the cockpit window, lit from inside
    g.fillStyle = '#BDD8EE'; g.beginPath(); g.arc(x, top + nose + h * .085, w * .14, 0, TAU); g.fill();
    g.save(); g.translate(x + w * .04, base - h * .365); g.rotate(-Math.PI / 2); g.fillStyle = '#3658A8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 ' + w * .29 + 'px Callisto,Poppins,sans-serif'; g.fillText('CALLISTO ONE', 0, 0); g.restore();
    g.fillStyle = '#2c3040'; g.beginPath(); g.moveTo(x - w * .32, base - h * .035); g.lineTo(x + w * .32, base - h * .035); g.lineTo(x + w * .44, base); g.lineTo(x - w * .44, base); g.fill();
    for (const p of PUFFS) {                                              // cold fuel venting from the side, drifting on the breeze
      const t = (time * .07 * p.s + p.p) % 1, px = x + w * .5 + t * h * .5, py = base - h * (.5 + p.y * .12) - t * h * .1 + Math.sin(t * 9 + p.p * 20) * h * .008;
      g.fillStyle = 'rgba(238,240,244,' + (.2 * (1 - t) * Math.min(1, t * 6)).toFixed(3) + ')'; g.beginPath(); g.arc(px, py, h * (.014 + t * .05) * p.s, 0, TAU); g.fill();
    }
    return w;
  }

  function tower(g, x, base, h, w, reach, time) {
    g.strokeStyle = '#1b2340'; g.lineWidth = Math.max(2, w * .09); g.lineJoin = 'round';
    g.beginPath(); g.rect(x - w / 2, base - h, w, h);
    const n = 13, st = h / n; for (let i = 0; i < n; i++) { const y = base - i * st; g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y - st); g.moveTo(x + w / 2, y); g.lineTo(x - w / 2, y - st); }
    g.stroke();
    g.strokeStyle = '#263055'; g.lineWidth = Math.max(3, w * .16);                                              // the arms that hold the rocket
    for (const f of [.46, .74]) { g.beginPath(); g.moveTo(x + w / 2, base - h * f); g.lineTo(x + w / 2 + reach, base - h * f); g.stroke(); }
    g.strokeStyle = '#1b2340'; g.lineWidth = Math.max(2, w * .07); g.beginPath(); g.moveTo(x, base - h); g.lineTo(x, base - h * 1.12); g.stroke();
    const on = Math.sin(time * 3.2) > 0;
    for (const [lx, ly, blink] of [[x, base - h * 1.12, 1], [x - w / 2, base - h * .66, 0], [x - w / 2, base - h * .33, 0]]) {
      const a = blink ? (on ? 1 : .15) : .8; g.fillStyle = 'rgba(255,90,80,' + a + ')'; g.beginPath(); g.arc(lx, ly, w * .11, 0, TAU); g.fill();
      if (a > .5) { g.fillStyle = 'rgba(255,90,80,.16)'; g.beginPath(); g.arc(lx, ly, w * .4, 0, TAU); g.fill(); }
    }
  }

  function draw(g, W, H, time, o) {
    o = o || {}; const hz = H * .8, rx = W * (o.x == null ? .8 : o.x), rh = H * .6;
    const sky = g.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#060a1a'); sky.addColorStop(.42, '#14224f'); sky.addColorStop(.74, '#3658A8'); sky.addColorStop(.9, '#c9786a'); sky.addColorStop(1, '#F68842');
    g.fillStyle = sky; g.fillRect(0, 0, W, hz + 2);
    for (const s of STARS) { const a = (1 - s.y / .62) * (.55 + .45 * Math.sin(time * s.s + s.p)); g.fillStyle = 'rgba(247,244,209,' + a.toFixed(3) + ')'; g.beginPath(); g.arc(s.x * W, s.y * H, s.r, 0, TAU); g.fill(); }
    const sun = g.createRadialGradient(rx - W * .22, hz, 0, rx - W * .22, hz, W * .42); sun.addColorStop(0, 'rgba(255,214,150,.55)'); sun.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, hz);
    g.fillStyle = '#1a2450'; g.beginPath(); g.moveTo(0, hz);                                                     // far hills
    HILLS.forEach((v, i) => g.lineTo(i / (HILLS.length - 1) * W, hz - H * .018 - v * H * .05)); g.lineTo(W, hz); g.fill();
    const gr = g.createLinearGradient(0, hz, 0, H); gr.addColorStop(0, '#141b3a'); gr.addColorStop(1, '#070b1a'); g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);
    const base = hz + H * .045, pw = rh * .5;
    g.fillStyle = '#2a3358'; g.beginPath(); g.ellipse(rx, base + H * .012, pw, H * .028, 0, 0, TAU); g.fill();        // the concrete pad
    g.fillStyle = '#353f6b'; g.beginPath(); g.ellipse(rx, base + H * .004, pw * .8, H * .017, 0, 0, TAU); g.fill();
    for (const d of [-1, 1]) {                                                                                 // floodlights on the rocket
      const fx = rx + d * pw * 1.15, fy = base + H * .02, beam = g.createLinearGradient(fx, fy, rx, base - rh * .7);
      beam.addColorStop(0, 'rgba(247,244,209,.26)'); beam.addColorStop(1, 'rgba(247,244,209,0)');
      g.fillStyle = beam; g.beginPath(); g.moveTo(fx, fy); g.lineTo(rx - rh * .09, base - rh * 1.02); g.lineTo(rx + rh * .09, base - rh * 1.02); g.fill();
      g.fillStyle = '#F7F4D1'; g.beginPath(); g.arc(fx, fy, Math.max(2, H * .005), 0, TAU); g.fill();
    }
    const tw = rh * .085, tx = rx - rh * .2;
    tower(g, tx, base, rh * .92, tw, rx - rh * .05 - (tx + tw / 2), time);
    rocket(g, rx, base, rh, time);
    for (let i = 0; i < 9; i++) { const lx = ((i * .137 + .05) % 1) * W; if (Math.abs(lx - rx) < pw * 1.3) continue;      // lights of the space centre
      g.fillStyle = i % 3 ? 'rgba(247,244,209,.7)' : 'rgba(246,136,66,.8)'; g.fillRect(lx, hz + H * (.012 + (i % 4) * .012), 3, 2); }
    if (o.dim) { const d = g.createRadialGradient(W * .42, H * .5, 0, W * .42, H * .5, W * .55); d.addColorStop(0, 'rgba(7,11,26,' + o.dim + ')'); d.addColorStop(1, 'rgba(7,11,26,0)'); g.fillStyle = d; g.fillRect(0, 0, W, H); }
  }
  return { draw };
})();
if (typeof module !== 'undefined') module.exports = PadView;
