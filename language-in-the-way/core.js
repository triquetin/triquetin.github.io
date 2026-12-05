// shared by the tabs: helpers, the tooltip, the globe
(function () {
  'use strict';
  var PV = window.PV = {}, LAND = window.LAND, STEP = window.SITE.step;
  var W = Math.round(360 / STEP), H = Math.round(180 / STEP);
  var NS = 'http://www.w3.org/2000/svg', RAD = Math.PI / 180;
  var reduce = false;

  function $(id) { return document.getElementById(id); }
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function rgb(hex) { return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]; }
  PV.$ = $; PV.css = css; PV.reduce = reduce; PV.current = 'layers';
  PV.hash = {};  // index.html#tab=lora&on=1&d=picker opens a state
  location.hash.replace(/^#/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) PV.hash[p[0]] = p[1] || ''; });
  PV.svg = function (tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };
  PV.el = function (tag, attrs, parent, text) {
    var e = document.createElement(tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };
  PV.fmt = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };

  // bytes 1..255 = log density from 3x uniform to the peak, run-length coded
  PV.decode = function (z) {
    var bin = atob(z), g = new Uint8Array(W * H), p = 0, i = 0;
    while (p < bin.length) {
      i += bin.charCodeAt(p) | (bin.charCodeAt(p + 1) << 8);
      var n = bin.charCodeAt(p + 2);
      p += 3;
      for (var k = 0; k < n; k++) g[i++] = bin.charCodeAt(p++);
    }
    return g;
  };

  var tipE = $('tip');
  PV.move = function (e) { tipE.style.left = Math.min(window.innerWidth - tipE.offsetWidth - 8, e.clientX + 12) + 'px'; tipE.style.top = (e.clientY - 34) + 'px'; };
  PV.tip = function (e, text) { tipE.textContent = text; tipE.hidden = false; PV.move(e); };
  PV.untip = function () { tipE.hidden = true; };
  PV.hint = function (node, text) {
    node.addEventListener('pointerenter', function (e) { PV.tip(e, typeof text === 'function' ? text() : text); });
    node.addEventListener('pointermove', PV.move);
    node.addEventListener('pointerleave', PV.untip);
  };

  // the wheel zooms once the element is clicked (until the pointer leaves) or with Ctrl; else the page scrolls
  PV.wheelGate = function (el) {
    el.addEventListener('pointerdown', function () { el.pvWheel = true; });
    el.addEventListener('pointerleave', function () { el.pvWheel = false; });
  };
  PV.wheelOK = function (el, e) { return el.pvWheel || e.ctrlKey || e.metaKey; };

  var col = PV.col = {};
  PV.colours = function () {
    ['ocean', 'land', 'coast', 'borders', 'graticule', 'ink', 'truth', 'surface', 'muted', 'img', 'imgb', 'txt', 'zs', 'learned', 'cka', 'nn', 'coord', 'place'].forEach(function (k) { col[k] = css('--' + k); });
  };
  PV.colours();

  // ---- a view shared by the globes that turn together
  function View(lat, lon) { this.lat = lat; this.lon = lon; this.zoom = 1; this.subs = []; this.anim = 0; }
  View.prototype.changed = function () { for (var i = 0; i < this.subs.length; i++) this.subs[i].invalidate(); };
  View.prototype.turn = function (lat, lon, ms, zoom) {
    var v = this, lat0 = v.lat, lon0 = v.lon, z0 = v.zoom, z1 = zoom || 1, t0 = null;
    var dlon = ((lon - lon0 + 540) % 360) - 180, lat1 = Math.max(-70, Math.min(70, lat));
    cancelAnimationFrame(v.anim);
    function frame(now) {
      if (t0 == null) t0 = now;
      var t = reduce ? 1 : Math.min(1, (now - t0) / (ms || 520)), e = t * t * (3 - 2 * t);
      v.lat = lat0 + (lat1 - lat0) * e; v.lon = lon0 + dlon * e; v.zoom = z0 + (z1 - z0) * e;
      v.changed();
      if (t < 1) v.anim = requestAnimationFrame(frame);
    }
    v.anim = requestAnimationFrame(frame);
  };
  View.prototype.zoomBy = function (f) { this.zoom = Math.max(1, Math.min(16, this.zoom * f)); this.changed(); };
  PV.View = View;

  var GRAT = (function () {
    var g = [], a, b, l;
    for (a = -150; a <= 180; a += 30) { l = []; for (b = -85; b <= 85; b += 5) l.push(b, a); g.push(l); }
    for (a = -60; a <= 60; a += 30) { l = []; for (b = -180; b <= 180; b += 5) l.push(a, b); g.push(l); }
    return g;
  })();
  function arc(a, b) {  // the great circle from a to b, as lat, lon pairs
    var p = [a, b].map(function (q) { var la = q[0] * RAD, lo = q[1] * RAD; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; });
    var w = Math.acos(Math.max(-1, Math.min(1, p[0][0] * p[1][0] + p[0][1] * p[1][1] + p[0][2] * p[1][2]))), out = [];
    if (w < 1e-6) return out;
    for (var i = 0; i <= 48; i++) {
      var t = i / 48, s0 = Math.sin((1 - t) * w) / Math.sin(w), s1 = Math.sin(t * w) / Math.sin(w);
      var v = [s0 * p[0][0] + s1 * p[1][0], s0 * p[0][1] + s1 * p[1][1], s0 * p[0][2] + s1 * p[1][2]];
      out.push(Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD, Math.atan2(v[1], v[0]) / RAD);
    }
    return out;
  }

  // ---- the globe: an orthographic view of a density, its peak and the true location
  function Globe(canvas, view, opts) {
    var g = this;
    g.c = canvas; g.x = canvas.getContext('2d'); g.view = view; g.o = opts || {};
    g.d = document.createElement('canvas'); g.dx = g.d.getContext('2d');
    g.layers = []; g.lane = 'img'; g.truth = null; g.mode = null; g.C = 0; g.dpr = 1; g.raf = 0; g.anim = 0;
    if (g.o.flat) {
      g.f = g.o.flat; g.fx = g.f.getContext('2d');
      g.fc = document.createElement('canvas'); g.fc.width = W; g.fc.height = H; g.fcx = g.fc.getContext('2d');
      g.f.addEventListener('click', function (e) {
        var r = g.f.getBoundingClientRect();
        view.lon = (e.clientX - r.left) / r.width * 360 - 180;
        view.lat = Math.max(-88, Math.min(88, 90 - (e.clientY - r.top) / r.height * 180));
        view.changed();
      });
    }
    view.subs.push(g);
    var drag = null;
    canvas.addEventListener('pointerdown', function (e) { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); canvas.classList.add('drag'); cancelAnimationFrame(view.anim); });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var k = 180 / Math.PI / g.radius();
      view.lon = ((view.lon - (e.clientX - drag[0]) * k + 540) % 360) - 180;
      view.lat = Math.max(-88, Math.min(88, view.lat + (e.clientY - drag[1]) * k));
      drag = [e.clientX, e.clientY];
      view.changed();
    });
    function drop() { drag = null; canvas.classList.remove('drag'); }
    canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
    PV.wheelGate(canvas);
    canvas.addEventListener('wheel', function (e) { if (!PV.wheelOK(canvas, e)) return; e.preventDefault(); view.zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(function () { g.resize(); }).observe(canvas);
    else window.addEventListener('resize', function () { g.resize(); });
  }
  Globe.prototype.radius = function () { return (this.C / 2 - 8) * this.view.zoom; };
  // a colour ramp from --<lane>-lo to --<lane>-hi, transparent at the floor
  function ramp(lane) {
    var lo = rgb(css('--' + lane + '-lo')), hi = rgb(css('--' + lane + '-hi')), lut = new Uint8ClampedArray(1024);
    for (var q = 0; q < 256; q++) {
      var t = Math.pow(q / 255, 0.85);
      lut[q * 4] = lo[0] + (hi[0] - lo[0]) * t;
      lut[q * 4 + 1] = lo[1] + (hi[1] - lo[1]) * t;
      lut[q * 4 + 2] = lo[2] + (hi[2] - lo[2]) * t;
      lut[q * 4 + 3] = 255 * Math.min(1, q / 10) * (0.34 + 0.6 * t);
    }
    return lut;
  }
  Globe.prototype.theme = function () {
    this.layers.forEach(function (L) { L.lut = ramp(L.lane); });
    this.invalidate();
  };
  Globe.prototype.resize = function () {
    var g = this;
    g.dpr = window.devicePixelRatio || 1;
    g.C = g.c.clientWidth;
    if (!g.C) return;
    g.c.width = g.c.height = Math.round(g.C * g.dpr);
    g.d.width = g.d.height = Math.min(g.o.max || 460, Math.round(g.C));
    if (g.f) { g.f.width = Math.round(g.f.clientWidth * g.dpr); g.f.height = Math.round(g.f.clientHeight * g.dpr); }
    g.draw();
  };
  Globe.prototype.invalidate = function () {
    var g = this;
    if (g.raf) return;
    g.raf = requestAnimationFrame(function () { g.raf = 0; g.draw(); });
  };
  // the map morphs to `bytes` (a decoded grid, or null for none); o: lane, truth, mode, ms
  Globe.prototype.show = function (bytes, o) {
    return this.showMany(bytes ? [{ bytes: bytes, lane: o.lane }] : [], o);
  };
  // several densities at once, each {bytes, lane}; layer k morphs from the layer k shown before
  Globe.prototype.showMany = function (list, o) {
    var g = this, t0 = null;
    g.truth = o.truth; g.mode = o.mode; g.lane = o.lane || (list[0] && list[0].lane) || g.lane;
    var old = g.layers, gone = [];
    g.layers = list.map(function (s, k) {
      var prev = old[k], same = prev && prev.lane === s.lane;
      if (prev && !same) gone.push(prev);
      var from = same ? new Float32Array(prev.cur) : new Float32Array(W * H);
      return { cur: from.slice(), from: from, to: s.bytes, lane: s.lane, lut: same ? prev.lut : ramp(s.lane) };
    });
    var fading = gone.concat(old.slice(list.length)).map(function (L) { return { cur: L.cur, from: new Float32Array(L.cur), to: null, lane: L.lane, lut: L.lut }; });
    var all = g.layers.concat(fading);
    g.drawn = all;
    cancelAnimationFrame(g.anim);
    function frame(now) {
      if (t0 == null) t0 = now;
      var t = reduce ? 1 : Math.min(1, (now - t0) / (o.ms || 260)), e = t * t * (3 - 2 * t);
      all.forEach(function (L) {
        for (var i = 0; i < L.cur.length; i++) L.cur[i] = L.from[i] + ((L.to ? L.to[i] : 0) - L.from[i]) * e;
      });
      if (t >= 1) g.drawn = g.layers;
      g.invalidate();
      if (t < 1) g.anim = requestAnimationFrame(frame);
    }
    g.anim = requestAnimationFrame(frame);
  };
  // the layers' colour at grid value(s): one pixel, src over dst
  function blend(d, o, lut, q) {
    var k = (q | 0) * 4, a = lut[k + 3] / 255;
    if (a <= 0) return;
    var b = d[o + 3] / 255, out = a + b * (1 - a);
    d[o] = (lut[k] * a + d[o] * b * (1 - a)) / out;
    d[o + 1] = (lut[k + 1] * a + d[o + 1] * b * (1 - a)) / out;
    d[o + 2] = (lut[k + 2] * a + d[o + 2] * b * (1 - a)) / out;
    d[o + 3] = out * 255;
  }
  Globe.prototype.draw = function () {
    var g = this, v = g.view, C = g.C;
    if (!C) return;
    var la = v.lat * RAD, lo = v.lon * RAD;
    var az = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    var ax = [-Math.sin(lo), Math.cos(lo), 0];
    var ay = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)];
    function proj(lat, lon) {
      var a = lat * RAD, b = lon * RAD, c = Math.cos(a), x = c * Math.cos(b), y = c * Math.sin(b), z = Math.sin(a);
      return [x * ax[0] + y * ax[1], x * ay[0] + y * ay[1] + z * ay[2], x * az[0] + y * az[1] + z * az[2]];
    }
    var cx = C / 2, cy = C / 2, R = g.radius(), ctx = g.x, i;

    // the density: each pixel of the disc back to its grid cell, bilinear
    var N = g.d.width, im = g.dx.createImageData(N, N), d = im.data, Rn = R * N / C, h = N / 2, Ls = g.drawn || [], nL = Ls.length;
    for (var py = 0; py < N; py++) {
      var y = (h - py - 0.5) / Rn;
      for (var px = 0; px < N; px++) {
        var x = (px + 0.5 - h) / Rn, r2 = x * x + y * y;
        if (r2 >= 1) continue;
        var z = Math.sqrt(1 - r2);
        var vx = x * ax[0] + y * ay[0] + z * az[0], vy = x * ax[1] + y * ay[1] + z * az[1], vz = y * ay[2] + z * az[2];
        var u = (Math.atan2(vy, vx) / RAD + 180) / STEP - 0.5, w = (Math.asin(vz) / RAD + 90) / STEP - 0.5;
        var j0 = Math.floor(u), fu = u - j0, i0 = Math.floor(w), fw = w - i0;
        var j1 = (j0 + 1 + W) % W; j0 = (j0 + W) % W;
        var i1 = i0 + 1 > H - 1 ? H - 1 : i0 + 1; if (i0 < 0) i0 = 0;
        var a00 = i0 * W + j0, a01 = i0 * W + j1, a10 = i1 * W + j0, a11 = i1 * W + j1, o = (py * N + px) * 4;
        for (var li = 0; li < nL; li++) {
          var cur = Ls[li].cur;
          var q = (cur[a00] * (1 - fu) + cur[a01] * fu) * (1 - fw) + (cur[a10] * (1 - fu) + cur[a11] * fu) * fw;
          if (q >= 0.5) blend(d, o, Ls[li].lut, q);
        }
      }
    }
    g.dx.putImageData(im, 0, 0);

    function ring(pts) {
      var seen = false, out = [];
      for (var a = 0; a < pts.length; a += 2) {
        var p = proj(pts[a + 1] / 100, pts[a] / 100);
        if (p[2] > 0) seen = true;
        else { var n = Math.sqrt(p[0] * p[0] + p[1] * p[1]) || 1; p[0] /= n; p[1] /= n; }  // behind the limb: on the limb
        out.push(cx + p[0] * R, cy - p[1] * R);
      }
      if (!seen) return;
      ctx.moveTo(out[0], out[1]);
      for (var b = 2; b < out.length; b += 2) ctx.lineTo(out[b], out[b + 1]);
      ctx.closePath();
    }
    function line(pts, deg) {
      var pen = false;
      for (var a = 0; a < pts.length; a += 2) {
        var p = deg ? proj(pts[a], pts[a + 1]) : proj(pts[a + 1] / 100, pts[a] / 100);
        if (p[2] <= 0) { pen = false; continue; }
        if (pen) ctx.lineTo(cx + p[0] * R, cy - p[1] * R); else ctx.moveTo(cx + p[0] * R, cy - p[1] * R);
        pen = true;
      }
    }
    function halo(path, color, width) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = col.surface; ctx.lineWidth = width + 3; ctx.beginPath(); path(); ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); path(); ctx.stroke();
    }
    ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    ctx.clearRect(0, 0, C, C);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fillStyle = col.ocean; ctx.fill(); ctx.clip();
    ctx.beginPath(); for (i = 0; i < LAND.rings.length; i++) ring(LAND.rings[i]);
    ctx.fillStyle = col.land; ctx.fill();
    ctx.beginPath(); for (i = 0; i < LAND.borders.length; i++) line(LAND.borders[i], false);
    ctx.strokeStyle = col.borders; ctx.lineWidth = 0.6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); for (i = 0; i < GRAT.length; i++) line(GRAT[i], true);
    ctx.strokeStyle = col.graticule; ctx.lineWidth = 1; ctx.stroke();
    ctx.drawImage(g.d, 0, 0, N, N, 0, 0, C, C);
    ctx.beginPath(); for (i = 0; i < LAND.coast.length; i++) line(LAND.coast[i], false);
    ctx.strokeStyle = col.coast; ctx.lineWidth = 0.8; ctx.lineJoin = 'round'; ctx.stroke();
    if (g.truth && g.mode) {
      ctx.setLineDash([3, 4]); ctx.beginPath(); line(arc(g.truth, g.mode), true);
      ctx.strokeStyle = col.ink; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, Math.min(R, C), 0, 2 * Math.PI); ctx.strokeStyle = col.coast; ctx.lineWidth = 1; ctx.stroke();
    var p;
    if (g.mode) {
      p = proj(g.mode[0], g.mode[1]);
      if (p[2] > 0) halo(function () { ctx.arc(cx + p[0] * R, cy - p[1] * R, 7, 0, 2 * Math.PI); }, col[g.lane], 2);
    }
    if (g.overlay) g.overlay({ ctx: ctx, proj: proj, cx: cx, cy: cy, R: R, line: line, halo: halo, arc: arc, circle: circle });
    if (g.truth) {
      p = proj(g.truth[0], g.truth[1]);
      if (p[2] > 0) halo(function () {
        var X = cx + p[0] * R, Y = cy - p[1] * R;
        ctx.moveTo(X - 7, Y); ctx.lineTo(X + 7, Y); ctx.moveTo(X, Y - 7); ctx.lineTo(X, Y + 7);
      }, col.truth, 2);
    }
    if (g.f) g.drawFlat();
  };
  // a small circle of `km` around (lat, lon), as lat, lon pairs
  function circle(lat, lon, km) {
    var a = km / 6371, la = lat * RAD, lo = lon * RAD, out = [];
    for (var i = 0; i <= 64; i++) {
      var b = i / 64 * 2 * Math.PI, s = Math.asin(Math.sin(la) * Math.cos(a) + Math.cos(la) * Math.sin(a) * Math.cos(b));
      out.push(s / RAD, (lo + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(la), Math.cos(a) - Math.sin(la) * Math.sin(s))) / RAD);
    }
    return out;
  }
  PV.circle = circle; PV.arc = arc;
  // the zoom that shows `q` of these points around the view's centre (the orthographic disc: sin of the angle)
  PV.frame = function (lat, lon, pts, q) {
    var c = [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
    var s = pts.map(function (p) {
      var a = p[0] * RAD, b = p[1] * RAD, d = Math.cos(a) * Math.cos(b) * c[0] + Math.cos(a) * Math.sin(b) * c[1] + Math.sin(a) * c[2];
      return d <= 0 ? 1 : Math.sqrt(1 - d * d);
    }).sort(function (x, y) { return x - y; });
    var v = s[Math.min(s.length - 1, Math.ceil((q || 0.8) * s.length) - 1)] || 1;
    return Math.max(1, Math.min(8, 0.85 / Math.max(v, 1e-3)));
  };
  Globe.prototype.drawFlat = function () {
    var g = this, fx = g.fx, fw = g.f.clientWidth, fh = g.f.clientHeight, i, k;
    if (!fw) return;
    var im = g.fcx.createImageData(W, H), d = im.data, Ls = g.drawn || [];
    for (i = 0; i < H; i++) for (var j = 0; j < W; j++) {
      var o = ((H - 1 - i) * W + j) * 4;
      for (var li = 0; li < Ls.length; li++) { var q = Ls[li].cur[i * W + j]; if (q >= 0.5) blend(d, o, Ls[li].lut, q); }
    }
    g.fcx.putImageData(im, 0, 0);
    fx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    fx.fillStyle = col.ocean; fx.fillRect(0, 0, fw, fh);
    fx.beginPath();
    for (i = 0; i < LAND.rings.length; i++) {
      var r = LAND.rings[i];
      for (k = 0; k < r.length; k += 2) {
        var x = (r[k] / 100 + 180) / 360 * fw, y = (90 - r[k + 1] / 100) / 180 * fh;
        if (k) fx.lineTo(x, y); else fx.moveTo(x, y);
      }
      fx.closePath();
    }
    fx.fillStyle = col.land; fx.fill();
    fx.beginPath();
    for (i = 0; i < LAND.borders.length; i++) {
      var bl = LAND.borders[i];
      for (k = 0; k < bl.length; k += 2) {
        var bx = (bl[k] / 100 + 180) / 360 * fw, by = (90 - bl[k + 1] / 100) / 180 * fh;
        if (k) fx.lineTo(bx, by); else fx.moveTo(bx, by);
      }
    }
    fx.strokeStyle = col.borders; fx.lineWidth = 0.5; fx.stroke();
    fx.drawImage(g.fc, 0, 0, W, H, 0, 0, fw, fh);
    if (!g.truth) return;
    var tx = (g.truth[1] + 180) / 360 * fw, ty = (90 - g.truth[0]) / 180 * fh;
    fx.lineCap = 'round';
    [[col.surface, 3.5], [col.truth, 1.5]].forEach(function (s) {
      fx.strokeStyle = s[0]; fx.lineWidth = s[1]; fx.beginPath();
      fx.moveTo(tx - 4, ty); fx.lineTo(tx + 4, ty); fx.moveTo(tx, ty - 4); fx.lineTo(tx, ty + 4); fx.stroke();
    });
  };
  PV.Globe = Globe;

  // a strip of photos; pick(i) on a click
  PV.strip = function (nav, n, src, pick) {
    for (var i = 0; i < n; i++) (function (i) {
      var b = PV.el('button', { type: 'button', 'aria-label': 'Photo ' + (i + 1) }, nav);
      PV.el('img', { src: src(i), alt: '', loading: 'lazy' }, b);
      b.addEventListener('click', function () { pick(i); });
    })(i);
  };
  PV.stripAt = function (nav, i) {
    Array.prototype.forEach.call(nav.children, function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
    var b = nav.children[i];
    if (b) nav.scrollLeft = Math.max(0, b.offsetLeft - nav.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2);
  };

  // a photo opens full size: wheel or buttons to zoom, drag to pan, Esc to close
  var box = PV.el('div', { id: 'lightbox', role: 'dialog', 'aria-label': 'Photo', hidden: '' }, document.body);
  var boxImg = PV.el('img', { alt: '' }, box), bz = { s: 1, x: 0, y: 0 }, bdrag = null;
  var bbar = PV.el('div', { 'class': 'zoom' }, box);
  [['+', 1.5, 'Zoom in'], ['−', 1 / 1.5, 'Zoom out'], ['×', 0, 'Close']].forEach(function (b) {
    var e = PV.el('button', { type: 'button', 'aria-label': b[2] }, bbar, b[0]);
    e.addEventListener('click', function (ev) { ev.stopPropagation(); if (b[1]) bzoom(b[1], box.clientWidth / 2, box.clientHeight / 2); else PV.closePhoto(); });
  });
  function bapply() { boxImg.style.transform = 'translate(' + bz.x + 'px,' + bz.y + 'px) scale(' + bz.s + ')'; }
  function bzoom(f, px, py) {
    var s = Math.max(1, Math.min(8, bz.s * f)), k = s / bz.s, cx = px - box.clientWidth / 2, cy = py - box.clientHeight / 2;
    bz.x = cx - (cx - bz.x) * k; bz.y = cy - (cy - bz.y) * k; bz.s = s;
    if (s === 1) bz.x = bz.y = 0;
    bapply();
  }
  box.addEventListener('wheel', function (e) { e.preventDefault(); bzoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
  boxImg.addEventListener('pointerdown', function (e) { e.preventDefault(); bdrag = [e.clientX, e.clientY]; boxImg.setPointerCapture(e.pointerId); });
  boxImg.addEventListener('pointermove', function (e) { if (!bdrag) return; bz.x += e.clientX - bdrag[0]; bz.y += e.clientY - bdrag[1]; bdrag = [e.clientX, e.clientY]; bapply(); });
  boxImg.addEventListener('pointerup', function () { bdrag = null; });
  boxImg.addEventListener('dblclick', function (e) { bzoom(bz.s > 1 ? 1 / bz.s : 2.5, e.clientX, e.clientY); });
  box.addEventListener('click', function (e) { if (e.target === box) PV.closePhoto(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) PV.closePhoto(); }, true);
  PV.openPhoto = function (src) { bz = { s: 1, x: 0, y: 0 }; bapply(); boxImg.src = src; box.hidden = false; };
  PV.closePhoto = function () { box.hidden = true; };
  // clicking `img` opens its full-size version (data-full, else its own src)
  PV.zoomable = function (img) {
    img.classList.add('zoomable');
    img.setAttribute('title', 'Click to enlarge');
    img.addEventListener('click', function () { PV.openPhoto(img.getAttribute('data-full') || img.src); });
  };

  // the tabs
  PV.onShow = {};
  PV.tab = function (id) {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (s) { s.hidden = s.id !== 'tab-' + id; });
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === id ? 'true' : 'false'); });
    PV.current = id;
    if (PV.onShow[id]) PV.onShow[id]();
  };
  // the first tab: index.html#tab=<id>, else the first
  PV.start = function () {
    var id = PV.hash.tab && document.getElementById('tab-' + PV.hash.tab) ? PV.hash.tab : 'layers';
    PV.tab(id);
  };
  PV.busy = function () { return !box.hidden; };  // arrow keys belong to the open photo
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
    b.addEventListener('click', function () { PV.tab(b.getAttribute('data-tab')); });
  });
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)'), on = function () { PV.colours(); if (PV.onTheme) PV.onTheme.forEach(function (f) { f(); }); };
    if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
  }
  PV.onTheme = [];
})();
