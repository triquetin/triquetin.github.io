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
  PV.fmt = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };

  // bytes 1..255 = log density from 3x uniform to the peak, run-length coded
  PV.decode = function (z, n) {
    var bin = atob(z), g = new Uint8Array(n || W * H), p = 0, i = 0;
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
  // smooth: van Wijk and Nuij's zoom and pan (d3's interpolateZoom), the pan mostly done while zoomed out
  View.prototype.turn = function (lat, lon, ms, zoom, smooth) {
    var v = this, lat0 = v.lat, lon0 = v.lon, z0 = v.zoom, z1 = zoom || 1, t0 = null;
    var dlon = ((lon - lon0 + 540) % 360) - 180, lat1 = Math.max(-70, Math.min(70, lat));
    var path = smooth ? zoomPath([lat0, lon0], [lat1, lon0 + dlon], z0, z1) : null;
    cancelAnimationFrame(v.anim);
    function frame(now) {
      if (t0 == null) t0 = now;
      var t = reduce ? 1 : Math.min(1, (now - t0) / (ms || 520)), e = t * t * (3 - 2 * t);
      if (path) { var q = path(e); v.lat = q[0]; v.lon = q[1]; v.zoom = q[2]; }
      else { v.lat = lat0 + (lat1 - lat0) * e; v.lon = lon0 + dlon * e; v.zoom = z0 + (z1 - z0) * e; }
      v.changed();
      if (t < 1) v.anim = requestAnimationFrame(frame);
    }
    v.anim = requestAnimationFrame(frame);
  };
  // a view's width is 1 / zoom radians; rho lowered when zooming in so the path never zooms out first
  function zoomPath(a, b, z0, z1) {
    var p = [a, b].map(function (q) { var la = q[0] * RAD, lo = q[1] * RAD; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; });
    var d = Math.acos(Math.max(-1, Math.min(1, p[0][0] * p[1][0] + p[0][1] * p[1][1] + p[0][2] * p[1][2]))), w0 = 1 / z0, w1 = 1 / z1, f, S;
    if (d < 1e-6) { S = Math.log(w1 / w0); f = function (s) { return [1, w0 * Math.exp(s)]; }; }
    else {
      var r = Math.min(Math.SQRT2, w1 < w0 ? Math.sqrt(Math.sqrt(w0 * w0 - w1 * w1) / d) : Math.SQRT2), r2 = r * r;
      var b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d);
      var r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
      S = (r1 - r0) / r;
      f = function (s) { return [w0 / (r2 * d) * (Math.cosh(r0) * Math.tanh(r * s + r0) - Math.sinh(r0)), w0 * Math.cosh(r0) / Math.cosh(r * s + r0)]; };
    }
    return function (e) {
      var q = f(e * S), u = Math.max(0, Math.min(1, q[0])), s0 = d < 1e-6 ? 1 - u : Math.sin((1 - u) * d) / Math.sin(d), s1 = d < 1e-6 ? u : Math.sin(u * d) / Math.sin(d);
      var x = [s0 * p[0][0] + s1 * p[1][0], s0 * p[0][1] + s1 * p[1][1], s0 * p[0][2] + s1 * p[1][2]];
      return [Math.atan2(x[2], Math.hypot(x[0], x[1])) / RAD, Math.atan2(x[1], x[0]) / RAD, Math.max(1, 1 / q[1])];
    };
  }
  PV.zoomPath = zoomPath;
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

  // ---- the density as a relief (the paper's 3-D globes): the surface 1 + h f(direction), f the square root of the density
  // (#relief=lin: the paper's linear rule), ray-cast per pixel on the GPU; one WebGL context for every globe of the page
  var RL = PV.relief = { tilt: (PV.hash.tilt != null ? +PV.hash.tilt : 35) * RAD, whole: +PV.hash.h || 0.22, zoomed: +PV.hash.zh || 0.3, amb: 0.62, fit: 0.86,
    mode: { lin: 0, sqrt: 1, log: 2 }[PV.hash.relief || 'sqrt'], dec: +PV.hash.dec || 3 };
  // the height in [0, 1] of the byte v on a map whose bytes span sc * 254 nats
  RL.f = function (v, sc) {
    var a = (255 - v) * sc;
    return Math.max(0, Math.min(1, v)) * (RL.mode === 0 ? Math.exp(-a) : RL.mode === 1 ? Math.exp(-a / 2) : Math.max(0, 1 - a / (RL.dec * Math.LN10)));
  };
  // the peak's height over the sphere's radius: a share of the radius on a whole globe, of the frame once zoomed
  RL.height = function (zm) { return zm > 1 ? RL.zoomed * Math.min(1, zm - 1) / zm + RL.whole * Math.max(0, 2 - zm) / zm : RL.whole; };
  // a grid's cubic B-spline at cell coordinates (a, b), cell centres at integers: the value the shader reads
  RL.at = function (g, base, nx, ny, a, b, wrap) {
    function w(t) { return [(1 - t) * (1 - t) * (1 - t) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6]; }
    var j = Math.floor(a), i = Math.floor(b), wx = w(a - j), wy = w(b - i), v = 0;
    for (var m = 0; m < 4; m++) {
      var ii = Math.max(0, Math.min(ny - 1, i - 1 + m));
      for (var n = 0; n < 4; n++) {
        var jj = j - 1 + n;
        jj = wrap ? ((jj % nx) + nx) % nx : Math.max(0, Math.min(nx - 1, jj));
        v += wy[m] * wx[n] * g[base + ii * nx + jj];
      }
    }
    return v;
  };
  var VS = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    '#version 300 es', 'precision highp float;',
    'uniform sampler2D cap, whole, lut, whole2, lut2, ground, mask;',
    'uniform vec3 rt, up, vw, O;',
    'uniform vec4 box;',  // the cap grid: lon0, lon span, lat0, lat span (span 0: none)
    'uniform vec2 res, ctr, capn; uniform float R, H, sc, sc2, n2, oy, mode, dec, amb, capw;',
    'out vec4 o;',
    'const float DEG = 57.29577951;',
    'vec4 cub(float v) { vec4 n = vec4(1., 2., 3., 4.) - v, s = n * n * n; float x = s.x, y = s.y - 4. * s.x, z = s.z - 4. * s.y + 6. * s.x; return vec4(x, y, z, 6. - x - y - z) / 6.; }',
    'float smth(sampler2D t, vec2 uv) {',  // cubic B-spline: no facets
    '  vec2 sz = vec2(textureSize(t, 0)), st = uv * sz - .5, f = fract(st); st -= f;',
    '  vec4 xc = cub(f.x), yc = cub(f.y), c = st.xxyy + vec2(-.5, 1.5).xyxy, s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);',
    '  vec4 off = (c + vec4(xc.yw, yc.yw) / s) / sz.xxyy; float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);',
    '  return mix(mix(texture(t, off.yw).r, texture(t, off.xw).r, sx), mix(texture(t, off.yz).r, texture(t, off.xz).r, sx), sy);',
    '}',
    'vec2 ll(vec3 d) { return vec2(atan(d.y, d.x), asin(clamp(d.z, -1., 1.))) * DEG; }',
    'bool inCap(vec2 g, out vec2 t) {',
    '  if (box.y <= 0.) return false;',
    '  t = vec2(mod(g.x - box.x, 360.) / box.y, (g.y - box.z) / box.w); vec2 h = .5 / capn;',
    '  return (capw > .5 || (t.x >= h.x && t.x <= 1. - h.x)) && t.y >= h.y && t.y <= 1. - h.y;',
    '}',
    'float cellAt(vec2 g) { vec2 t; return inCap(g, t) ? box.w / capn.y : 180. / float(textureSize(whole, 0).y); }',
    'float byteAt(vec2 g) { vec2 t; return 255. * (inCap(g, t) ? smth(cap, t) : smth(whole, vec2((g.x + 180.) / 360., (g.y + 90.) / 180.))); }',
    'float byte2(vec2 g) { return 255. * smth(whole2, vec2((g.x + 180.) / 360., (g.y + 90.) / 180.)); }',
    'float hf(float v, float k) {',
    '  float a = (255. - v) * k;',
    '  return clamp(v, 0., 1.) * (mode < .5 ? exp(-a) : mode < 1.5 ? exp(-.5 * a) : max(0., 1. - a / (dec * 2.302585)));',
    '}',
    'float hgt(vec3 d) { vec2 g = ll(d); float h = hf(byteAt(g), sc); if (n2 > .5) h = max(h, hf(byte2(g), sc2)); return h; }',
    'void main() {',
    '  vec2 uv = (gl_FragCoord.xy - ctr) / R;',
    '  vec3 q = O + uv.x * rt + uv.y * up;',
    '  float r2 = dot(q, q), top = 1. + H;',
    '  if (r2 >= top * top) { o = vec4(0.); return; }',
    '  if (texture(mask, gl_FragCoord.xy / res).r < .5) {',  // no density shows here: the ground as it is
    '    vec4 g0 = texture(ground, gl_FragCoord.xy / res); o = r2 < 1. ? vec4(g0.rgb * g0.a, g0.a) : vec4(0.); return;',
    '  }',
    '  float shi = sqrt(top * top - r2), slo = r2 < 1. ? sqrt(1. - r2) : -shi, s = slo;',
    '  bool hit = r2 < 1.;',
    '  if (H > 0.) {',  // from the shell 1 + H down to the sphere: the first crossing of the relief, bisected
    '    float cell = cellAt(ll(normalize(q + slo * vw)));',
    '    float ang = acos(clamp(dot(normalize(q + shi * vw), normalize(q + slo * vw)), -1., 1.)) * DEG;',
    '    int n = int(clamp(ceil(4. * ang / cell), 6., 200.));',
    '    float prev = shi;',
    '    for (int k = 1; k <= 200; k++) {',
    '      if (k > n) break;',
    '      float sk = mix(shi, slo, float(k) / float(n));',
    '      vec3 P = q + sk * vw; float rn = length(P);',
    '      if (rn - 1. - H * hgt(P / rn) <= 0.) {',
    '        float a = prev, b = sk;',
    '        for (int j = 0; j < 10; j++) {',
    '          float m = .5 * (a + b); vec3 Pm = q + m * vw; float rm = length(Pm);',
    '          if (rm - 1. - H * hgt(Pm / rm) > 0.) a = m; else b = m;',
    '        }',
    '        s = b; hit = true; break;',
    '      }',
    '      prev = sk;',
    '    }',
    '  }',
    '  if (!hit) { o = vec4(0.); return; }',
    '  vec3 P = q + s * vw; float rn = length(P); vec3 d = P / rn; vec2 g = ll(d);',
    '  float v = byteAt(g), v2 = n2 > .5 ? byte2(g) : 0., h = max(hf(v, sc), n2 > .5 ? hf(v2, sc2) : 0.), sh = 1., raised = step(1e-4, (rn - 1.) * R);',
    '  if (H > 0. && h > 0.) {',  // lit from the upper left, relative to flat ground
    '    vec3 el = length(d.xy) > 1e-4 ? normalize(vec3(-d.y, d.x, 0.)) : vec3(0., 1., 0.), ea = cross(d, el);',
    '    float e = cellAt(g) / DEG;',
    '    float ga = (hgt(normalize(d + e * ea)) - hgt(normalize(d - e * ea))) / (2. * e);',
    '    float go = (hgt(normalize(d + e * el)) - hgt(normalize(d - e * el))) / (2. * e);',
    '    vec3 n = normalize(d - (H / rn) * (ga * ea + go * el)), L = normalize(vw + .7 * up - .5 * rt);',
    '    sh = clamp((amb + (1. - amb) * max(0., dot(n, L))) / (amb + (1. - amb) * max(0., dot(d, L))), .45, 1.25);',
    '  }',
    '  vec4 gd = texture(ground, (vec2(dot(d, rt) - dot(O, rt), dot(d, up) - oy) * R + ctr) / res);',  // the ground under the hit point
    '  vec4 c = texture(lut, vec2((v + .5) / 256., .5));',
    '  vec3 k = mix(gd.rgb, c.rgb, c.a * step(.5, v));',
    '  if (n2 > .5) { vec4 c2 = texture(lut2, vec2((v2 + .5) / 256., .5)); k = mix(k, c2.rgb, c2.a * step(.5, v2)); }',
    '  float al = max(gd.a, raised);',
    '  o = vec4(k * sh * al, al);',
    '}'].join('\n');
  var GL = null, glc = null, U = {}, TEXS = new WeakMap(), SPARE = [], lutT = [], gndT = null, mskT = null;
  function tex(repeat) {
    var t = GL.createTexture();
    GL.bindTexture(GL.TEXTURE_2D, t);
    GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.LINEAR); GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, GL.LINEAR);
    GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, repeat ? GL.REPEAT : GL.CLAMP_TO_EDGE); GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE);
    return t;
  }
  function gl() {
    if (GL !== null) return GL;
    GL = false;
    if (PV.hash.gl === 'off') return GL;
    glc = document.createElement('canvas');
    // a software renderer is too slow for it (#gl=soft takes one anyway, #gl=off none at all): the density then stays flat
    var c = glc.getContext('webgl2', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: PV.hash.gl !== 'soft' });
    if (!c) return GL;
    function sh(type, src) { var s = c.createShader(type); c.shaderSource(s, src); c.compileShader(s); if (!c.getShaderParameter(s, c.COMPILE_STATUS)) throw new Error(c.getShaderInfoLog(s)); return s; }
    var pr = c.createProgram();
    c.attachShader(pr, sh(c.VERTEX_SHADER, VS)); c.attachShader(pr, sh(c.FRAGMENT_SHADER, FS)); c.linkProgram(pr);
    if (!c.getProgramParameter(pr, c.LINK_STATUS)) throw new Error(c.getProgramInfoLog(pr));
    c.useProgram(pr);
    c.bindBuffer(c.ARRAY_BUFFER, c.createBuffer()); c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), c.STATIC_DRAW);
    var at = c.getAttribLocation(pr, 'p');
    c.enableVertexAttribArray(at); c.vertexAttribPointer(at, 2, c.FLOAT, false, 0, 0);
    ['cap', 'whole', 'lut', 'whole2', 'lut2', 'ground', 'mask', 'rt', 'up', 'vw', 'O', 'box', 'res', 'ctr', 'capn', 'R', 'H', 'sc', 'sc2', 'n2', 'oy', 'mode', 'dec', 'amb', 'capw'].forEach(function (n) { U[n] = c.getUniformLocation(pr, n); });
    ['cap', 'whole', 'lut', 'ground', 'whole2', 'lut2', 'mask'].forEach(function (n, k) { c.uniform1i(U[n], k); });
    c.pixelStorei(c.UNPACK_ALIGNMENT, 1);
    GL = c;
    mskT = tex(); c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MIN_FILTER, c.NEAREST); c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MAG_FILTER, c.NEAREST);
    lutT = [tex(), tex()]; gndT = tex();
    lutT.forEach(function (t) { c.bindTexture(c.TEXTURE_2D, t); c.texImage2D(c.TEXTURE_2D, 0, c.RGBA, 256, 1, 0, c.RGBA, c.UNSIGNED_BYTE, new Uint8Array(1024)); });
    glc.addEventListener('webglcontextlost', function () { GL = false; });
    return GL;
  }
  // where the density can show on the screen, MK x MK: each cell's points from the ground to its height, then the cells
  // around (the spline's reach). On a large canvas (G.mask) the rays elsewhere are not marched (#mask=off: every ray)
  var MK = 64, mk = new Uint8Array(MK * MK), mk2 = new Uint8Array(MK * MK), TRIG = null;
  function mask(G, Ls, N, Hn) {
    var kx = MK / N, ky = MK / Hn, km = Math.max(kx, ky), rad = Math.ceil(3.9 * STEP * RAD * G.R * km) + 1;
    if (!G.mask || rad > MK / 4 || PV.hash.mask === 'off') return mk.fill(255);  // a small canvas or a close view: nothing to spare
    mk.fill(0);
    var i, j, p, T = TRIG;
    if (!T) {
      T = TRIG = { cl: new Float32Array(H), sl: new Float32Array(H), co: new Float32Array(W), so: new Float32Array(W) };
      for (i = 0; i < H; i++) { T.cl[i] = Math.cos((-90 + (i + 0.5) * STEP) * RAD); T.sl[i] = Math.sin((-90 + (i + 0.5) * STEP) * RAD); }
      for (j = 0; j < W; j++) { T.co[j] = Math.cos((-180 + (j + 0.5) * STEP) * RAD); T.so[j] = Math.sin((-180 + (j + 0.5) * STEP) * RAD); }
    }
    var rt = G.rt, up = G.up, vw = G.vw, O = G.O, ox = O[0] * rt[0] + O[1] * rt[1] + O[2] * rt[2], oy = O[0] * up[0] + O[1] * up[1] + O[2] * up[2];
    var cx = G.cx, cy = Hn - G.cy, R = G.R, h = G.h, hi = MK - 1;
    var top = 1 + h, zmin = -Math.sqrt(Math.max(0, 1 - 0.94 / (top * top))), lo = -rad - 1, hi2 = hi + rad + 1;
    function spot(dx, dy, dz, v, sc) {  // the cell towards d, of byte v
      var z = dx * vw[0] + dy * vw[1] + dz * vw[2];
      if (z < zmin) return;  // behind the sphere at any height
      var u = dx * rt[0] + dy * rt[1] + dz * rt[2], w = dx * up[0] + dy * up[1] + dz * up[2];
      var x0 = (cx + (u - ox) * R) * kx, x1 = (cx + (u * top - ox) * R) * kx, y0 = (cy + (w - oy) * R) * ky, y1 = (cy + (w * top - oy) * R) * ky;
      if ((x0 < lo && x1 < lo) || (x0 > hi2 && x1 > hi2) || (y0 < lo && y1 < lo) || (y0 > hi2 && y1 > hi2)) return;  // off the frame
      var f = RL.f(v, sc), r2 = u * u + w * w, n = Math.max(1, Math.ceil(Math.sqrt(r2) * h * f * R * km));
      for (var t = 0; t <= n; t++) {
        var k = 1 + h * f * t / n;
        if (z < 0 && r2 * k * k < 0.94) continue;  // behind the sphere
        var mx = Math.floor((cx + (u * k - ox) * R) * kx), my = Math.floor((cy + (w * k - oy) * R) * ky);
        if (mx >= -rad && mx <= hi + rad && my >= -rad && my <= hi + rad) mk[Math.max(0, Math.min(hi, my)) * MK + Math.max(0, Math.min(hi, mx))] = 255;
      }
    }
    Ls.forEach(function (L) {
      var g = L.whole, c = L.cap, sc = L.sc;
      for (i = 0, p = 0; i < H; i++) for (j = 0; j < W; j++, p++) if (g[p]) spot(T.cl[i] * T.co[j], T.cl[i] * T.so[j], T.sl[i], g[p], sc);
      if (!c) return;
      var nx = c.n[0], ny = c.n[1], dlo = (c.e[1] - c.e[0]) / nx * RAD, dla = (c.e[3] - c.e[2]) / ny * RAD, co = new Float32Array(nx), so = new Float32Array(nx);
      for (j = 0; j < nx; j++) { co[j] = Math.cos(c.e[0] * RAD + (j + 0.5) * dlo); so[j] = Math.sin(c.e[0] * RAD + (j + 0.5) * dlo); }
      for (i = 0, p = 0; i < ny; i++) {
        var la = c.e[2] * RAD + (i + 0.5) * dla, cl = Math.cos(la), sl = Math.sin(la);
        for (j = 0; j < nx; j++, p++) if (c.g[p]) spot(cl * co[j], cl * so[j], sl, c.g[p], sc);
      }
    });
    var x, y, o, last;  // the cells within rad of a marked one: along the rows, then along the columns
    for (y = 0; y < MK; y++) {
      for (o = y * MK, last = -MK, x = 0; x < MK; x++) { if (mk[o + x]) last = x; mk2[o + x] = x - last <= rad ? 255 : 0; }
      for (last = 2 * MK, x = hi; x >= 0; x--) { if (mk[o + x]) last = x; if (last - x <= rad) mk2[o + x] = 255; }
    }
    for (x = 0; x < MK; x++) {
      for (last = -MK, y = 0; y < MK; y++) { if (mk2[y * MK + x]) last = y; mk[y * MK + x] = y - last <= rad ? 255 : 0; }
      for (last = 2 * MK, y = hi; y >= 0; y--) { if (mk2[y * MK + x]) last = y; if (last - y <= rad) mk[y * MK + x] = 255; }
    }
    return mk;
  }
  RL.ready = function () { return !!gl(); };
  // x: a 2-D context whose canvas holds the ground (ocean, land, lines), replaced by the ground under the raised, lit density.
  // G: the view (rt, up, vw: the screen's axes and the camera's direction; O, oy: the frame's centre off the sphere's, in radii;
  // cx, cy, R in device pixels; h the peak's height; mask: spare the rays that meet no density). Ls: one or two layers {whole: the 1-degree bytes, cap: {g, n, e} a finer
  // grid over a window, lut, sc, key: the map's object when its bytes never change}. false without WebGL 2
  RL.draw = function (x, G, Ls) {
    var c = gl();
    if (!c) return false;
    var cv = x.canvas, N = cv.width, Hn = cv.height, a = Ls[0], b = Ls[1], e = a.cap ? a.cap.e : null;
    function grids(L, k) {
      var T = L.key ? TEXS.get(L.key) : SPARE[k], made = !T;
      if (made) {
        T = { whole: tex(true), cap: L.cap ? tex(L.cap.e[1] - L.cap.e[0] >= 359.9) : null };
        if (L.key) TEXS.set(L.key, T); else SPARE[k] = T;
      }
      if (made || !L.key) {
        c.bindTexture(c.TEXTURE_2D, T.whole); c.texImage2D(c.TEXTURE_2D, 0, c.R8, W, H, 0, c.RED, c.UNSIGNED_BYTE, L.whole);
        if (L.cap) { c.bindTexture(c.TEXTURE_2D, T.cap); c.texImage2D(c.TEXTURE_2D, 0, c.R8, L.cap.n[0], L.cap.n[1], 0, c.RED, c.UNSIGNED_BYTE, L.cap.g); }
      }
      return T;
    }
    function bind(k, t) { c.activeTexture(c.TEXTURE0 + k); c.bindTexture(c.TEXTURE_2D, t); }
    function ramp8(k, lut) { bind(k ? 5 : 2, lutT[k]); c.texImage2D(c.TEXTURE_2D, 0, c.RGBA, 256, 1, 0, c.RGBA, c.UNSIGNED_BYTE, new Uint8Array(lut.buffer, lut.byteOffset, 1024)); }
    c.activeTexture(c.TEXTURE0);
    var Ta = grids(a, 0), Tb = b ? grids(b, 1) : Ta;
    if (glc.width < N || glc.height < Hn) { glc.width = Math.max(glc.width, N); glc.height = Math.max(glc.height, Hn); }
    c.viewport(0, 0, N, Hn);
    bind(0, Ta.cap || Ta.whole); bind(1, Ta.whole); bind(4, Tb.whole);
    ramp8(0, a.lut); if (b) ramp8(1, b.lut); else bind(5, lutT[1]);
    bind(3, gndT);
    c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, true);
    c.texImage2D(c.TEXTURE_2D, 0, c.RGBA, c.RGBA, c.UNSIGNED_BYTE, cv);
    c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, false);
    bind(6, mskT);
    c.texImage2D(c.TEXTURE_2D, 0, c.R8, MK, MK, 0, c.RED, c.UNSIGNED_BYTE, mask(G, Ls, N, Hn));
    c.uniform3fv(U.rt, G.rt); c.uniform3fv(U.up, G.up); c.uniform3fv(U.vw, G.vw); c.uniform3fv(U.O, G.O);
    c.uniform4f(U.box, e ? e[0] : 0, e ? e[1] - e[0] : 0, e ? e[2] : 0, e ? e[3] - e[2] : 0);
    c.uniform2f(U.capn, e ? a.cap.n[0] : 1, e ? a.cap.n[1] : 1); c.uniform1f(U.capw, e && e[1] - e[0] >= 359.9 ? 1 : 0);
    c.uniform2f(U.res, N, Hn); c.uniform2f(U.ctr, G.cx, Hn - G.cy);
    c.uniform1f(U.R, G.R); c.uniform1f(U.H, G.h); c.uniform1f(U.oy, G.oy);
    c.uniform1f(U.sc, a.sc); c.uniform1f(U.sc2, b ? b.sc : 0); c.uniform1f(U.n2, b ? 1 : 0);
    c.uniform1f(U.mode, RL.mode); c.uniform1f(U.dec, RL.dec); c.uniform1f(U.amb, RL.amb);
    c.drawArrays(c.TRIANGLES, 0, 3);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, N, Hn); x.drawImage(glc, 0, glc.height - Hn, N, Hn, 0, 0, N, Hn); x.restore();
    return true;
  };

  // ---- country names (countries.js), as a classical map: the true country (cn) in the truth's green, at its label point
  // or beside the cross when that point is out of view; the others in muted ink once zoomed one step past Natural
  // Earth's zoom for them (MIN_LABEL; the globe's scale read as a web map's zoom), larger first, none overlapping.
  // at(lat, lon): the point on screen or null; R: the sphere's radius on screen; keep: the marks, mk their size, kept clear
  PV.names = function (x, cn, at, W, H, R, keep, mk) {
    var CN = window.COUNTRIES, C = Math.min(W, H);
    if (!CN || C < 100) return;
    var z = Math.log2(2 * Math.PI * R / 256) + 0.5 - 1, fs = C >= 240 ? 11 : C >= 140 ? 10 : 9, g = mk + 3, list = [];
    var boxes = keep.filter(Boolean).map(function (q) { return [q[0] - g, q[1] - g, q[0] + g, q[1] + g]; });
    var tp = cn != null && at(CN.lab[cn][0], CN.lab[cn][1]);
    if (cn != null) list.push([cn, col.truth, 600, tp && tp[0] > 0 && tp[0] < W && tp[1] > 0 && tp[1] < H ? tp : keep[1], true]);
    CN.order.forEach(function (k) { if (k !== cn && CN.minl[k] <= z) list.push([k, col.muted, 400, at(CN.lab[k][0], CN.lab[k][1])]); });
    x.save();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    list.forEach(function (l) {
      var p = l[3], name = CN.names[l[0]];
      if (!p) return;
      x.font = l[2] + ' ' + fs + 'px Archivo, sans-serif';
      var w = x.measureText(name).width, dy = g + fs / 2 + 2, dx = g + w / 2 + 3;
      for (var d = 0; d < (l[4] ? 5 : 1); d++) {  // the true country: else below, above, right, left of its point, clear of a mark there
        var X = p[0] + [0, 0, 0, dx, -dx][d], y = p[1] + [0, dy, -dy, 0, 0][d], b = [X - w / 2 - 2, y - fs / 2 - 1, X + w / 2 + 2, y + fs / 2 + 1];
        if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2) continue;
        if (boxes.some(function (o) { return b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]; })) continue;
        boxes.push(b);
        x.strokeStyle = col.surface; x.lineWidth = 2.5; x.strokeText(name, X, y);
        x.fillStyle = l[1]; x.fillText(name, X, y);
        break;
      }
    });
    x.restore();
  };

  // ---- the globe: an orthographic view of a density (a relief when its maps come with their log range r), its peak and the true location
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
  Globe.prototype.radius = function () { return (this.C / 2 - 8) * this.view.zoom * (this.o.fit || 1); };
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
  PV.ramp = ramp;
  Globe.prototype.theme = function () {
    this.layers.forEach(function (L) { L.lut = ramp(L.lane); });
    this.invalidate();
  };
  Globe.prototype.resize = function () {
    var g = this;
    g.dpr = Math.min(2, window.devicePixelRatio || 1);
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
  // the map morphs to `bytes` (a decoded grid, or null for none); o: lane, truth, mode, ms, r (the map's log range: a relief)
  Globe.prototype.show = function (bytes, o) {
    return this.showMany(bytes ? [{ bytes: bytes, lane: o.lane, r: o.r }] : [], o);
  };
  // several densities at once, each {bytes, lane, r}; layer k morphs from the layer k shown before
  Globe.prototype.showMany = function (list, o) {
    var g = this, t0 = null;
    g.truth = o.truth; g.mode = o.mode; g.cn = o.cn; g.lane = o.lane || (list[0] && list[0].lane) || g.lane;
    var old = g.layers, gone = [];
    g.layers = list.map(function (s, k) {
      var prev = old[k], same = prev && prev.lane === s.lane;
      if (prev && !same) gone.push(prev);
      var from = same ? new Float32Array(prev.cur) : new Float32Array(W * H);
      return { cur: from.slice(), from: from, to: s.bytes, lane: s.lane, lut: same ? prev.lut : ramp(s.lane), r0: (same && prev.rc) || s.r, r1: s.r, rc: (same && prev.rc) || s.r };
    });
    var fading = gone.concat(old.slice(list.length)).map(function (L) { return { cur: L.cur, from: new Float32Array(L.cur), to: null, lane: L.lane, lut: L.lut, r0: L.rc, r1: L.rc, rc: L.rc }; });
    var all = g.layers.concat(fading);
    g.drawn = all;
    cancelAnimationFrame(g.anim);
    function frame(now) {
      if (t0 == null) t0 = now;
      var t = reduce ? 1 : Math.min(1, (now - t0) / (o.ms || 260)), e = t * t * (3 - 2 * t);
      all.forEach(function (L) {
        for (var i = 0; i < L.cur.length; i++) L.cur[i] = L.from[i] + ((L.to ? L.to[i] : 0) - L.from[i]) * e;
        if (L.r1) L.rc = L.r0 + (L.r1 - L.r0) * e;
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

    var N = g.d.width, Ls = g.drawn || [], nL = Ls.length;
    var rel = nL > 0 && nL <= 2 && Ls.every(function (L) { return L.rc > 0; }) && RL.ready();
    // flat, the density: each pixel of the disc back to its grid cell, bilinear
    var im = rel ? null : g.dx.createImageData(N, N), d = im && im.data, Rn = R * N / C, h = N / 2;
    for (var py = 0; py < (rel ? 0 : N); py++) {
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
    if (!rel) g.dx.putImageData(im, 0, 0);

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
    if (!rel) ctx.drawImage(g.d, 0, 0, N, N, 0, 0, C, C);
    ctx.beginPath(); for (i = 0; i < LAND.coast.length; i++) line(LAND.coast[i], false);
    ctx.strokeStyle = col.coast; ctx.lineWidth = 0.8; ctx.lineJoin = 'round'; ctx.stroke();
    if (g.truth && g.mode) {
      ctx.setLineDash([3, 4]); ctx.beginPath(); line(arc(g.truth, g.mode), true);
      ctx.strokeStyle = col.ink; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, Math.min(R, C) - (rel ? 0.5 : 0), 0, 2 * Math.PI); ctx.strokeStyle = col.coast; ctx.lineWidth = 1; ctx.stroke();
    var p, P = null, T = null;
    if (rel) {  // what is drawn so far is the ground: the density raised on it
      var hh = RL.height(v.zoom);
      Ls.forEach(function (L) { var u = L.u8 || (L.u8 = new Uint8Array(W * H)); for (var k = 0; k < u.length; k++) u[k] = L.cur[k] + 0.5; });
      RL.draw(ctx, { rt: ax, up: ay, vw: az, O: [0, 0, 0], oy: 0, cx: cx * g.dpr, cy: cy * g.dpr, R: R * g.dpr, h: hh, mask: true },
        Ls.map(function (L) { return { whole: L.u8, lut: L.lut, sc: L.rc / 254 }; }));
    }
    if (g.mode) {  // the marks on the ground
      p = proj(g.mode[0], g.mode[1]);
      if (p[2] > 0) { P = [cx + p[0] * R, cy - p[1] * R]; halo(function () { ctx.arc(P[0], P[1], 7, 0, 2 * Math.PI); }, col[g.lane], 2); }
    }
    if (g.overlay) g.overlay({ ctx: ctx, proj: proj, cx: cx, cy: cy, R: R, line: line, halo: halo, arc: arc, circle: circle });
    if (g.truth) {
      p = proj(g.truth[0], g.truth[1]);
      if (p[2] > 0) {
        T = [cx + p[0] * R, cy - p[1] * R];
        halo(function () { ctx.moveTo(T[0] - 7, T[1]); ctx.lineTo(T[0] + 7, T[1]); ctx.moveTo(T[0], T[1] - 7); ctx.lineTo(T[0], T[1] + 7); }, col.truth, 2);
      }
    }
    if (g.o.names) PV.names(ctx, g.cn, function (lat, lon) { var q = proj(lat, lon); return q[2] > 0.25 ? [cx + q[0] * R, cy - q[1] * R] : null; }, C, C, R, [P, T], 7);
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
