/* ============================================================
   CALLISTO ONE · PLANETS
   Paints Earth, Jupiter and Callisto from scratch (no picture files) and wraps each one
   onto a ball that can turn and be lit from any side. Used by the ship window.
   ============================================================ */
'use strict';
const Planets = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* smooth random noise, used to grow continents, clouds and storm bands */
  function h3(x, y, z) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let xf = x - xi, yf = y - yi, zf = z - zi;
    xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); zf = zf * zf * (3 - 2 * zf);
    const a = mix(mix(h3(xi, yi, zi), h3(xi + 1, yi, zi), xf), mix(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), xf), yf);
    const b = mix(mix(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), xf), mix(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), xf), yf);
    return mix(a, b, zf);
  }
  function fbm(x, y, z, o) { let a = .5, f = 1, s = 0, t = 0; for (let i = 0; i < o; i++) { s += a * n3(x * f, y * f, z * f); t += a; a *= .5; f *= 2.03; } return s / t; }

  /* paint a flat map a few rows at a time, so the screen never freezes while a planet is being made */
  function paint(tw, th, fn, done) {
    const d = new Uint8ClampedArray(tw * th * 4), out = [0, 0, 0, 0]; let j = 0;
    (function some() {
      const t0 = performance.now();
      while (j < th && performance.now() - t0 < 14) {
        const lat = (0.5 - (j + .5) / th) * Math.PI, cl = Math.cos(lat), y = Math.sin(lat);
        for (let i = 0; i < tw; i++) {
          const lon = (i + .5) / tw * TAU;
          fn(cl * Math.sin(lon), y, cl * Math.cos(lon), lat, lon, out);
          const k = (j * tw + i) * 4; d[k] = out[0]; d[k + 1] = out[1]; d[k + 2] = out[2]; d[k + 3] = out[3];
        }
        j++;
      }
      if (j < th) setTimeout(some, 0); else done({ tw, th, d });
    })();
  }
  const PAINT = {
    earth(x, y, z, lat, lon, o) {
      const n = fbm(x * 1.7 + 3.1, y * 1.7 + 1.3, z * 1.7 + 7.7, 7) + (fbm(x * 5, y * 5, z * 5, 4) - .5) * .12;
      const al = Math.abs(lat), ice = al > 1.17 + (fbm(x * 6, y * 6, z * 6, 3) - .5) * .3;
      if (ice) { const s = .92 + .08 * n3(x * 40, y * 40, z * 40); o[0] = 236 * s; o[1] = 242 * s; o[2] = 248 * s; o[3] = 128; return; }
      if (n > .53) {
        const e = clamp((n - .53) / .22, 0, 1), dry = fbm(x * 3 + 9, y * 3, z * 3 + 4, 3), wood = fbm(x * 12, y * 12, z * 12, 3);
        const desert = clamp((dry - .46) * 5, 0, 1) * clamp(1 - Math.abs(al - .42) / .32, 0, 1);
        let r = mix(28, 54, wood), g = mix(70, 106, wood), b = mix(34, 48, wood);
        r = mix(r, 178, desert); g = mix(g, 150, desert); b = mix(b, 96, desert);
        const rock = smooth(.55, .95, e); r = mix(r, 122, rock); g = mix(g, 108, rock); b = mix(b, 94, rock);
        const cold = smooth(.85, 1.15, al); r = mix(r, 150, cold); g = mix(g, 156, cold); b = mix(b, 150, cold);
        o[0] = r; o[1] = g; o[2] = b;
        o[3] = desert < .5 && al < 1.0 && e < .7 && fbm(x * 7 + 2, y * 7, z * 7 + 5, 3) > .55 && n3(x * 420, y * 420, z * 420) > .66 ? 255 : 128;      // 255 marks a city: towns come in clusters
      } else {
        const depth = clamp((.53 - n) / .2, 0, 1);
        o[0] = mix(30, 5, depth); o[1] = mix(104, 26, depth); o[2] = mix(168, 78, depth); o[3] = 0;
      }
    },
    clouds(x, y, z, lat, lon, o) {
      const w = fbm(x * 2 + 5, y * 2, z * 2, 3) * 1.3, c = fbm(x * 2.7 + w, y * 4.4 + w, z * 2.7, 6);
      o[0] = smooth(.5, .7, c) * 240; o[1] = o[2] = o[3] = 0;
    },
    jupiter(x, y, z, lat, lon, o) {
      const swirl = (fbm(x * 2.4, y * 9, z * 2.4, 5) - .5) * .05 + (fbm(x * 7, y * 5, z * 7, 4) - .5) * .018;
      const v = clamp(.5 - lat / Math.PI + swirl, 0, .9999);
      let k = 0; while (BANDS[k + 1][0] < v) k++;
      const a = BANDS[k], b = BANDS[k + 1], t = smooth(0, 1, (v - a[0]) / (b[0] - a[0]));
      const streak = .86 + .28 * fbm(x * 6, y * 70, z * 6, 4);
      let r = mix(a[1][0], b[1][0], t) * streak, g = mix(a[1][1], b[1][1], t) * streak, bl = mix(a[1][2], b[1][2], t) * streak;
      let dl = lon - 1.15; if (dl > Math.PI) dl -= TAU; if (dl < -Math.PI) dl += TAU;       // the Great Red Spot
      const d = Math.pow(dl * Math.cos(lat) / .21, 2) + Math.pow((lat + .38) / .088, 2);
      if (d < 2.2) { const core = smooth(1.5, .5, d), ring = smooth(2.2, 1.5, d) * (1 - core);
        r = mix(r, 236, ring * .55); g = mix(g, 216, ring * .55); bl = mix(bl, 186, ring * .55);
        const tw = .9 + .2 * n3(dl * 30 + d * 4, lat * 40, 2);
        r = mix(r, 198 * tw, core * .92); g = mix(g, 82 * tw, core * .92); bl = mix(bl, 50 * tw, core * .92); }
      o[0] = r; o[1] = g; o[2] = bl; o[3] = 255;
    },
    callisto(x, y, z, lat, lon, o) {
      const base = fbm(x * 3 + 2, y * 3, z * 3, 7);
      const r = mix(62, 132, base), g = mix(55, 118, base), b = mix(50, 102, base); let add = 0;
      const s = n3(x * 38, y * 38, z * 38); if (s > .8) add += (s - .8) * 520;
      const s2 = n3(x * 95, y * 95, z * 95); if (s2 > .84) add += (s2 - .84) * 420;
      const pit = n3(x * 150, y * 150, z * 150); if (pit < .14) add -= 22;
      for (const c of BASINS) { const dd = Math.acos(clamp(x * c[0] + y * c[1] + z * c[2], -1, 1)) / c[3];
        if (dd < 1) add += (dd < .22 ? 80 : 0) + 30 * Math.cos(dd * 22) * (1 - dd); }
      o[0] = r + add; o[1] = g + add * .97; o[2] = b + add * .9; o[3] = 255;
    } };
  const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  const BANDS = [[0, '#5f5a58'], [.07, '#857666'], [.15, '#cdbb9f'], [.22, '#a5633b'], [.285, '#ead9bc'], [.36, '#d6bf9b'], [.43, '#ad6c45'], [.5, '#f1e5cd'],
    [.56, '#e3cfac'], [.62, '#975636'], [.68, '#c18a5b'], [.745, '#e2d1b3'], [.82, '#a78669'], [.9, '#84746a'], [1, '#625c5a']].map(b => [b[0], hex(b[1])]);
  const BASINS = [[.3, .5, .81, .34], [-.7, -.2, .68, .2], [.6, -.6, .52, .16], [-.2, .8, -.56, .22], [.9, .1, -.42, .15], [-.5, -.7, -.5, .18], [.1, -.3, .95, .12], [-.9, .3, .1, .14]].map(b => { const m = Math.hypot(b[0], b[1], b[2]); return [b[0] / m, b[1] / m, b[2] / m, b[3]]; });
  const SIZE = { earth: [1536, 768], clouds: [1536, 768], jupiter: [1280, 640], callisto: [1536, 768] };
  const maps = {}, waiting = {};
  /* ask for a planet's map; `then` is called when it is ready (straight away if it already is) */
  function map(name, then) {
    if (maps[name]) return then(maps[name]);
    if (waiting[name]) return waiting[name].push(then);
    waiting[name] = [then];
    paint(SIZE[name][0], SIZE[name][1], PAINT[name], t => { maps[name] = t; for (const f of waiting[name]) f(t); delete waiting[name]; });
  }

  /* ---------- a ball that can turn and be lit from any direction ----------
     It is redrawn a few rows at a time (work), so even a huge planet never makes the picture stutter. */
  function Sphere(R, tex, kind, tilt, clouds) {
    const D = 2 * R + 4, c = D / 2, n = D * D, cv = document.createElement('canvas'); cv.width = cv.height = D;
    const cx = cv.getContext('2d'), img = cx.createImageData(D, D), px = img.data;
    const NX = new Float32Array(n), NY = new Float32Array(n), NZ = new Float32Array(n), lonT = new Float32Array(n), rowF = new Float32Array(n), al = new Uint8Array(n);
    const ct = Math.cos(tilt), st = Math.sin(tilt), tw = tex.tw, th = tex.th, d = tex.d, cl = clouds ? clouds.d : null;
    for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
      const dx = (i + .5 - c) / R, dy = (j + .5 - c) / R, rr = Math.hypot(dx, dy), a = clamp((1 - rr) * R + .5, 0, 1), k = j * D + i;
      if (a <= 0) continue;
      const q = rr > .999 ? .999 / rr : 1, x = dx * q, y = dy * q, nz = Math.sqrt(1 - x * x - y * y), x1 = x * ct + y * st, y1 = -x * st + y * ct;
      NX[k] = x; NY[k] = y; NZ[k] = nz; lonT[k] = Math.atan2(x1, nz) / TAU * tw;
      rowF[k] = clamp((.5 + Math.asin(clamp(y1, -1, 1)) / Math.PI) * th - .5, 0, th - 1.001); al[k] = a * 255;
    }
    let row = D, P = null;
    function begin(rot, rot2, L) {
      const m = Math.hypot(L[0], L[1], L[2] + 1) || 1;
      P = { off: rot / TAU * tw, off2: (rot2 || 0) / TAU * tw, L, H: [L[0] / m, L[1] / m, (L[2] + 1) / m] }; row = 0;
    }
    function work(ms) {
      if (row >= D) return true;
      const t0 = performance.now(), L = P.L, H = P.H, off = P.off, off2 = P.off2;
      while (row < D) {
        for (let i = 0, k = row * D; i < D; i++, k++) {
          const a = al[k]; if (!a) continue;
          let u = (lonT[k] + off) % tw; if (u < 0) u += tw;
          const u0 = u | 0, fu = u - u0, u1 = u0 + 1 === tw ? 0 : u0 + 1, v = rowF[k], v0 = v | 0, fv = v - v0;
          const a00 = (v0 * tw + u0) * 4, a01 = (v0 * tw + u1) * 4, a10 = a00 + tw * 4, a11 = a01 + tw * 4;
          const w00 = (1 - fu) * (1 - fv), w01 = fu * (1 - fv), w10 = (1 - fu) * fv, w11 = fu * fv;
          let r = d[a00] * w00 + d[a01] * w01 + d[a10] * w10 + d[a11] * w11, g = d[a00 + 1] * w00 + d[a01 + 1] * w01 + d[a10 + 1] * w10 + d[a11 + 1] * w11, b = d[a00 + 2] * w00 + d[a01 + 2] * w01 + d[a10 + 2] * w10 + d[a11 + 2] * w11;
          const nx = NX[k], ny = NY[k], nz = NZ[k], df = nx * L[0] + ny * L[1] + nz * L[2], o = k * 4;
          if (kind === 'earth') {
            let u2 = (lonT[k] + off2) % tw; if (u2 < 0) u2 += tw;
            const c0 = u2 | 0, fc = u2 - c0, c1 = c0 + 1 === tw ? 0 : c0 + 1, b0 = (v0 * tw + c0) * 4, b1 = (v0 * tw + c1) * 4;
            const ca = (cl[b0] * (1 - fc) * (1 - fv) + cl[b1] * fc * (1 - fv) + cl[b0 + tw * 4] * (1 - fc) * fv + cl[b1 + tw * 4] * fc * fv) / 255;
            const l = clamp(df * 1.5 + .08, 0, 1), flag = d[fu < .5 ? a00 + 3 : a01 + 3], one = 1 - nz, f = one * one * one * Math.min(1, l * 1.3 + .04);
            let sp = 0; if (flag === 0) { let h = nx * H[0] + ny * H[1] + nz * H[2]; if (h > .93) { h *= h; h *= h; h *= h; h *= h; h *= h; h *= h; sp = h * 230 * (1 - ca); } }
            /* a warm band where day meets night: this is the sunrise and sunset line */
            const dusk = df > -.12 && df < .16 ? (1 - Math.abs(df - .02) / .14) * .5 : 0, wr = 1 + dusk * .5, wb = 1 - dusk * .45;
            r = ((r * (1 - ca) + 246 * ca) * (.02 + l) + sp) * wr + 80 * f; g = (g * (1 - ca) + 248 * ca) * (.02 + l) + sp + 150 * f; b = ((b * (1 - ca) + 252 * ca) * (.03 + l) + sp) * wb + 255 * f;
            if (l < .12) { const cw = (d[a00 + 3] === 255 ? w00 : 0) + (d[a01 + 3] === 255 ? w01 : 0) + (d[a10 + 3] === 255 ? w10 : 0) + (d[a11 + 3] === 255 ? w11 : 0);
              if (cw > 0) { const c2 = (.12 - l) / .12 * (1 - ca) * cw; r += 255 * c2; g += 190 * c2; b += 110 * c2; } }
          } else if (kind === 'gas') { const l = clamp(df * 1.35 + .1, 0, 1) * (.5 + .5 * nz) + .012; r *= l; g *= l; b *= l; }
          else { const l = clamp(df * 1.7 + .03, 0, 1) + .035; r *= l; g *= l; b *= l * 1.04; }      // a little glow from Jupiter keeps the night side from going pure black
          px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
        }
        row++;
        if ((row & 7) === 0 && performance.now() - t0 > ms) return false;
      }
      cx.putImageData(img, 0, 0); return true;
    }
    return { cv, R, D, begin, work, get busy() { return row < D; } };
  }
  return { map, Sphere, clamp, mix, smooth, n3, fbm, TAU };
})();
