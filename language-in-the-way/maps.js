// The small maps: globes (the whole-sphere grid), zoomed globes (a grid over the cap they show) and flat lon/lat
// windows (their own grid), each density decoded from window.MAPS. PV.mini(canvas, key) draws window.MAPS[key] once the canvas is near the viewport.
(function () {
  'use strict';
  var PV = window.PV, M = window.MAPS, LAND = window.LAND;
  if (!PV || !M || !LAND) return;
  var RAD = Math.PI / 180, col = PV.col, STEP = window.SITE.step;
  var GW = Math.round(360 / STEP), GH = Math.round(180 / STEP);
  var live = [], seen = null, sized = null;

  // ring bounding boxes, to skip what a window cannot show
  var BOX = LAND.rings.map(function (r) {
    var a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (var i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); c = Math.min(c, r[i + 1]); d = Math.max(d, r[i + 1]); }
    return [a / 100, b / 100, c / 100, d / 100];
  });
  var GRAT = (function () {
    var g = [], a, b, l;
    for (a = -180; a < 180; a += 30) { l = []; for (b = -85; b <= 85; b += 5) l.push(b, a); g.push(l); }
    for (a = -60; a <= 60; a += 30) { l = []; for (b = -180; b <= 180; b += 5) l.push(a, b); g.push(l); }
    return g;
  })();

  function grid(s) { return s.g || (s.g = PV.decode(s.z, !s.n ? GW * GH : s.k === 'z' ? s.n[0] * s.n[1] + GW * GH : s.n[0] * s.n[1])); }
  // the density in its lane's ramp, as the large globes: at(px, py) (css pixels in the box) gives the grid
  // position [u, v] (cell centres at integers, rows from the south) or null; bilinear between cells
  var off = document.createElement('canvas');
  function paint(x, s, X0, Y0, w, h, dpr, at) {
    var N = Math.max(1, Math.round(w * dpr)), Hn = Math.max(1, Math.round(h * dpr));
    off.width = N; off.height = Hn;
    var o = off.getContext('2d'), im = o.createImageData(N, Hn), d = im.data, g = grid(s), lut = PV.ramp(s.lane);
    var nx0 = s.n ? s.n[0] : GW, ny0 = s.n ? s.n[1] : GH, wrap0 = !s.n || (s.k === 'z' && s.e[1] - s.e[0] >= 359.9);
    for (var py = 0; py < Hn; py++) {
      for (var px = 0; px < N; px++) {
        var q = at((px + 0.5) / dpr, (py + 0.5) / dpr);
        if (!q) continue;
        var whole = q[2] === 1, nx = whole ? GW : nx0, ny = whole ? GH : ny0, wrap = whole || wrap0, base = whole ? nx0 * ny0 : 0;
        var j0 = Math.floor(q[0]), fu = q[0] - j0, i0 = Math.floor(q[1]), fw = q[1] - i0, j1 = j0 + 1, i1 = i0 + 1;
        if (wrap) { j0 = (j0 % nx + nx) % nx; j1 = (j1 % nx + nx) % nx; }
        else { if (j0 < 0) j0 = 0; if (j1 > nx - 1) j1 = nx - 1; if (j0 > nx - 1) j0 = nx - 1; }
        if (i0 < 0) i0 = 0; if (i1 > ny - 1) i1 = ny - 1; if (i0 > ny - 1) i0 = ny - 1;
        var v = (g[base + i0 * nx + j0] * (1 - fu) + g[base + i0 * nx + j1] * fu) * (1 - fw) + (g[base + i1 * nx + j0] * (1 - fu) + g[base + i1 * nx + j1] * fu) * fw;
        if (v < 0.5) continue;
        var k = (v | 0) * 4, a = (py * N + px) * 4;
        d[a] = lut[k]; d[a + 1] = lut[k + 1]; d[a + 2] = lut[k + 2]; d[a + 3] = lut[k + 3];
      }
    }
    o.putImageData(im, 0, 0);
    x.drawImage(off, X0, Y0, w, h);
  }
  function setup(cv) {
    var w = cv.pvBox || cv.clientWidth, h = cv.pvBox || cv.clientHeight, dpr = cv.pvBox ? 2 : Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return null;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    var x = cv.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    x.lineJoin = 'round'; x.lineCap = 'round';
    return { x: x, w: w, h: h, dpr: dpr };
  }
  function plus(x, X, Y, r) {
    [[col.surface, Math.max(4, r * 0.6)], [col.truth || col.ink, Math.max(1.8, r * 0.27)]].forEach(function (s) {
      x.strokeStyle = s[0]; x.lineWidth = s[1]; x.beginPath();
      x.moveTo(X - r, Y); x.lineTo(X + r, Y); x.moveTo(X, Y - r); x.lineTo(X, Y + r); x.stroke();
    });
  }
  function ring(x, X, Y, r, c) {
    [[col.surface, 4.5], [c, 2]].forEach(function (s) {
      x.strokeStyle = s[0]; x.lineWidth = s[1]; x.beginPath(); x.arc(X, Y, r, 0, 2 * Math.PI); x.stroke();
    });
  }
  // the most likely place P (a ring) and the true location T (a cross on a pixel's centre); one centre for both when they are within 2 px
  function marks(x, P, T, rp, rt, c) {
    var k = x.getTransform().a;
    if (T) T = [(Math.round(T[0] * k - 0.5) + 0.5) / k, (Math.round(T[1] * k - 0.5) + 0.5) / k];
    if (P && T && Math.abs(P[0] - T[0]) < 2 && Math.abs(P[1] - T[1]) < 2) P = T;
    if (P) ring(x, P[0], P[1], rp, c);
    if (T) plus(x, T[0], T[1], rt);
  }

  // ---- a globe, orthographic, the density as a relief (PV.relief); zoomed globes ('z': c = [lat, lon, zoom]) are seen from RL.tilt below their centre
  var RL = PV.relief;
  // the byte (0..255) at (lat, lon) as the relief reads it: on the cap's grid, past it on the whole grid
  function sampler(s) {
    var g = grid(s), e = s.k === 'z' ? s.e : null, nx0 = s.n ? s.n[0] : GW, ny0 = s.n ? s.n[1] : GH;
    var dlo = e && (e[1] - e[0]) / nx0, dla = e && (e[3] - e[2]) / ny0, wrap0 = e && e[1] - e[0] >= 359.9;
    return function (lat, lon) {
      if (e) {
        var a = (((lon - e[0]) % 360) + 360) % 360 / dlo - 0.5, b = (lat - e[2]) / dla - 0.5;
        if ((wrap0 || (a >= 0 && a <= nx0 - 1)) && b >= 0 && b <= ny0 - 1) return RL.at(g, 0, nx0, ny0, a, b, wrap0);
      }
      return RL.at(g, e ? nx0 * ny0 : 0, GW, GH, (lon + 180) / STEP - 0.5, (lat + 90) / STEP - 0.5, true);
    };
  }
  function globe(cv, s) {
    var g = setup(cv);
    if (!g) return;
    var V = cv.pvView, zm = V[2], x = g.x, C = Math.min(g.w, g.h), cx = g.w / 2, cy = g.h / 2, R = (C / 2 - 1) * zm * (s.k === 'g' && s.r ? RL.fit : 1), i;
    var tilt = RL.tilt * Math.max(0, Math.min(1, zm - 1)), la = V[0] * RAD, lo = V[1] * RAD, ct = Math.cos(tilt), st = Math.sin(tilt);
    cv.pvR = R;
    var az = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    var rt = [-Math.sin(lo), Math.cos(lo), 0];
    var ay = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)];
    var vw = [ct * az[0] - st * ay[0], ct * az[1] - st * ay[1], ct * az[2] - st * ay[2]];  // towards the camera
    var up = [st * az[0] + ct * ay[0], st * az[1] + ct * ay[1], st * az[2] + ct * ay[2]];
    var oy = st, O = [st * up[0], st * up[1], st * up[2]], scy = cy + oy * R;  // the view's centre in the frame's, the sphere's centre on screen
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function projU(P) { return [dot(P, rt) - dot(O, rt), dot(P, up) - oy, dot(P, vw)]; }
    function proj(lat, lon) { var a = lat * RAD, b = lon * RAD, c = Math.cos(a); return projU([c * Math.cos(b), c * Math.sin(b), Math.sin(a)]); }
    function poly(pts, closed, deg) {
      var seen = false, pen = false, out = [];
      for (var a = 0; a < pts.length; a += 2) {
        var p = deg ? proj(pts[a], pts[a + 1]) : proj(pts[a + 1] / 100, pts[a] / 100);
        if (closed) {
          if (p[2] > 0) seen = true;
          else { var yy = p[1] + oy, n = Math.sqrt(p[0] * p[0] + yy * yy) || 1; p[0] /= n; p[1] = yy / n - oy; }  // behind the limb: on the limb
          out.push(cx + p[0] * R, cy - p[1] * R);
        } else {
          if (p[2] <= 0) { pen = false; continue; }
          if (pen) x.lineTo(cx + p[0] * R, cy - p[1] * R); else x.moveTo(cx + p[0] * R, cy - p[1] * R);
          pen = true;
        }
      }
      if (!closed || !seen) return;
      x.moveTo(out[0], out[1]);
      for (var b = 2; b < out.length; b += 2) x.lineTo(out[b], out[b + 1]);
      x.closePath();
    }
    // the ground: ocean, land, borders, graticule, coasts, on the unit sphere
    x.save();
    x.beginPath(); x.arc(cx, scy, R, 0, 2 * Math.PI); x.fillStyle = col.ocean; x.fill(); x.clip();
    x.beginPath(); for (i = 0; i < LAND.rings.length; i++) poly(LAND.rings[i], true);
    x.fillStyle = col.land; x.fill();
    x.beginPath(); for (i = 0; i < LAND.borders.length; i++) poly(LAND.borders[i], false);
    x.strokeStyle = col.borders; x.lineWidth = 0.5; x.stroke();
    x.beginPath(); for (i = 0; i < GRAT.length; i++) poly(GRAT[i], false, true);
    x.strokeStyle = col.graticule; x.lineWidth = 0.8; x.stroke();
    x.beginPath(); for (i = 0; i < LAND.coast.length; i++) poly(LAND.coast[i], false);
    x.strokeStyle = col.coast; x.lineWidth = 0.6; x.stroke();
    x.restore();
    x.beginPath(); x.arc(cx, scy, R - 0.4, 0, 2 * Math.PI); x.strokeStyle = col.coast; x.lineWidth = 0.8; x.stroke();
    // the density on the ground, raised and lit
    var look = sampler(s), Hh = s.r ? RL.height(zm) : 0, sc = s.r ? s.r / 254 : 0;
    var e = s.k === 'z' ? s.e : null, dpr = g.dpr, gd = grid(s), ne = e ? s.n[0] * s.n[1] : 0;
    if (!RL.draw(x, { rt: rt, up: up, vw: vw, O: O, oy: oy, cx: cx * dpr, cy: cy * dpr, R: R * dpr, h: Hh },
      [{ key: s, whole: e ? gd.subarray(ne) : gd, cap: e ? { g: gd.subarray(0, ne), n: s.n, e: e } : null, lut: PV.ramp(s.lane), sc: sc }])) {  // no WebGL 2: the density flat on the ground
      Hh = 0;
      var dlo = e && (e[1] - e[0]) / s.n[0], dla = e && (e[3] - e[2]) / s.n[1];
      paint(x, s, 0, 0, g.w, g.h, dpr, function (px, py) {
        var u = (px - cx) / R, v = (cy - py) / R, q0 = O[0] + u * rt[0] + v * up[0], q1 = O[1] + u * rt[1] + v * up[1], q2 = O[2] + u * rt[2] + v * up[2];
        var r2 = q0 * q0 + q1 * q1 + q2 * q2;
        if (r2 >= 1) return null;
        var sk = Math.sqrt(1 - r2), lat = Math.asin(Math.max(-1, Math.min(1, q2 + sk * vw[2]))) / RAD, lon = Math.atan2(q1 + sk * vw[1], q0 + sk * vw[0]) / RAD;
        if (!e) return [(lon + 180) / STEP - 0.5, (lat + 90) / STEP - 0.5];
        var a = (((lon - e[0]) % 360) + 360) % 360 / dlo - 0.5, b = (lat - e[2]) / dla - 0.5;
        return a >= 0 && a <= s.n[0] - 1 && b >= 0 && b <= s.n[1] - 1 ? [a, b] : [(lon + 180) / STEP - 0.5, (lat + 90) / STEP - 0.5, 1];
      });
    }
    var mk = Math.max(3.5, Math.min(6, C / 22)), pp;
    if (zm > 1) mk = Math.max(4, Math.min(6.5, C / 18));
    if (s.mk) mk *= s.mk;  // larger marks (a thumbnail)
    function lift(lat, lon) {  // a mark on the relief
      var h = 1 + Hh * RL.f(look(lat, lon), sc), a = lat * RAD, b2 = lon * RAD, c = Math.cos(a);
      return projU([h * c * Math.cos(b2), h * c * Math.sin(b2), h * Math.sin(a)]);
    }
    function seen(q) { pp = q && lift(q[0], q[1]); return pp && pp[2] > 0 ? [cx + pp[0] * R, cy - pp[1] * R] : null; }
    marks(x, seen(s.p), seen(s.t), mk, mk, col[s.lane]);
  }

  // ---- a flat window: a lon/lat window, at true shape (lon shrunk by the cosine of its middle latitude)
  function flat(cv, s) {
    var g = setup(cv);
    if (!g) return;
    var x = g.x, W = g.w, H = g.h, e = s.e, i, o;
    var lc = (e[0] + e[1]) / 2, fc = (e[2] + e[3]) / 2, cs = Math.cos(fc * RAD);
    var k = W / ((e[1] - e[0]) * cs), yc = H / 2;
    // the window is taller than the frame: centred, then moved to keep the truth in view
    if (s.t) {
      var ty = H / 2 + (fc - s.t[0]) * k, m = Math.min(16, H / 4);
      if (ty < m) yc += m - ty; else if (ty > H - m) yc -= ty - (H - m);
      var top = yc - (e[3] - fc) * k, bot = yc + (fc - e[2]) * k;  // not past the window's own edges
      if (top > 0 && bot > H) yc -= Math.min(top, bot - H); else if (bot < H && top < 0) yc += Math.min(H - bot, -top);
    }
    function X(lon) { return W / 2 + (lon - lc) * cs * k; }
    function Y(lat) { return yc + (fc - lat) * k; }
    var lonL = lc - W / 2 / (cs * k), lonR = lc + W / 2 / (cs * k), latT = fc + yc / k, latB = fc - (H - yc) / k;
    var shifts = [-360, 0, 360].filter(function (d) { return lonR > -180 + d && lonL < 180 + d; });
    function line(pts, d) {
      for (var a = 0; a < pts.length; a += 2) {
        var px = X(pts[a] / 100 + d), py = Y(pts[a + 1] / 100);
        if (a) x.lineTo(px, py); else x.moveTo(px, py);
      }
    }
    x.fillStyle = col.ocean; x.fillRect(0, 0, W, H);
    x.beginPath();
    shifts.forEach(function (d) {
      for (i = 0; i < LAND.rings.length; i++) {
        var b = BOX[i];
        if (b[1] + d < lonL || b[0] + d > lonR || b[3] < latB || b[2] > latT) continue;
        line(LAND.rings[i], d); x.closePath();
      }
    });
    x.fillStyle = col.land; x.fill();
    x.beginPath(); shifts.forEach(function (d) { for (i = 0; i < LAND.borders.length; i++) line(LAND.borders[i], d); });
    x.strokeStyle = col.borders; x.lineWidth = 0.6; x.stroke();
    var dlon = (e[1] - e[0]) / s.n[0], dlat = (e[3] - e[2]) / s.n[1];
    paint(x, s, 0, 0, W, H, g.dpr, function (px, py) {
      var lon = lc + (px - W / 2) / (cs * k), lat = fc + (yc - py) / k;
      return [(((lon - e[0]) % 360 + 360) % 360) / dlon - 0.5, (lat - e[2]) / dlat - 0.5];
    });
    x.beginPath(); shifts.forEach(function (d) { for (i = 0; i < LAND.coast.length; i++) line(LAND.coast[i], d); });
    x.strokeStyle = col.coast; x.lineWidth = 0.7; x.stroke();
    function at(q) {
      if (!q) return null;
      o = q[1]; while (o - lc > 180) o -= 360; while (o - lc < -180) o += 360;
      return [X(o), Y(q[0])];
    }
    marks(x, at(s.p), at(s.t), Math.max(3, Math.min(5, W / 32)), Math.max(4, Math.min(6, W / 30)), col[s.lane]);
  }

  function home(cv) { var s = cv.pvMap; cv.pvView = s.k === 'z' ? s.c.slice() : s.k === 'g' ? [s.c[0], s.c[1], 1] : null; }
  function redraw(cv) { if (!cv.pvRaf) cv.pvRaf = requestAnimationFrame(function () { cv.pvRaf = 0; draw(cv); }); }
  function turnable(cv) {
    var drag = null;
    cv.classList.add('turn');
    cv.addEventListener('pointerdown', function (e) {
      if (!cv.pvView) return;
      drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); cv.classList.add('drag');
    });
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var V = cv.pvView, k = 180 / Math.PI / (cv.pvR || 100);
      V[1] = ((V[1] - (e.clientX - drag[0]) * k + 540) % 360) - 180;
      V[0] = Math.max(-88, Math.min(88, V[0] + (e.clientY - drag[1]) * k));
      drag = [e.clientX, e.clientY];
      redraw(cv);
    });
    function drop() { drag = null; cv.classList.remove('drag'); }
    cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
    PV.wheelGate(cv);
    cv.addEventListener('wheel', function (e) {
      if (!cv.pvView || !PV.wheelOK(cv, e)) return;
      e.preventDefault();
      cv.pvView[2] = Math.max(1, Math.min(60, cv.pvView[2] * Math.exp(-e.deltaY * 0.0015)));
      redraw(cv);
    }, { passive: false });
    cv.addEventListener('dblclick', function () { if (cv.pvView) { home(cv); redraw(cv); } });
  }
  function draw(cv) {
    var s = cv.pvMap;
    if (!s) return;
    (s.k === 'f' ? flat : globe)(cv, s);
    cv.pvW = cv.clientWidth;
  }
  if ('IntersectionObserver' in window) {
    seen = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { seen.unobserve(en.target); en.target.pvOn = true; draw(en.target); } });
    }, { rootMargin: '300px' });
  }
  if (window.ResizeObserver) {
    sized = new ResizeObserver(function (es) {
      es.forEach(function (en) { var c = en.target; if (c.pvOn && c.clientWidth && c.clientWidth !== c.pvW) draw(c); });
    });
  }
  // a canvas for MAPS[key]: drawn when it nears the viewport, again when it resizes or the theme changes
  PV.mini = function (key, cls, label, parent) {
    var s = M[key];
    var cv = PV.el('canvas', { 'class': cls, role: 'img', 'aria-label': label }, parent);
    if (!s) return cv;
    cv.pvMap = s;
    home(cv);
    if (s.k !== 'f') turnable(cv);
    live.push(cv);
    if (seen) seen.observe(cv); else { cv.pvOn = true; requestAnimationFrame(function () { draw(cv); }); }
    if (sized) sized.observe(cv);
    return cv;
  };
  // the same canvas, another map (the A-D gallery); a grid decoded ahead, so the switch is instant
  PV.remap = function (cv, key, label) {
    var s = M[key];
    if (!s || !cv.pvMap) return;
    cv.pvMap = s;
    home(cv);
    if (label) cv.setAttribute('aria-label', label);
    if (cv.pvOn) draw(cv);
  };
  PV.prefetch = function (key) { if (M[key]) grid(M[key]); };
  // a globe of the map s, px wide, drawn off the page (zoom: closer, seen from below its centre): a data URL for an SVG image
  PV.snap = function (s, px, zoom) {
    var cv = document.createElement('canvas');
    cv.pvBox = px; cv.pvMap = s; home(cv); cv.pvView[2] = zoom || 1; globe(cv, s);
    return cv.toDataURL();
  };
  // a 1-degree globe map made to show at a small size: smoothed over the land only (sig degrees; what lies at sea is not drawn),
  // the cells within span nats of its peak, the colour on a gamma curve; z its bytes over r nats
  var landG = null;
  function landGrid() {  // the land fraction of each cell, from the coastlines (4 x 4 samples a cell)
    if (landG) return landG;
    var k = 4, cv = document.createElement('canvas'), x, px, i, j;
    cv.width = GW * k; cv.height = GH * k; x = cv.getContext('2d'); x.beginPath();
    LAND.rings.forEach(function (r) {
      for (var a = 0; a < r.length; a += 2) { var X = (r[a] / 100 + 180) / STEP * k, Y = (90 - r[a + 1] / 100) / STEP * k; if (a) x.lineTo(X, Y); else x.moveTo(X, Y); }
      x.closePath();
    });
    x.fill(); px = x.getImageData(0, 0, GW * k, GH * k).data; landG = new Float64Array(GW * GH);
    for (i = 0; i < GH * k; i++) for (j = 0; j < GW * k; j++) landG[(GH - 1 - Math.floor(i / k)) * GW + Math.floor(j / k)] += px[(i * GW * k + j) * 4 + 3] / 255 / (k * k);
    return landG;
  }
  function blur(d, sig) {  // a Gaussian of sig degrees on the sphere: wider in cells toward the poles, wrapped in longitude
    var W = GW, H = GH, e = new Float64Array(W * H), o = new Float64Array(W * H), i, j, q;
    function kern(sd) { var n = Math.max(1, Math.ceil(2.5 * sd)), w = [], t = 0; for (q = -n; q <= n; q++) { w.push(Math.exp(-q * q / (2 * sd * sd))); t += w[w.length - 1]; } return w.map(function (x) { return x / t; }); }
    for (i = 0; i < H; i++) {
      var w = kern(Math.min(60, sig / STEP / Math.max(0.05, Math.cos((-90 + (i + 0.5) * STEP) * RAD)))), n = (w.length - 1) / 2;
      for (j = 0; j < W; j++) { var a = 0; for (q = -n; q <= n; q++) a += w[q + n] * d[i * W + (j + q + W) % W]; e[i * W + j] = a; }
    }
    var v = kern(sig / STEP), nv = (v.length - 1) / 2;
    for (i = 0; i < H; i++) for (j = 0; j < W; j++) { var c = 0; for (q = -nv; q <= nv; q++) c += v[q + nv] * e[Math.min(H - 1, Math.max(0, i + q)) * W + j]; o[i * W + j] = c; }
    return o;
  }
  PV.vivid = function (z, r, sig, span, gamma) {
    var n = GW * GH, b = PV.decode(z, n), L = landGrid(), d = new Float64Array(n), out = new Uint8Array(n), i, top = 0;
    for (i = 0; i < n; i++) d[i] = b[i] ? Math.exp((b[i] - 255) / 254 * r) * L[i] : 0;
    var m = blur(d, sig), l = blur(L, sig);
    for (i = 0; i < n; i++) { d[i] = l[i] > 1e-3 ? m[i] / l[i] * L[i] : 0; if (d[i] > top) top = d[i]; }
    for (i = 0; i < n; i++) {
      var x = d[i] > 0 ? 1 + Math.log(d[i] / top) / span : 0;
      if (x > 0) out[i] = Math.max(1, Math.min(255, Math.round(1 + 254 * Math.pow(x, gamma))));
    }
    return { g: out, r: span * gamma };
  };
  PV.onTheme.push(function () { live.forEach(function (c) { if (c.pvOn) draw(c); }); });
  window.addEventListener('beforeprint', function () { live.forEach(function (c) { if (!c.pvOn) { c.pvOn = true; if (seen) seen.unobserve(c); draw(c); } }); });
})();
