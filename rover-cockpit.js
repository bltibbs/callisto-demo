/* ============================================================
   CALLISTO ONE · ICE ROVER COCKPIT
   The Ice Rover mission seen from the driver's seat.
     - The moonscape is drawn in 3D from the same ground the rover really drives on:
       craters dip, boulders stand up, crevasses are dark cracks, the cliff drops away.
     - It is dark out there. The headlights light the ground ahead.
     - The map in the corner starts black. Whatever the headlights have shone on is
       drawn onto it and stays there.
     - Nothing points at the water. The WATER RADAR only says how strong the signal is.
   ============================================================ */
'use strict';
const RoverCockpit = (() => {
  const TAU = Math.PI * 2, FOV = 78 * Math.PI / 180, TANH = Math.tan(FOV / 2), EYE = 3.4, ZMAX = 440;
  const CELL = 2, MAPCELL = 4, LIGHT_RANGE = 130, LIGHT_HALF = .56;
  const worlds = {};                                   // one built world per rank
  let W3 = null, rw = 0, rh = 0, cv3 = null, g3 = null, img = null, buf = null, ybuf = null, pitch = 0, roll = 0;
  const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

  /* ---------- build the world for a rank: heights and colours on a 2-metre grid ---------- */
  function world(rank) {
    rank = rvL.key; if (worlds[rank]) return worlds[rank];
    const nx = Math.round((RV.x1 - RV.x0) / CELL), ny = Math.round((RV.y1 - RV.y0) / CELL), n = nx * ny;
    const Hh = new Float32Array(n), R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) Hh[j * nx + i] = rvHeight(RV.x0 + i * CELL, RV.y0 + j * CELL);
    const L = [-.5, .45, .74];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, hx = (Hh[Math.min(n - 1, k + 1)] - Hh[k]) / CELL, hy = (Hh[Math.min(n - 1, k + nx)] - Hh[k]) / CELL, sl = Math.hypot(hx, hy);
      const lit = clamp((-hx * L[0] - hy * L[1] + L[2]) / Math.hypot(hx, hy, 1) * 1.25, .35, 1.2), t = smooth((sl - .08) / .3);
      const grain = .9 + .2 * (((i * 73856093) ^ (j * 19349663)) >>> 0) % 97 / 97, low = clamp(1 - Hh[k] / PLATEAU, 0, 1) * .1;
      R[k] = clamp(lerp(222 - 26 * low, 128, t) * lit * grain, 0, 255); G[k] = clamp(lerp(232 - 12 * low, 134, t) * lit * grain, 0, 255); B[k] = clamp(lerp(244, 152, t) * lit * grain, 0, 255);
    }
    const cellsNear = (x, y, r, fn) => { const i0 = Math.max(0, Math.floor((x - r - RV.x0) / CELL)), i1 = Math.min(nx - 1, Math.ceil((x + r - RV.x0) / CELL)), j0 = Math.max(0, Math.floor((y - r - RV.y0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((y + r - RV.y0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * nx + i, RV.x0 + i * CELL, RV.y0 + j * CELL); };
    for (const c of CREVASSES) for (let s = 0; s < c.length - 1; s++) {                 // crevasses: dark cracks you can see coming
      const a = c[s], b = c[s + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let u = 0; u <= len; u += 1.5) cellsNear(lerp(a[0], b[0], u / len), lerp(a[1], b[1], u / len), 5, (k, x, y) => { const d = segDist(x, y, a, b); if (d < 5) { const q = d < 3.2 ? .1 : .5; R[k] = Math.min(R[k], 40 + 150 * q * (d / 5)); G[k] = Math.min(G[k], 46 + 150 * q * (d / 5)); B[k] = Math.min(B[k], 64 + 150 * q * (d / 5)); if (d < 3.2) Hh[k] -= 4; } });
    }
    const DOME = [HOME_RV.x - 45, HOME_RV.y, 24];
    for (const b of rvL.boulders) {                                                      // boulders stand up out of the ground
      if (b[0] === DOME[0] && b[1] === DOME[1]) continue;
      cellsNear(b[0], b[1], b[2], (k, x, y) => { const d = Math.hypot(x - b[0], y - b[1]) / b[2]; if (d >= 1) return;
        const up = Math.sqrt(1 - d * d), sh = .55 + .45 * clamp((-(x - b[0]) * L[0] - (y - b[1]) * L[1]) / b[2] + up * .6, 0, 1), gr = .85 + .3 * ((k * 2654435761) >>> 0) % 89 / 89;
        Hh[k] += b[2] * .95 * up; R[k] = 118 * sh * gr; G[k] = 122 * sh * gr; B[k] = 138 * sh * gr; });
    }
    cellsNear(DOME[0], DOME[1], DOME[2], (k, x, y) => { const d = Math.hypot(x - DOME[0], y - DOME[1]) / DOME[2]; if (d >= 1) return;       // the colony dome
      const up = Math.sqrt(1 - d * d), an = Math.atan2(y - DOME[1], x - DOME[0]), rib = Math.abs(Math.sin(an * 6)) < .12 || Math.abs(d - .55) < .04 || d > .93;
      Hh[k] += 17 * up; R[k] = rib ? 54 : 250; G[k] = rib ? 88 : 232; B[k] = rib ? 168 : 190; });
    const MAST = [HOME_RV.x + 4, HOME_RV.y + 34];
    cellsNear(MAST[0], MAST[1], 1.5, k => { Hh[k] += 34; R[k] = 150; G[k] = 156; B[k] = 172; });
    cellsNear(HOME_RV.x, HOME_RV.y, 13, (k, x, y) => { if (Math.abs(x - HOME_RV.x) < 12 && Math.abs(y - HOME_RV.y) < 12) { const e = Math.abs(x - HOME_RV.x) > 9.5 || Math.abs(y - HOME_RV.y) > 9.5; R[k] = e ? 246 : 96; G[k] = e ? 136 : 104; B[k] = e ? 66 : 122; } });   // parking pad
    /* the top-down picture the corner map is revealed from */
    const mx = Math.round((RV.x1 - RV.x0) / MAPCELL), my = Math.round((RV.y1 - RV.y0) / MAPCELL);
    const base = mkCanvas(mx, my), bg = base.getContext('2d'); bg.drawImage(rvMap(), 0, 0, mx, my);
    const X = x => (x - RV.x0) / MAPCELL, Y = y => (RV.y1 - y) / MAPCELL;
    bg.fillStyle = '#3a3f50'; for (const b of rvL.boulders) { if (b[0] === DOME[0]) continue; bg.beginPath(); bg.arc(X(b[0]), Y(b[1]), Math.max(1.2, b[2] / MAPCELL), 0, TAU); bg.fill(); }
    bg.strokeStyle = '#141826'; bg.lineWidth = 2; bg.lineCap = 'round'; for (const c of CREVASSES) { bg.beginPath(); c.forEach((p, i) => i ? bg.lineTo(X(p[0]), Y(p[1])) : bg.moveTo(X(p[0]), Y(p[1]))); bg.stroke(); }
    bg.fillStyle = '#F7F4D1'; bg.strokeStyle = '#3658A8'; bg.lineWidth = 1.5; bg.beginPath(); bg.arc(X(DOME[0]), Y(DOME[1]), DOME[2] / MAPCELL, 0, TAU); bg.fill(); bg.stroke();
    return worlds[rank] = { rank, nx, ny, Hh, R, G, B, mx, my, baseData: bg.getImageData(0, 0, mx, my).data, MAST, DOME };
  }
  /* a fresh, all-black map for a new drive */
  function newMap(w) {
    const c = mkCanvas(w.mx, w.my), g = c.getContext('2d'), d = g.createImageData(w.mx, w.my);
    return { c, g, d, seen: new Uint8Array(w.mx * w.my), dirty: true, t: 0 };
  }
  function reveal(w, m, x, y, a, coneOn) {
    const R = coneOn ? LIGHT_RANGE : 0, r0 = 26, reach = Math.max(R, r0), ca = Math.cos(a), sa = Math.sin(a), cosH = Math.cos(LIGHT_HALF), src = w.baseData, dst = m.d.data;
    const i0 = Math.max(0, Math.floor((x - reach - RV.x0) / MAPCELL)), i1 = Math.min(w.mx - 1, Math.ceil((x + reach - RV.x0) / MAPCELL)), j0 = Math.max(0, Math.floor((RV.y1 - y - reach) / MAPCELL)), j1 = Math.min(w.my - 1, Math.ceil((RV.y1 - y + reach) / MAPCELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * w.mx + i; if (m.seen[k]) continue;
      const dx = RV.x0 + (i + .5) * MAPCELL - x, dy = RV.y1 - (j + .5) * MAPCELL - y, d = Math.hypot(dx, dy);
      if (d > r0 && (d > R || (dx * ca + dy * sa) / d < cosH)) continue;
      m.seen[k] = 1; const p = k * 4; dst[p] = src[p]; dst[p + 1] = src[p + 1]; dst[p + 2] = src[p + 2]; dst[p + 3] = 255; m.dirty = true;
    }
  }
  function hAt(w, x, y) {                                                   // ground height, blended between grid points
    const fx = clamp((x - RV.x0) / CELL, 0, w.nx - 1.001), fy = clamp((y - RV.y0) / CELL, 0, w.ny - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * w.nx + i, H = w.Hh;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w.nx] * (1 - u) + H[k + w.nx + 1] * u) * v;
  }
  /* can the driver see a point (px, py, height ph)? used for the beacon light */
  function inSight(w, x, y, eye, px, py, ph) {
    const d = Math.hypot(px - x, py - y), n = Math.ceil(d / 6);
    for (let i = 2; i < n - 1; i++) { const t = i / n; if (hAt(w, lerp(x, px, t), lerp(y, py, t)) > lerp(eye, ph, t) + .5) return false; }
    return true;
  }

  /* how strong the water signal is here, 0 to 100. The big pool is felt from far away; the small one only close by. */
  function radar(s) {
    let best = 0;
    for (const q of s.sites) { if (q.done && (!q.big || s.multi)) continue;      // Pilot and Commander need both pools, so a pool that is already in the tank goes quiet
      const far = q.big || (s.multi && s.sites.some(x => x.done));      // once one pool is in the tank, the other is the only target, so it is felt from far away too
      const d = Math.hypot(q.x - s.x, q.y - s.y), v = far ? .62 / (1 + (d / 450) * (d / 450)) + .38 / (1 + (d / 38) * (d / 38)) : .5 * (.5 / (1 + (d / 190) * (d / 190)) + .5 / (1 + (d / 38) * (d / 38)));
      if (v > best) best = v; }
    return Math.round(best * 100);
  }

  /* ---------- the 3D picture ---------- */
  const STARS = Array.from({ length: 420 }, (_, i) => { const r = n => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1; return { az: r(1) * TAU, el: Math.pow(r(2), 1.4) * 1.1 + .01, m: .3 + Math.pow(r(3), 5) * 1.6, b: .35 + r(4) * .65 }; });
  function terrain(w, s, eye, hor, focal, lights) {
    const data = buf, nx = w.nx, ny = w.ny, Hh = w.Hh, R = w.R, G = w.G, B = w.B, ca = Math.cos(s.a), sa = Math.sin(s.a);
    data.fill(0); ybuf.fill(rh);
    if (!terrain.cone || terrain.cone.length < rw) terrain.cone = new Float32Array(Math.max(1024, rw)); const cone = terrain.cone; if (terrain.coneW !== rw) { terrain.coneW = rw; for (let c = 0; c < rw; c++) { const u = (c - rw / 2) / (rw * .3); cone[c] = Math.exp(-u * u); } }
    let z = 1.6; const zs = clamp(420 / rw, .55, 1);      // a wider picture needs finer steps into the distance
    while (z < ZMAX) {
      const lx = s.x + ca * z - sa * z * TANH, ly = s.y + sa * z + ca * z * TANH, stepX = 2 * sa * z * TANH / rw, stepY = -2 * ca * z * TANH / rw;
      const fog = Math.exp(-z / 200), amb = .3 * fog + .035, head = lights && z < LIGHT_RANGE ? Math.pow(1 - z / LIGHT_RANGE, .8) * .78 : 0, inv = focal / z, near = z < 46, blend = z < 180, mid = z < 400;
      let px = lx, py = ly;
      for (let c = 0; c < rw; c++, px += stepX, py += stepY) {
        const yb = ybuf[c]; if (yb <= 0) continue;
        let fx = (px - RV.x0) / CELL, fy = (py - RV.y0) / CELL, out = false;
        if (fx < 0) { fx = 0; out = true; } else if (fx > nx - 1.001) { fx = nx - 1.001; out = true; }
        if (fy < 0) { fy = 0; out = true; } else if (fy > ny - 1.001) { fy = ny - 1.001; out = true; }
        const i = fx | 0, j = fy | 0, k = j * nx + i;
        let h, u = 0, v = 0;
        if (mid) { u = fx - i; v = fy - j; h = (Hh[k] * (1 - u) + Hh[k + 1] * u) * (1 - v) + (Hh[k + nx] * (1 - u) + Hh[k + nx + 1] * u) * v; } else h = Hh[k];
        let y = ((eye - h) * inv + hor) | 0; if (y < 0) y = 0;
        if (y >= yb) continue;
        let l = (amb + head * cone[c]) * (out ? .5 : 1), r, g, b;
        if (blend) {                                       // blend the colours between grid points, and close up add fine grit, so the ice does not look like tiles
          const w00 = (1 - u) * (1 - v), w01 = u * (1 - v), w10 = (1 - u) * v, w11 = u * v, k1 = k + 1, k2 = k + nx, k3 = k2 + 1;
          if (near) { const hsh = (Math.imul((px * 7) | 0, 73856093) ^ Math.imul((py * 7) | 0, 19349663)) >>> 0; l *= .95 + (hsh % 64) / 64 * .1; }
          r = (R[k] * w00 + R[k1] * w01 + R[k2] * w10 + R[k3] * w11) * l; g = (G[k] * w00 + G[k1] * w01 + G[k2] * w10 + G[k3] * w11) * l; b = (B[k] * w00 + B[k1] * w01 + B[k2] * w10 + B[k3] * w11) * l * 1.04 + 6 * fog;
        } else { r = R[k] * l; g = G[k] * l; b = B[k] * l * 1.04 + 6 * fog; }
        const col = 0xff000000 | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r);
        for (let yy = y, o = y * rw + c; yy < yb; yy++, o += rw) data[o] = col;
        ybuf[c] = y;
      }
      z += (.22 + z * .014) * zs;
    }
  }
  let lastT = 0, quality = .6, costMs = 6, frames = 0;
  function draw(s, time) {
    const dt = clamp(time - lastT, 0, .1); lastT = time;
    const w = world(s.T.id); if (!s.map) s.map = newMap(w);
    /* draw as sharp as this computer can keep up with: the 3D picture's width follows how long the last frames took */
    const want = clamp(Math.round(W * quality / 8) * 8, 320, 1280), wantH = Math.round(want * H / W);
    if (Math.abs(want - rw) > rw * .07 || Math.abs(wantH - rh) > rh * .07 || !rw) { rw = want; rh = wantH; cv3 = mkCanvas(rw, rh); g3 = cv3.getContext('2d'); img = g3.createImageData(rw, rh); buf = new Uint32Array(img.data.buffer); ybuf = new Int32Array(rw); }
    const g = rvGrad(s.x, s.y), ca = Math.cos(s.a), sa = Math.sin(s.a), up = g[0] * ca + g[1] * sa, side = -g[0] * sa + g[1] * ca, k = Math.min(1, (dt || .016) * 5);
    pitch += (Math.atan(up) - pitch) * k; roll += (Math.atan(side) * .8 - roll) * k;
    const focal = rw / 2 / TANH, eye = hAt(w, s.x, s.y) + EYE, hor = rh * .47 + Math.tan(pitch) * focal + (s.fx && s.fx.slip ? Math.sin(time * 40) * 1.5 : 0), lights = s.bat > 0;
    const t0 = performance.now(); terrain(w, s, eye, hor, focal, lights); g3.putImageData(img, 0, 0);
    const ms = performance.now() - t0; costMs += (ms - costMs) * .1;
    if (++frames > 20) { if (costMs > 9 && quality > .3) { quality *= .88; frames = 0; } else if (costMs < 4.5 && quality < .75) { quality *= 1.06; frames = 0; } }
    reveal(w, s.map, s.x, s.y, s.a, lights);

    /* sky, then the ground over it, all leaning with the rover */
    const S = W / rw, F = focal * S, HY = hor * S;
    ctx.fillStyle = '#02030a'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-roll); ctx.scale(1.1, 1.1); ctx.translate(-W / 2, -H / 2);
    const sk = ctx.createLinearGradient(0, HY - H * .5, 0, HY); sk.addColorStop(0, '#02030a'); sk.addColorStop(1, '#0b1226'); ctx.fillStyle = sk; ctx.fillRect(-W, -H, W * 3, H + HY);
    const far = ctx.createLinearGradient(0, HY, 0, HY + H * .5); far.addColorStop(0, '#0b1226'); far.addColorStop(1, '#04060e'); ctx.fillStyle = far; ctx.fillRect(-W, HY, W * 3, H * 2);      // ground too far away to make out
    for (const st of STARS) { const dx = wrap(st.az - s.a); if (Math.abs(dx) > FOV * .62) continue; const x = W / 2 - Math.tan(dx) * F, y = HY - Math.tan(st.el) * F / Math.cos(dx);
      ctx.fillStyle = 'rgba(255,255,255,' + st.b + ')'; ctx.beginPath(); ctx.arc(x, y, st.m * W / 1400 + .5, 0, TAU); ctx.fill(); }
    const sky = (az, el) => { const dx = wrap(az - s.a); return Math.abs(dx) > 1.2 ? null : [W / 2 - Math.tan(dx) * F, HY - Math.tan(el) * F / Math.cos(dx)]; };
    const jp = sky(2.2, .2); if (jp) jupiter(jp[0], jp[1], F * .085, time);      // Jupiter, hanging in the north-west
    const sn = sky(-.5, .06); if (sn) { const q = ctx.createRadialGradient(sn[0], sn[1], 0, sn[0], sn[1], F * .22); q.addColorStop(0, 'rgba(255,246,225,.9)'); q.addColorStop(.05, 'rgba(255,240,210,.45)'); q.addColorStop(1, 'rgba(255,240,210,0)'); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(sn[0], sn[1], F * .22, 0, TAU); ctx.fill(); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(cv3, 0, 0, W, rh * S);
    /* the colony dome: a glass bubble with a geodesic frame and warm lights inside, glowing so it can be spotted from far off */
    { const D = w.DOME, gh = hAt(w, D[0] + D[2] + 3, D[1]), ddx = D[0] - s.x, ddy = D[1] - s.y, dz = ddx * ca + ddy * sa, dside = -ddx * sa + ddy * ca, dist = Math.hypot(ddx, ddy);
      if (dz > 3 && dist > D[2] + 1 && Math.abs(dside / dz) < TANH * 1.4 && inSight(w, s.x, s.y, eye, D[0] - ddx / dist * (D[2] + 2), D[1] - ddy / dist * (D[2] + 2), gh + 12)) {
        const x = W / 2 - dside / dz * F, yb = HY + (eye - gh) / dz * F, rx = D[2] / dz * F, ry = 18 / dz * F, rb = Math.max(1, rx * clamp((eye - gh + 2) / dist, .04, .5));
        const halo = ctx.createRadialGradient(x, yb - ry * .4, 0, x, yb - ry * .4, rx * 2.2);       // warm light spilling out of the glass
        halo.addColorStop(0, 'rgba(255,205,130,.30)'); halo.addColorStop(1, 'rgba(255,205,130,0)'); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, yb - ry * .4, rx * 2.2, 0, TAU); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.ellipse(x, yb, rx, ry, 0, Math.PI, TAU); ctx.ellipse(x, yb, rx, rb, 0, 0, Math.PI); ctx.closePath(); ctx.clip();
        const ins = ctx.createLinearGradient(0, yb - ry, 0, yb + rb);                                  // inside: lit rooms and green plants behind the glass
        ins.addColorStop(0, 'rgba(120,170,230,.55)'); ins.addColorStop(.55, 'rgba(255,214,150,.85)'); ins.addColorStop(1, 'rgba(90,140,80,.95)'); ctx.fillStyle = ins; ctx.fillRect(x - rx, yb - ry, rx * 2, ry + rb);
        ctx.fillStyle = 'rgba(70,120,60,.9)'; for (let i = 0; i < 7; i++) { const px = x + (i / 6 - .5) * rx * 1.4; ctx.beginPath(); ctx.ellipse(px, yb - ry * .12, rx * .09, ry * (.16 + .08 * (i % 3)), 0, 0, TAU); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,240,200,.9)'; for (let i = 0; i < 4; i++) ctx.fillRect(x + (i / 3 - .5) * rx * 1.1 - rx * .05, yb - ry * .32, rx * .1, ry * .1);
        const glass = ctx.createRadialGradient(x - rx * .35, yb - ry * .7, 0, x, yb - ry * .3, rx * 1.1);    // the glass itself, with a bright sheen
        glass.addColorStop(0, 'rgba(255,255,255,.55)'); glass.addColorStop(.25, 'rgba(190,225,255,.18)'); glass.addColorStop(1, 'rgba(150,200,255,.30)'); ctx.fillStyle = glass; ctx.fillRect(x - rx, yb - ry, rx * 2, ry + rb);
        ctx.restore();
        ctx.strokeStyle = 'rgba(225,235,250,.9)'; ctx.lineWidth = Math.max(1, rx * .035);           // the frame: meridians and rings
        for (let i = 1; i < 6; i++) { const k = Math.cos(i / 6 * Math.PI); ctx.beginPath(); ctx.ellipse(x, yb, Math.abs(rx * k), ry, 0, Math.PI, TAU); ctx.stroke(); }
        for (const h of [.38, .72]) { ctx.beginPath(); ctx.ellipse(x, yb - ry * h, rx * Math.sqrt(1 - h * h), rb * Math.sqrt(1 - h * h), 0, Math.PI, TAU); ctx.stroke(); }
        ctx.lineWidth = Math.max(1.5, rx * .06); ctx.beginPath(); ctx.ellipse(x, yb, rx, ry, 0, Math.PI, TAU); ctx.stroke();
        ctx.fillStyle = '#8f98ad'; ctx.fillRect(x - rx * 1.02, yb - Math.max(1, ry * .06), rx * 2.04, Math.max(2, ry * .1));      // the ring the dome sits on
        if (rx > 26) { ctx.fillStyle = 'rgba(247,244,209,.95)'; ctx.font = '700 ' + Math.round(clamp(rx * .14, 10, 22)) + 'px Callisto,Poppins,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('COLONY', x, yb + rb + clamp(rx * .2, 12, 30)); }
      } }
    /* the colony's red beacon: the way home, if a hill is not in the way */
    const mast = w.MAST, mh = hAt(w, mast[0], mast[1]) + 2, bdx = mast[0] - s.x, bdy = mast[1] - s.y, bz = bdx * ca + bdy * sa, bside = -bdx * sa + bdy * ca;
    if (bz > 4 && Math.abs(bside / bz) < TANH * 1.05 && inSight(w, s.x, s.y, eye, mast[0], mast[1], mh)) {
      const x = W / 2 - bside / bz * F, y = HY + (eye - mh) / bz * F, on = Math.floor(time * 1.6) % 2, r = clamp(F * 2.2 / bz, 3, 30) * (on ? 1.6 : 1);
      const q = ctx.createRadialGradient(x, y, 0, x, y, r * 3); q.addColorStop(0, 'rgba(255,90,70,' + (on ? .95 : .5) + ')'); q.addColorStop(1, 'rgba(255,90,70,0)'); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, TAU); ctx.fill();
      ctx.fillStyle = on ? '#fff0ec' : '#ff6b5e'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, r * .3), 0, TAU); ctx.fill();
    }
    /* water close under the ice glows faintly blue, once you are almost on top of it */
    for (const q of s.sites) { const dx = q.x - s.x, dy = q.y - s.y, z = dx * ca + dy * sa, sd = -dx * sa + dy * ca, d = Math.hypot(dx, dy);
      if (d < 45) q.near = true;
      if (z < 3 || d > 60 || (q.done && !q.big)) continue;
      const x = W / 2 - sd / z * F, y = HY + (eye - hAt(w, q.x, q.y)) / z * F, a = (1 - d / 60) * (q.big ? .5 : .28) * (.8 + .2 * Math.sin(time * 3)), rr2 = F * (q.big ? 16 : 9) / z;
      const gl = ctx.createRadialGradient(x, y, 0, x, y, rr2); gl.addColorStop(0, 'rgba(120,200,255,' + a + ')'); gl.addColorStop(1, 'rgba(120,200,255,0)'); ctx.fillStyle = gl; ctx.save(); ctx.translate(x, y); ctx.scale(1, .3); ctx.beginPath(); ctx.arc(0, 0, rr2, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.restore();
    cockpit(s, time);
    cornerMap(w, s, time);
  }

  /* ---------- Jupiter in the sky: the same painted planet as the other screens, lit by the Sun and slowly turning ---------- */
  const JL = (() => { const v = [-.78, -.22, .58], m = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / m); })();   // sunlight from the left: Jupiter shows as a fat crescent-to-gibbous
  let JB = null, jAsked = false;
  const JMOONS = [[1.9, .2, 2.2, '#e8d27a'], [-2.4, -.15, 1.9, '#ddd6c6'], [3.3, .28, 2.8, '#b9a995']];      // Io, Europa and Ganymede as tiny dots beside it
  function jupiter(x, y, r, time) {
    const dpr = Math.max(1, (typeof DPR === 'number' && DPR) || 1), px = Math.min(420, Math.round(r * dpr));
    if (!jAsked) { jAsked = true; Planets.map('jupiter', t => { JB = { tex: t }; }); }
    if (JB && (!JB.s || Math.abs(JB.px - px) > px * .15)) { JB.s = Planets.Sphere(px, JB.tex, 'gas', .054); JB.px = px; JB.fresh = false; }
    const q = ctx.createRadialGradient(x, y, r * .9, x, y, r * 1.6); q.addColorStop(0, 'rgba(246,200,150,.12)'); q.addColorStop(1, 'rgba(246,200,150,0)');
    ctx.fillStyle = q; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, TAU); ctx.fill();
    for (const [dx, dy, mr, c] of JMOONS) { ctx.fillStyle = c; ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, Math.max(1.2, mr * r / 90), 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    if (JB && JB.s) {
      const sp = JB.s, rot = -time * .045;                // a full turn every couple of minutes, so the Great Red Spot drifts across
      if (!JB.fresh) { sp.begin(rot, 0, JL); while (!sp.work(60)); JB.fresh = true; }
      else { if (!sp.busy) sp.begin(rot, 0, JL); sp.work(1.5); }
      const k = r / sp.R; ctx.drawImage(sp.cv, x - sp.D / 2 * k, y - sp.D / 2 * k, sp.D * k, sp.D * k);
    } else {                                              // while the planet is still being painted: a simple banded disc
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
      ['#857666', '#cdbb9f', '#a5633b', '#ead9bc', '#ad6c45', '#f1e5cd', '#975636', '#e2d1b3', '#a78669', '#84746a'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x - r, y - r + i * r / 5, r * 2, r / 5 + 1); });
      const sh = ctx.createRadialGradient(x - r * .5, y - r * .3, r * .2, x, y, r * 1.05); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(2,3,10,.9)'); ctx.fillStyle = sh; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
    }
  }

  /* ---------- the cockpit around the window ---------- */
  function cockpit(s, time) {
    const dash = H * .2, top = H - dash, left = colW() + COLX * 2;
    ctx.fillStyle = '#0c1020'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * .05, 0); ctx.lineTo(W * .012, H); ctx.lineTo(0, H); ctx.fill();          // window pillars
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * .95, 0); ctx.lineTo(W * .988, H); ctx.lineTo(W, H); ctx.fill();
    const dg = ctx.createLinearGradient(0, top - 20, 0, H); dg.addColorStop(0, '#1a2140'); dg.addColorStop(.12, '#121831'); dg.addColorStop(1, '#070b1a');
    ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(0, top + 26); ctx.quadraticCurveTo(W / 2, top - 34, W, top + 26); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
    ctx.strokeStyle = 'rgba(189,216,238,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, top + 26); ctx.quadraticCurveTo(W / 2, top - 34, W, top + 26); ctx.stroke();
    if (s.bat > 0) { const hg = ctx.createRadialGradient(W / 2, top, 10, W / 2, top, W * .3); hg.addColorStop(0, 'rgba(247,244,209,.10)'); hg.addColorStop(1, 'rgba(247,244,209,0)'); ctx.fillStyle = hg; ctx.fillRect(0, top - W * .3, W, W * .3); }
    /* compass strip along the top of the window */
    const cw = Math.min(420, W * .34), cx0 = (left + W) / 2, cy0 = 96;
    ctx.fillStyle = 'rgba(7,11,26,.6)'; rr(cx0 - cw / 2, cy0 - 14, cw, 28, 10); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.rect(cx0 - cw / 2 + 4, cy0 - 14, cw - 8, 28); ctx.clip(); ctx.textAlign = 'center';
    const NAMES = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
    for (let i = 0; i < 24; i++) { const az = i * TAU / 24, dx = wrap(az - s.a), x = cx0 - dx * cw / 1.9; if (Math.abs(dx) > 1.1) continue;
      if (i % 3 === 0) { ctx.fillStyle = i % 6 === 0 ? C.cream : C.sky; ctx.font = (i % 6 === 0 ? '800 14px ' : '600 11px ') + FONT; ctx.fillText(NAMES[i / 3], x, cy0 + 5); }
      else { ctx.fillStyle = 'rgba(189,216,238,.5)'; ctx.fillRect(x - .5, cy0 - 4, 1, 8); } }
    ctx.restore(); ctx.fillStyle = C.orange; ctx.beginPath(); ctx.moveTo(cx0, cy0 - 16); ctx.lineTo(cx0 - 6, cy0 - 25); ctx.lineTo(cx0 + 6, cy0 - 25); ctx.fill();
    /* dashboard dials: speed, and the water radar */
    const dy = H - dash * .44, r = Math.min(dash * .36, 54);
    const dial = (x, label, frac, text, col) => { ctx.fillStyle = 'rgba(7,11,26,.85)'; ctx.beginPath(); ctx.arc(x, dy, r, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(189,216,238,.4)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(189,216,238,.18)'; ctx.lineWidth = r * .16; ctx.beginPath(); ctx.arc(x, dy, r * .78, Math.PI * .8, Math.PI * 2.2); ctx.stroke();
      ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, dy, r * .78, Math.PI * .8, Math.PI * (.8 + 1.4 * clamp(frac, 0, 1))); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillStyle = C.cream; ctx.font = '800 ' + r * .42 + 'px ' + FONT; ctx.fillText(text, x, dy + r * .12); ctx.fillStyle = C.sky; ctx.font = '700 ' + Math.max(9, r * .19) + 'px ' + FONT; ctx.fillText(label, x, dy + r * .5); };
    const sig = radar(s);
    const bat = clamp(s.bat / s.fmax, 0, 1);
    dial(cx0 - r * 2.6, 'SPEED', Math.abs(s.v) / 20, Math.round(Math.abs(s.v) * 3.6) + '', C.sky);
    dial(cx0, 'BATTERY', bat, Math.round(bat * 100) + '%', bat > .25 ? C.ok : (Math.floor(time * 4) % 2 ? C.bad : C.orange));      // the battery decides whether you get home
    dial(cx0 + r * 2.6, 'WATER RADAR', sig / 100, sig + '%', sig > 80 ? C.ok : sig > 40 ? C.chart : C.orange);
    /* the radar ticks faster as the signal gets stronger, like a metal detector */
    if (!SPECTATOR && state === 'play' && !s.done && s.t0 != null && !rover.found(s)) { s.pingT = (s.pingT || 0) - 1 / 60; if (s.pingT <= 0) { s.pingT = lerp(1.6, .12, Math.pow(sig / 100, 1.5)); beep(520 + sig * 9, .05, 'sine', .05 + sig * .0007); } }
  }
  /* ---------- the corner map: black until the headlights have shown it ---------- */
  function cornerMap(w, s, time) {
    const m = s.map; if (m.dirty && time - m.t > .2) { m.g.putImageData(m.d, 0, 0); m.dirty = false; m.t = time; }
    const size = Math.round(clamp(Math.min(W, H) * .3, 150, 270)), x0 = W - size - 20, y0 = H - size - 42, span = 230;                // shows 230 metres each way
    ctx.save(); ctx.fillStyle = 'rgba(2,3,10,.92)'; rr(x0 - 4, y0 - 4, size + 8, size + 8, 12); ctx.fill(); ctx.beginPath(); rr(x0, y0, size, size, 9); ctx.clip();
    const sc = size / (2 * span), px = (s.x - RV.x0) / MAPCELL, py = (RV.y1 - s.y) / MAPCELL, half = span / MAPCELL;
    ctx.imageSmoothingEnabled = true; ctx.drawImage(m.c, px - half, py - half, half * 2, half * 2, x0, y0, size, size);
    const X = wx => x0 + size / 2 + (wx - s.x) * sc, Y = wy => y0 + size / 2 - (wy - s.y) * sc;
    ctx.strokeStyle = 'rgba(246,136,66,.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); s.trail.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))); ctx.lineTo(X(s.x), Y(s.y)); ctx.stroke();
    for (const q of s.sites) { if (!q.near && !q.done) continue; ctx.fillStyle = q.done ? (q.big ? C.ok : C.metal) : '#78c8ff'; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), q.big ? 6 : 4, 0, TAU); ctx.fill(); }
    if (s.bat > 0) { ctx.fillStyle = 'rgba(247,244,209,.14)'; ctx.beginPath(); ctx.moveTo(X(s.x), Y(s.y)); ctx.arc(X(s.x), Y(s.y), LIGHT_RANGE * sc, -s.a - LIGHT_HALF, -s.a + LIGHT_HALF); ctx.closePath(); ctx.fill(); }
    ctx.translate(X(s.x), Y(s.y)); ctx.rotate(-s.a); ctx.fillStyle = C.orange; ctx.strokeStyle = C.cream; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -5); ctx.lineTo(-2, 0); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(189,216,238,.55)'; ctx.lineWidth = 1.5; rr(x0, y0, size, size, 9); ctx.stroke();
    ctx.fillStyle = C.sky; ctx.font = '700 10px ' + FONT; ctx.textAlign = 'left'; ctx.fillText('MAP · north is up', x0, y0 - 9);
  }
  return { draw, radar };
})();
