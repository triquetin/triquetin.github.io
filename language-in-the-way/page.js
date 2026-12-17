// the one-page site: its animations (the opening, the teaser, one photo read along Gemma-4-E2B, LoRA's neighbours) and the cost chart
(function () {
  'use strict';
  var PV = window.PV, el = PV.el, svg = PV.svg;

  // states 0..n-1 shown in turn while the panel is on screen; the button pauses
  function Loop(node, n, ms, go, btn) {
    var L = { i: 0, on: true, vis: !('IntersectionObserver' in window), t: 0 };
    function label() { btn.textContent = L.on ? '❚❚' : '▶'; btn.setAttribute('aria-label', L.on ? 'Pause' : 'Play'); }
    function arm() {
      clearTimeout(L.t);
      if (L.on && L.vis) L.t = setTimeout(function () { L.i = (L.i + 1) % n; go(L.i); arm(); }, ms(L.i));
    }
    L.set = function (i) { L.i = i; go(i); arm(); };
    L.pause = function () { L.on = false; label(); arm(); };
    btn.addEventListener('click', function () { L.on = !L.on; label(); arm(); });
    // starts with 30 % of any panel of its section on screen (from above or below), runs until the whole section has left
    if (!L.vis) {
      var sec = node.closest('section') || node, start = new IntersectionObserver(function (es) {
        if (es.some(function (x) { return x.intersectionRatio >= 0.3; }) && !L.vis) { L.vis = true; arm(); }
      }, { threshold: 0.3 });
      [node].concat([].slice.call(sec.querySelectorAll('.panel'))).forEach(function (p) { start.observe(p); });
      new IntersectionObserver(function (es) { if (!es[0].isIntersecting) { L.vis = false; arm(); } }, { threshold: 0 }).observe(sec);
    }
    label(); go(0); arm();
    return L;
  }
  function cross(ctx, X, Y, color, halo) {
    [[halo, 6], [color, 3]].forEach(function (s) {
      ctx.strokeStyle = s[0]; ctx.lineWidth = s[1]; ctx.lineCap = 'round'; ctx.beginPath();
      ctx.moveTo(X - 6, Y - 6); ctx.lineTo(X + 6, Y + 6); ctx.moveTo(X - 6, Y + 6); ctx.lineTo(X + 6, Y - 6); ctx.stroke();
    });
  }

  function deg(v, pos, neg) { return Math.abs(v).toFixed(2) + '° ' + (v < 0 ? neg : pos); }

  // ---- the opening: Gemini 3.5 Flash locates one photo twice, with its reasoning then without; each run is lit, then a copy of it flies to its place on the globe
  (function () {
    var O = window.OPEN, root = PV.$('op'), sec = PV.$('open');
    if (!O || !root) return;
    var D = O.direct, RD = Math.PI / 180, MODEL = 'Gemini 3.5 Flash';
    var fig = el('figure', { 'class': 'op-photo' }, root);
    var img = el('img', { src: 'img/open.jpg', alt: 'A photo taken in ' + O.region + ', ' + O.country, 'data-full': 'img/open.jpg' }, fig);
    PV.zoomable(img);
    var runs = el('div', { 'class': 'op-runs' }, root);
    el('p', { 'class': 'op-cap' }, runs, MODEL + ' locates this photo twice');
    function who(r, dot, mode, km) {  // a run's name behind its mark, and how far its answer lands
      el('p', { 'class': 'op-who' }, r).innerHTML = '<span class="op-name"><i class="op-mk' + (dot ? ' dot' : '') + '"></i>' + mode + '</span><span class="op-off"><b>' + PV.fmt(km) + ' km</b> off</span>';
    }
    function answer(r, pred) {
      el('p', { 'class': 'op-ans' }, r).innerHTML = 'Answer: <b>' + O.country + ', ' + deg(pred[0], 'N', 'S') + ', ' + deg(pred[1], 'E', 'W') + '</b>';
    }
    var cot = el('div', { 'class': 'op-run' }, runs), dir = el('div', { 'class': 'op-run' }, runs), RUN = [cot, dir];
    who(cot, false, 'With reasoning', O.km);
    var body = el('div', { 'class': 'op-body' }, cot), words = [], cues = [];
    el('p', { 'class': 'op-note' }, body, 'Its thought summary, at the highest reasoning effort');
    answer(cot, O.pred);
    who(dir, true, 'Without reasoning', D.km);
    answer(dir, D.pred);
    var CUE = new RegExp(O.cues.map(function (c) { return c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g');
    function put(parent, s) {  // word by word, the cue phrases wrapped
      function add(into, t) {
        t.split(/(\s+)/).forEach(function (w) {
          if (!w) return;
          if (/^\s+$/.test(w)) into.appendChild(document.createTextNode(w)); else words.push(el('span', { 'class': 'w' }, into, w));
        });
      }
      var at = 0, m;
      CUE.lastIndex = 0;
      while ((m = CUE.exec(s))) {
        add(parent, s.slice(at, m.index));
        var c = el('span', { 'class': 'op-cue' }, parent);
        cues.push(c); add(c, m[0]); at = m.index + m[0].length;
      }
      add(parent, s.slice(at));
    }
    O.thoughts.forEach(function (t) { put(el('p', { 'class': 'op-h' }, body), t.h); put(el('p', {}, body), t.p); });
    var world = el('div', { 'class': 'op-world' }, root);
    var canvas = el('canvas', { 'class': 'globe', 'aria-label': MODEL + '’s answers (a ring with reasoning, a dot without) and the true location (a cross)' }, world);
    var km = el('p', { 'class': 'op-km' }, root);
    km.innerHTML = '<span class="nw">Median error on OSV-5K:</span> <span class="nw"><b>' + PV.fmt(O.median_km) + ' km</b> with reasoning,</span> <span class="nw"><b>' + PV.fmt(D.median_km) + ' km</b> without</span>';
    var btn = el('button', { 'class': 'play op-replay', type: 'button', 'aria-label': 'Replay', title: 'Replay' }, root, '↻');
    function ang(a, b) { return Math.acos(Math.min(1, Math.sin(a[0] * RD) * Math.sin(b[0] * RD) + Math.cos(a[0] * RD) * Math.cos(b[0] * RD) * Math.cos((a[1] - b[1]) * RD))); }
    var mid = [(O.truth[0] + O.pred[0]) / 2, (O.truth[1] + O.pred[1]) / 2], AMERICAS = [8, -78];  // the globe at rest
    var far = Math.max(ang(mid, O.truth), ang(mid, O.pred), ang(mid, D.pred));
    // the two farthest marks 104 px apart, half the frame on a small one
    function zoom() { var C = canvas.clientWidth || 290; return Math.min(24, Math.min(104, 0.52 * C) / 2 / far / (C / 2 - 8)); }
    var view = new PV.View(AMERICAS[0], AMERICAS[1]), globe = new PV.Globe(canvas, view, { max: 360 });
    var st = 0, hit = [0, 0], FONT = 'px ' + getComputedStyle(root).fontFamily;  // st: 1 the true location, 2 the answer with reasoning, 3 the answer without
    function marks() { globe.show(null, { truth: st ? O.truth : null, mode: st > 1 ? O.pred : null, lane: 'zs' }); }
    // each label on the free side of its mark: clear of every mark, of the lines to the true location and of the frame's edge; placed once for the three marks, so none moves when another shows
    function labels(o, L, lines) {
      var c = o.ctx, C = o.cx * 2, big = C >= 240, busy = L.map(function (m) { return [m.p[0] - m.r, m.p[1] - m.r, m.p[0] + m.r, m.p[1] + m.r]; });
      lines.forEach(function (s) {
        for (var k = 1; k < 8; k++) { var x = s[0][0] + (s[1][0] - s[0][0]) * k / 8, y = s[0][1] + (s[1][1] - s[0][1]) * k / 8; busy.push([x - 3, y - 3, x + 3, y + 3]); }
      });
      var F1 = '500 12' + FONT, F2 = '700 ' + (big ? 12.5 : 11.5) + FONT;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      L.forEach(function (m) {
        var two = big && m.n, h = two ? 29 : 15, best = null, w;
        c.font = F2; w = c.measureText(m.s).width;
        if (two) { c.font = F1; w = Math.max(w, c.measureText(m.n).width); }
        w += 6;
        [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (d) {
          var x = m.p[0] + d[0] * (m.r + 3 + w / 2), y = m.p[1] + d[1] * (m.r + 2 + h / 2), b = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
          var cost = 4 * h * (Math.max(0, -b[0]) + Math.max(0, b[2] - C) + Math.max(0, -b[1]) + Math.max(0, b[3] - C));
          busy.forEach(function (q) { cost += Math.max(0, Math.min(b[2], q[2]) - Math.max(b[0], q[0])) * Math.max(0, Math.min(b[3], q[3]) - Math.max(b[1], q[1])); });
          if (!best || cost < best.cost) best = { cost: cost, x: x, y: y, b: b };
        });
        if (m.spare && best.cost > 150) return;  // no room: the cross stands alone
        busy.push(best.b);
        if (!m.on) return;
        function text(s, font, y, ink) { c.font = font; c.strokeStyle = PV.col.surface; c.lineWidth = 3.5; c.strokeText(s, best.x, y); c.fillStyle = ink; c.fillText(s, best.x, y); }
        if (two) { text(m.n, F1, best.y - 7, PV.col.ink); text(m.s, F2, best.y + 7, PV.col.ink); } else text(m.s, F2, best.y, PV.col.ink);
      });
    }
    globe.overlay = function (o) {
      var c = o.ctx, now = performance.now();
      function xy(p) { var q = o.proj(p[0], p[1]); return q[2] > 0 ? [o.cx + q[0] * o.R, o.cy - q[1] * o.R] : null; }
      var T = xy(O.truth), A = xy(O.pred), B = xy(D.pred);
      if (st > 2 && B) {  // the answer without reasoning: a dot, its line to the true location
        c.setLineDash([3, 4]); c.beginPath(); o.line(o.arc(O.truth, D.pred), true);
        c.strokeStyle = PV.col.ink; c.globalAlpha = 0.45; c.lineWidth = 1; c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
        [[6.5, PV.col.surface], [4.5, PV.col.zs]].forEach(function (r) { c.beginPath(); c.arc(B[0], B[1], r[0], 0, 2 * Math.PI); c.fillStyle = r[1]; c.fill(); });
      }
      [A, B].forEach(function (p, k) {  // a mark lands
        var u = (now - hit[k]) / 700;
        if (!p || st < k + 2 || u >= 1) return;
        c.beginPath(); c.arc(p[0], p[1], 8 + 24 * u, 0, 2 * Math.PI); c.strokeStyle = PV.col.zs; c.globalAlpha = 1 - u; c.lineWidth = 2; c.stroke(); c.globalAlpha = 1;
        globe.invalidate();
      });
      if (!st || !T) return;
      var L = [], lines = [];  // the dot's label first: it has the least room
      if (B) { L.push({ p: B, r: 8, n: 'without reasoning', s: PV.fmt(D.km) + ' km', on: st > 2 }); lines.push([T, B]); }
      L.push({ p: T, r: 9, s: 'true location', on: true, spare: true });
      if (A) { L.push({ p: A, r: 10, n: 'with reasoning', s: PV.fmt(O.km) + ' km', on: st > 1 }); lines.push([T, A]); }
      labels(o, L, lines);
    };
    // where the globe shows p once centred on c at zoom z, on the page's viewport; null outside its frame
    function spot(p, c, z) {
      var a = p[0] * RD, b = (p[1] - c[1]) * RD, la = c[0] * RD, r = canvas.getBoundingClientRect(), R = (r.width / 2 - 8) * z;
      var x = Math.cos(a) * Math.sin(b) * R, y = (Math.cos(la) * Math.sin(a) - Math.sin(la) * Math.cos(a) * Math.cos(b)) * R;
      var front = Math.sin(la) * Math.sin(a) + Math.cos(la) * Math.cos(a) * Math.cos(b) > 0;
      return front && Math.abs(x) < r.width / 2 && Math.abs(y) < r.height / 2 ? [r.left + r.width / 2 + x, r.top + r.height / 2 - y] : null;
    }
    function grounded() { [].slice.call(root.querySelectorAll('.op-ghost')).forEach(function (f) { root.removeChild(f); }); }
    function fly(k, to) {  // a copy of run k, lit, shrinks onto its place on the globe
      if (!to) return;
      var r = RUN[k], a = r.getBoundingClientRect(), b = root.getBoundingClientRect(), g = r.cloneNode(true), s = 16 / a.width;
      g.classList.add('op-ghost'); g.setAttribute('aria-hidden', 'true');
      g.style.left = (a.left - b.left - root.clientLeft) + 'px'; g.style.top = (a.top - b.top - root.clientTop) + 'px';
      g.style.width = a.width + 'px'; g.style.height = a.height + 'px';
      root.appendChild(g);
      if (!k) g.querySelector('.op-body').scrollTop = body.scrollTop;
      g.getBoundingClientRect();  // laid out at its start
      g.style.transform = 'translate(' + (to[0] - a.left - a.width * s / 2) + 'px,' + (to[1] - a.top - a.height * s / 2) + 'px) scale(' + s + ')';
      g.style.opacity = 0;
    }
    function land(k) { grounded(); st = k + 2; hit[k] = performance.now(); marks(); RUN[k].classList.add('off'); }
    // a clock that runs only while the page is shown (frames), so a background tab starts the opening when it is looked at
    var ev = [], next = 0, clock = 0, last = null, raf = 0, STREAM = 2600, shown = 0, s0 = -1;  // s0: when the reasoning started to stream
    function follow(w) { var y = w.offsetTop - body.clientHeight + 28; if (y > body.scrollTop) body.scrollTop = y; }  // the newest line in view
    function stream() {
      if (s0 < 0) return;
      var n = Math.min(words.length, Math.ceil((clock - s0) / STREAM * words.length));
      if (n > shown) {
        if (shown) words[shown - 1].classList.remove('last');
        for (; shown < n; shown++) {
          words[shown].classList.add('on');
          if (words[shown].parentNode.classList.contains('op-cue')) words[shown].parentNode.classList.add('lit');
        }
        words[n - 1].classList.add('last'); follow(words[n - 1]);
      }
      if (n === words.length) s0 = -1;
    }
    function at(ms, f) { ev.push({ t: ms, f: f }); }
    function tick(now) {
      if (last != null) clock += Math.min(1000, now - last);
      last = now;
      while (next < ev.length && ev[next].t <= clock) ev[next++].f();
      stream();
      raf = next < ev.length || s0 >= 0 ? requestAnimationFrame(tick) : 0;
    }
    function reset(full) {
      cancelAnimationFrame(raf); ev = []; next = 0; clock = 0; last = null; st = 0; hit = [0, 0]; shown = 0; s0 = -1;
      sec.classList.remove('ask'); root.classList.remove('placed');
      if (full) sec.classList.remove('shown');
      words.forEach(function (w) { w.classList.remove('on', 'last'); });
      cues.forEach(function (c) { c.classList.remove('lit'); });
      RUN.forEach(function (r) { r.classList.remove('on', 'ans', 'sel', 'off', 'dim'); });
      km.classList.remove('on'); body.scrollTop = 0;
      grounded(); marks();
      view.turn(AMERICAS[0], AMERICAS[1], 0);
    }
    // full: the photo and the globe first; then the reasoning streams, its run is lit and sent to the globe; then the same for the answer without reasoning
    function play(full) {
      reset(full);
      var t = 0;
      if (full) { at(0, function () { sec.classList.add('shown'); }); t = 1000; }
      at(t, function () { cot.classList.add('on'); s0 = clock; });
      t += STREAM + 250;
      at(t, function () { words[words.length - 1].classList.remove('last'); cot.classList.add('ans'); root.classList.add('placed'); view.turn(mid[0], mid[1], 1200, zoom(), true); });
      at(t + 700, function () { st = 1; marks(); });
      at(t + 900, function () { cot.classList.add('sel'); });
      at(t + 1500, function () { fly(0, spot(O.pred, mid, zoom())); });
      at(t + 2400, function () { land(0); });
      t += 4200;
      at(t, function () { cot.classList.remove('sel'); cot.classList.add('dim'); dir.classList.add('on', 'ans'); });
      at(t + 900, function () { dir.classList.add('sel'); });
      at(t + 1500, function () { fly(1, spot(D.pred, [view.lat, view.lon], view.zoom)); });
      at(t + 2400, function () { land(1); });
      at(t + 4000, function () { dir.classList.remove('sel'); cot.classList.remove('dim'); km.classList.add('on'); body.scrollTo({ top: 0, behavior: 'smooth' }); });
      at(t + 5000, function () { sec.classList.add('ask'); });
      raf = requestAnimationFrame(tick);
    }
    btn.addEventListener('click', function () { play(false); });
    PV.onTheme.push(function () { globe.theme(); });
    globe.resize();
    reset(true);
    // starts once the visitor scrolls down to the panel (or after 2 s with it already on screen)
    var lead = sec.querySelector('.op-ask'), started = false, wait = 0;
    function reached() { return root.getBoundingClientRect().top < window.innerHeight * 0.8; }
    function start() {
      if (started) return;
      started = true; clearTimeout(wait); window.removeEventListener('scroll', onScroll);
      play(true);
    }
    function onScroll() { if (window.scrollY > 0 && reached()) start(); }
    if (!lead) play(true);
    else {
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      if (!started && reached()) wait = setTimeout(start, 2000);
    }
  })();

  // ---- the teaser: the words' probe puts both photos in one place, the image tokens split them
  (function () {
    var P = window.PAIR, root = PV.$('tz');
    if (!P || !root) return;
    var LANES = ['pa', 'pb'], M = ['E0', 'A'], grids = {}, hue = [], halo = '', st = 0;
    var LABEL = ['Predicted distribution for text tokens', 'Predicted distribution for vision tokens'];
    function grid(k, m) { return grids[k + m] || (grids[k + m] = PV.decode(P.photos[k].maps[m].z)); }
    P.photos.forEach(function (ph, k) {
      var f = el('figure', { 'class': 'tz-card' }, root);
      var img = el('img', { 'class': 'tz-photo fade', src: 'img/pairs/' + ph.key + '.jpg', alt: 'Photo taken in ' + ph.name, 'data-full': 'img/pairs/' + ph.key + '_f.jpg' }, f);
      PV.zoomable(img);
      var cap = el('figcaption', { 'class': 'tz-name' }, f);
      el('i', { 'class': 'tz-dot', style: 'background:var(--' + LANES[k] + ')' }, cap);
      el('span', {}, cap, ph.name);
      var ul = el('ul', { 'class': 'tz-text fade' }, f);
      ph.lines.forEach(function (line) {
        var li = el('li', {}, ul);
        line.forEach(function (s) { el('span', s[1] < 0 ? {} : { 'class': 'tz-cue', 'data-g': String(s[1] % 8) }, li, s[0]); });
      });
    });
    var world = el('div', { 'class': 'tz-world' }, root);
    var canvas = el('canvas', { 'class': 'globe', 'aria-label': 'Both photos’ predicted distributions on the globe' }, world);
    var state = el('div', { 'class': 'tz-state' }, world);
    var ctrl = el('div', { 'class': 'tz-ctrl' }, world);
    var seg = el('div', { 'class': 'seg', role: 'group', 'aria-label': 'Probed tokens' }, ctrl);
    var bs = ['Text tokens', 'Vision tokens'].map(function (t, i) {
      var b = el('button', { type: 'button' }, seg, t);
      b.addEventListener('click', function () { loop.pause(); loop.set(i); });
      return b;
    });
    var btn = el('button', { 'class': 'play', type: 'button' }, ctrl);
    var view = new PV.View(P.view[0], P.view[1]), globe = new PV.Globe(canvas, view, { max: 440 });
    function colours() { hue = LANES.map(function (l) { return PV.css('--' + l); }); halo = PV.css('--halo'); }
    colours();
    globe.overlay = function (o) {
      var ctx = o.ctx;
      P.photos.forEach(function (ph, k) {
        var m = ph.maps[M[st]].mode, p = o.proj(m[0], m[1]), t = o.proj(ph.truth[0], ph.truth[1]);
        if (p[2] > 0) [[halo, 4.5], [hue[k], 2]].forEach(function (s) {
          ctx.strokeStyle = s[0]; ctx.lineWidth = s[1]; ctx.beginPath(); ctx.arc(o.cx + p[0] * o.R, o.cy - p[1] * o.R, 6.5, 0, 2 * Math.PI); ctx.stroke();
        });
        if (t[2] > 0) cross(ctx, o.cx + t[0] * o.R, o.cy - t[1] * o.R, hue[k], halo);
      });
    };
    function go(i) {
      st = i;
      root.className = 'panel tz ' + (i ? 'image' : 'words');
      bs.forEach(function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      state.textContent = LABEL[i];
      if (i) view.turn(5, -38, 1100); else view.turn(24, -72, 1100);
      globe.showMany(P.photos.map(function (ph, k) { return { bytes: grid(k, M[i]), lane: LANES[k] }; }), { truth: null, mode: null, ms: 1100 });
    }
    var loop = Loop(root, 2, function () { return 4200; }, go, btn);
    PV.onTheme.push(function () { colours(); globe.theme(); });
    globe.resize();
  })();

  // the VLM as the layers figure draws it: image tokens on the upper row, the answer's below; on phones, two columns
  var VLMG = {
    h: { vb: '0 0 620 330', photo: [8, 40, 150, 112], enc: [196, 56, 104, 80], tok: [196, 218, 104, 56], llm: [360, 24, 210, 282],
      fo: [6, 176, 178, 150], d: [184, 178], taps: [[330, 96], [600, 96], [600, 246], [330, 246]],
      wires: ['M158,96 H196', 'M300,96 H360', 'M360,96 H600', 'M184,246 H196', 'M300,246 H360', 'M360,246 H600'] },
    v: { vb: '0 0 350 446', photo: [0, 0, 172, 129], enc: [34, 150, 104, 60], tok: [210, 168, 104, 48], llm: [20, 252, 310, 150],
      fo: [180, 0, 170, 150], d: [174, 162], taps: [[86, 232], [86, 432], [262, 432], [262, 232]],
      wires: ['M86,129 V150', 'M86,210 V252', 'M86,252 V432', 'M262,150 V168', 'M262,216 V252', 'M262,252 V432'] }
  };
  function vlmPhone() { return !!(window.matchMedia && matchMedia('(max-width: 640px)').matches); }
  function vlmBase(parent, g, label) {
    var s = svg('svg', { viewBox: g.vb, role: 'img', 'aria-label': label }, parent);
    var under = svg('g', {}, s), over = svg('g', {}, s);
    function boxAt(b, lab) {
      svg('rect', { 'class': 'box', x: b[0], y: b[1], width: b[2], height: b[3], rx: 10 }, under);
      lab.forEach(function (t, i) { svg('text', { 'class': 'lbl', x: b[0] + b[2] / 2, y: b[1] + b[3] / 2 + (i - (lab.length - 1) / 2) * 18 }, under, t); });
    }
    svg('image', { href: 'img/layer.jpg', x: g.photo[0], y: g.photo[1], width: g.photo[2], height: g.photo[3], preserveAspectRatio: 'xMidYMid slice' }, under);
    boxAt(g.enc, ['vision', 'encoder']); boxAt(g.tok, ['tokenizer']); boxAt(g.llm, ['LLM']);
    g.wires.forEach(function (d) { svg('path', { 'class': 'wire', d: d }, over); });
    return { s: s, under: under, over: over };
  }
  function clues(D) {
    return D ? D.text.split('\n').filter(function (l) { return /^\s*\*/.test(l); }).map(function (l) { return l.replace(/^\s*\*\s*/, '').replace(/\*\*/g, ''); }) : [];
  }

  // ---- section 1's opening: the frozen VLM reads the photo and the clues it generated in one pass; the trained probe then
  // reads the image tokens and the generated text tokens at three of Gemma-4-E2B's probed depths, and gives the photo's density there.
  // Rows as in the figure below; columns on phones
  (function () {
    var root = PV.$('pa');
    if (!root) return;
    var STOPS = [[0, 0], [0, 14], [0, 35], [1, 0], [1, 14], [1, 35]], cues = clues(window.LAYER).slice(0, 3);
    // the LLM drawn with NL layers (Gemma-4-E2B has 35): layer l on drawn layer dl(l), the layers' pitch P
    var NL = 20, P = 9 * 35 / NL;
    function dl(l) { return l ? Math.max(1, Math.round(l * NL / 35)) : 0; }
    // at(row, layer): row 0 the image tokens, 1 the generated text tokens; layer 0 on the wire into the LLM, layer l on its slab;
    // slab(row, i): that row's half of layer i + 1
    var GEO = {
      h: { vb: '0 0 744 352', at: function (r, l) { return [l ? 262 - P / 2 + P * dl(l) : 242, r ? 246 : 96]; }, into: function (r) { return [254, r ? 246 : 96]; },
        photo: [0, 51, 120, 90], enc: [140, 64, 90, 64], gen: [0, 206, 130, 80], tok: [140, 214, 90, 64], llm: [254, 60, 331, 230],
        slab: function (r, i) { return [263 + P * i, r ? 174 : 64, P - 2, r ? 112 : 104]; },
        band: function (r) { return [255, r ? 172 : 62, 14, r ? 116 : 108]; }, shift: function (v) { return 'translate(' + v + 'px, 0px)'; },
        wires: { ph: 'M120,96 H140', a: 'M230,96 H254', gt: 'M130,246 H140', t: 'M230,246 H254' },
        line: function (i) { return [7, 221 + 17 * i]; }, chars: 21, title: [420, 79], frost: [447, 79],
        unit: function (r, p) { return [p[0], r ? 329 : 23]; },
        cable: function (r, p, d) { return 'M' + p[0] + ',' + (r ? p[1] + d : p[1] - d) + ' V' + (r ? 314 : 38); },
        pbox: [84, 30], flame: [-23, 1], ptext: 8.5, out: [668, 175, 72], link: function (r, u) { return 'M' + (u[0] + 42) + ',' + u[1] + ' H668 V' + (r ? 256 : 94); } },
      v: { vb: '0 0 350 662', at: function (r, l) { return [r ? 234 : 116, l ? 214 - P / 2 + P * dl(l) : 183]; }, into: function (r) { return [r ? 234 : 116, 206]; },
        photo: [56, 0, 120, 90], enc: [70, 104, 92, 56], gen: [180, 0, 168, 90], tok: [188, 104, 92, 56], llm: [86, 206, 178, 331],
        slab: function (r, i) { return [r ? 178 : 90, 215 + P * i, 82, P - 2]; },
        band: function (r) { return [r ? 176 : 88, 207, 86, 14]; }, shift: function (v) { return 'translate(0px, ' + v + 'px)'; },
        wires: { ph: 'M116,90 V104', a: 'M116,160 V206', gt: 'M234,90 V104', t: 'M234,160 V206' },
        line: function (i) { return [187, 18 + 18 * i]; }, chars: 28, title: [166, 190], frost: [193, 190],
        unit: function (r, p) { return [r ? 313 : 37, p[1]]; },
        cable: function (r, p, d) { return 'M' + (r ? p[0] + d : p[0] - d) + ',' + p[1] + ' H' + (r ? 278 : 72); },
        pbox: [70, 26], flame: [-22.5, 0.85], ptext: 7, out: [175, 604, 56], link: function (r, u) { return 'M' + u[0] + ',' + (u[1] + 13) + ' V604 H' + (r ? 240 : 110); } }
    };
    var mq = window.matchMedia ? matchMedia('(max-width: 640px)') : null;
    var g, s = null, F, enc, tok, slabs, lit, band, unit, cable, link, dens, marks, dot, T = [], live = false, snaps = {};
    // the probe's output at a stop: the photo's real density, smoothed over the land (SIG degrees) and brightened (cells within SPAN
    // nats of the peak, the colour on a GAMMA curve), so a small globe shows it; a view on the photo's place, or on the far peak
    var SIG = 2, SPAN = 5, GAMMA = 0.6;
    function vivid(k) {
      var m = window.LAYER.maps[k], o = PV.vivid(m.z, window.MAPS['layer/' + k].r, SIG, SPAN, GAMMA);
      // the view: the photo's place; a far peak within 120 degrees of it, both on a whole hemisphere; farther, the peak alone
      var t = window.LAYER.truth, u = [t, m.mode].map(function (p) { var la = p[0] * Math.PI / 180, lo = p[1] * Math.PI / 180; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; });
      var ang = Math.acos(Math.min(1, u[0][0] * u[1][0] + u[0][1] * u[1][1] + u[0][2] * u[1][2])) * 180 / Math.PI, h = [0, 1, 2].map(function (q) { return u[0][q] + u[1][q]; });
      var mid = [Math.atan2(h[2], Math.hypot(h[0], h[1])) * 180 / Math.PI, Math.atan2(h[1], h[0]) * 180 / Math.PI];
      return { g: o.g, r: o.r, c: m.km <= 4000 ? t : ang <= 120 ? mid : m.mode, z: m.km <= 4000 ? 1.3 : ang <= 120 ? 1 : 1.3 };
    }
    function snap(r, l) {
      var k = (r ? 'txt' : 'img') + l;
      if (!snaps[k]) {
        var m = vivid(k);
        snaps[k] = PV.snap({ k: 'g', c: m.c, t: window.LAYER.truth, lane: r ? 'txt' : l ? 'imgb' : 'img', g: m.g, r: 0 }, 2 * g.out[2], m.z);  // flat
      }
      return snaps[k];
    }
    function col(r, l) {
      return r ? 'var(--txt)' : l === 0 ? 'var(--img)' : l === 35 ? 'var(--imgb)' : 'color-mix(in srgb, var(--imgb) ' + Math.round(100 * l / 35) + '%, var(--img))';
    }
    function letter(r, l) { return r ? (l === 35 ? 'C' : '') : l === 0 ? 'A' : l === 35 ? 'B' : ''; }
    function cut(t, n) { return t.length > n ? t.slice(0, n - 1).replace(/[\s,]+$/, '') + '…' : t; }
    function frost(x, y) {  // a snowflake: frozen
      var f = svg('g', { 'class': 'frost', transform: 'translate(' + x + ',' + y + ')' }, s);
      [0, 60, 120, 180, 240, 300].forEach(function (a) { svg('path', { d: 'M0,0 V-8 M0,-4.4 L-2.7,-7 M0,-4.4 L2.7,-7', transform: 'rotate(' + a + ')' }, f); });
    }
    function flame(parent, x, k) {  // a flame: trained
      var f = svg('g', { 'class': 'flame', transform: 'translate(' + x + ',-0.5) scale(' + k + ')' }, parent);
      svg('path', { d: 'M0.8,-8 C1.6,-4.6 6,-3 6,1.8 C6,5.3 3.3,8 0,8 C-3.3,8 -6,5.3 -6,1.8 C-6,-0.4 -4.9,-2 -3.6,-3.4 C-3.5,-2 -2.8,-1 -1.7,-0.8 C-2.4,-3.8 -1,-6.6 0.8,-8 Z' }, f);
      svg('path', { 'class': 'in', d: 'M0.3,8 C-1.7,8 -3,6.7 -3,5 C-3,3.3 -1.5,2.4 -0.3,0.7 C1,2.2 3,3.3 3,5.2 C3,6.8 1.9,8 0.3,8 Z' }, f);
    }
    function build() {
      g = GEO[mq && mq.matches ? 'v' : 'h'];
      if (s) root.removeChild(s);
      s = svg('svg', { viewBox: g.vb, role: 'img', 'aria-label': 'A trained probe reading the frozen VLM’s image and generated text tokens at several LLM layers' }, root);
      var a0 = g.into(0), a1 = g.at(0, 35);
      s.innerHTML = '<defs><marker id="pa-h" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="var(--ink2)"/></marker>'
        + '<linearGradient id="pa-g" gradientUnits="userSpaceOnUse" x1="' + a0[0] + '" y1="' + a0[1] + '" x2="' + a1[0] + '" y2="' + a1[1] + '">'
        + '<stop offset="0" style="stop-color:var(--img)"/><stop offset="1" style="stop-color:var(--imgb)"/></linearGradient>'
        + '<clipPath id="pa-c"><circle r="' + g.out[2] + '"/></clipPath></defs>';
      function rect(b, cls, rx) { return svg('rect', { 'class': cls, x: b[0], y: b[1], width: b[2], height: b[3], rx: rx }, s); }
      function box(b, lab, cold) {
        var r = rect(b, 'box', 10);
        lab.forEach(function (t, i) { svg('text', { 'class': 'lbl', x: b[0] + b[2] / 2, y: b[1] + b[3] / 2 + (i - (lab.length - 1) / 2) * 17 }, s, t); });
        if (cold) frost(b[0] + b[2] - 11, b[1] + 11);
        return r;
      }
      svg('image', { href: 'img/layer.jpg', x: g.photo[0], y: g.photo[1], width: g.photo[2], height: g.photo[3], preserveAspectRatio: 'xMidYMid slice' }, s);
      enc = box(g.enc, ['vision', 'encoder'], true);
      tok = box(g.tok, ['tokenizer'], true); tok.classList.add('t');
      box(g.gen, []);
      [0, 1, 2, 3].forEach(function (i) { var p = g.line(i); svg('text', { 'class': i ? 'gt' : 'gl', x: p[0], y: p[1] }, s, i ? cut(cues[i - 1] || '', g.chars) : 'generated text'); });
      rect(g.llm, 'box', 10);
      slabs = [0, 1].map(function (r) { var o = []; for (var i = 0; i < NL; i++) o.push(rect(g.slab(r, i), 'slab', 1.5)); return o; });
      lit = null;
      band = [0, 1].map(function (r) { return rect(g.band(r), 'band', 4); });
      svg('text', { 'class': 'lbl b', x: g.title[0], y: g.title[1] }, s, 'LLM'); frost(g.frost[0], g.frost[1]);
      F = {};
      function wire(k, d, stroke) { svg('path', { 'class': 'wire', d: d }, s); F[k] = svg('path', { 'class': 'flow', d: d, style: 'stroke:' + stroke }, s); }
      wire('ph', g.wires.ph, 'var(--ink2)'); wire('a', g.wires.a, 'var(--img)'); wire('gt', g.wires.gt, 'var(--txt)'); wire('t', g.wires.t, 'var(--txt)');
      [0, 1].forEach(function (r) { var p = g.into(r), q = g.at(r, 35); wire('r' + r, 'M' + p[0] + ',' + p[1] + ' L' + q[0] + ',' + q[1], r ? 'var(--txt)' : 'url(#pa-g)'); });
      cable = svg('path', { 'class': 'cable' }, s);
      dot = svg('circle', { 'class': 'pa-dot', r: 5.5 }, s);
      marks = {};
      [[0, 0], [0, 35], [1, 35]].forEach(function (m) {  // A, B, C; the other depths show only while probed
        var p = g.at(m[0], m[1]), c = col(m[0], m[1]), t = svg('g', { 'class': 'pa-tap' }, s);
        var o = { c: svg('circle', { cx: p[0], cy: p[1], r: 11, style: 'stroke:' + c }, t), t: svg('text', { x: p[0], y: p[1] + 0.5 }, t, letter(m[0], m[1])) };
        o.on = function (on) { o.c.style.fill = on ? c : 'var(--surface)'; o.t.style.fill = on ? 'var(--surface)' : c; };
        o.on(false);
        marks[m[0] + ':' + m[1]] = o;
      });
      unit = svg('g', { 'class': 'pa-probe' }, s);
      svg('rect', { 'class': 'pbox', x: -g.pbox[0] / 2, y: -g.pbox[1] / 2, width: g.pbox[0], height: g.pbox[1], rx: 8 }, unit);
      flame(unit, g.flame[0], g.flame[1]);
      svg('text', { 'class': 'lbl b', x: g.ptext, y: 0.5 }, unit, 'probe');
      // the probe's output: one globe beside the LLM, empty until a site is probed
      link = svg('path', { 'class': 'arrow', d: 'M0,0', 'marker-end': 'url(#pa-h)' }, s);
      var gl = svg('g', { transform: 'translate(' + g.out[0] + ',' + g.out[1] + ')' }, s), R = g.out[2];
      svg('circle', { 'class': 'earth', cx: 0, cy: 0, r: R }, gl);
      svg('ellipse', { 'class': 'grat', cx: 0, cy: 0, rx: 0.44 * R, ry: R }, gl);
      svg('path', { 'class': 'grat', d: 'M' + -R + ',0 H' + R + ' M' + -0.856 * R + ',' + -0.52 * R + ' H' + 0.856 * R + ' M' + -0.856 * R + ',' + 0.52 * R + ' H' + 0.856 * R }, gl);
      dens = svg('image', { 'class': 'dens', x: -R, y: -R, width: 2 * R, height: 2 * R, 'clip-path': 'url(#pa-c)' }, gl);
      svg('circle', { 'class': 'rim', cx: 0, cy: 0, r: R }, gl);
    }
    function later(ms, f) { T.push(setTimeout(f, ms)); }
    function hide(p) { var L = p.getTotalLength(); p.style.transition = 'none'; p.style.strokeDasharray = L + ' ' + L; p.style.strokeDashoffset = L; }
    function draw(p, ms) { getComputedStyle(p).strokeDashoffset; p.style.transition = 'stroke-dashoffset ' + ms + 'ms ease'; p.style.strokeDashoffset = 0; }
    function gone(p) { p.style.transition = 'none'; p.style.opacity = 0; }
    function hot(r, ms) { r.classList.add('hot'); later(ms, function () { r.classList.remove('hot'); }); }
    function place(u) { unit.style.transform = 'translate(' + u[0] + 'px, ' + u[1] + 'px)'; }
    // the probed site: its letter filled, or a dot; the probed row's half of that layer lit
    function mark(r, l) {
      Object.keys(marks).forEach(function (k) { marks[k].on(k === r + ':' + l); });
      var p = r < 0 ? null : g.at(r, l), d = p && !letter(r, l);
      dot.style.opacity = d ? 1 : 0;
      if (d) { dot.setAttribute('cx', p[0]); dot.setAttribute('cy', p[1]); dot.style.fill = col(r, l); }
      if (lit) lit.style.fill = '';
      lit = p && l > 0 ? slabs[r][dl(l) - 1] : null;
      if (lit) lit.style.fill = 'color-mix(in srgb, ' + col(r, l) + ' 50%, var(--surface))';
    }
    function sweep(ms) {  // the image tokens' half and the text tokens' half, together
      band.forEach(function (b, r) {
        b.style.transition = 'none'; b.style.transform = ''; b.style.opacity = 1;
        b.style.fill = 'color-mix(in srgb, var(--' + (r ? 'txt' : 'img') + ') 30%, transparent)';
      });
      band.forEach(function (b) { getComputedStyle(b).transform; });
      band.forEach(function (b) { b.style.transition = 'transform ' + ms + 'ms linear, opacity .3s ease'; b.style.transform = g.shift(315); });
      later(ms, function () { band.forEach(function (b) { b.style.opacity = 0; }); });
    }
    function probe(r, l, first) {
      var p = g.at(r, l), d = letter(r, l) ? 11 : 5.5;
      dens.classList.remove('on');
      if (first) { unit.style.transition = 'none'; place(g.unit(r, p)); unit.style.opacity = 0; getComputedStyle(unit).opacity; unit.style.transition = ''; unit.style.opacity = 1; }
      else place(g.unit(r, p));
      mark(r, l);
      cable.setAttribute('d', g.cable(r, p, d)); hide(cable);
      link.setAttribute('d', g.link(r, g.unit(r, p))); gone(link);
      later(first ? 300 : 420, function () { draw(cable, 200); });
      later(first ? 500 : 620, function () { getComputedStyle(link).opacity; link.style.transition = 'opacity .24s ease'; link.style.opacity = 1; });
      later(first ? 760 : 880, function () { dens.setAttribute('href', snap(r, l)); dens.classList.add('on'); });
    }
    function reset() {
      T.forEach(clearTimeout); T = [];
      Object.keys(F).forEach(function (k) { hide(F[k]); });
      hide(cable); gone(link); dens.classList.remove('on'); unit.style.opacity = 0; band.forEach(function (b) { b.style.opacity = 0; }); mark(-1, -1);
      [enc, tok].forEach(function (r) { r.classList.remove('hot'); });
    }
    function run() {
      reset();
      later(150, function () { draw(F.ph, 300); draw(F.gt, 300); });
      later(400, function () { hot(enc, 600); hot(tok, 600); });
      later(750, function () { draw(F.a, 250); draw(F.t, 250); });
      later(1000, function () { draw(F.r0, 1200); draw(F.r1, 1200); sweep(1200); });
      var t = 2700;
      [0, 1].forEach(function (r) {
        var row = STOPS.filter(function (x) { return x[0] === r; });
        row.forEach(function (x, i) { later(t + i * 2000, function () { probe(r, x[1], i === 0); }); });
        t += row.length * 2000 + 700;  // the row's last stop (B, C) held longer
        later(t - 250, function () { unit.style.opacity = 0; gone(link); dens.classList.remove('on'); hide(cable); mark(-1, -1); });
        t += 300;
      });
      later(t + 500, run);
    }
    build();
    reset();
    if (mq) mq.addEventListener('change', function () { T.forEach(clearTimeout); T = []; snaps = {}; build(); if (live) run(); else reset(); });
    PV.onTheme.push(function () { snaps = {}; });
    if (!('IntersectionObserver' in window)) { live = true; run(); return; }
    new IntersectionObserver(function (es) {
      var v = es[0].isIntersecting;
      if (v && !live) { live = true; run(); } else if (!v && live) { live = false; reset(); }
    }, { threshold: 0.3 }).observe(root);
  })();

  // ---- one photo read along Gemma-4-E2B: A, B, C, the tokenized answer, then the VLM's own answer D
  (function () {
    var D = window.LAYER, root = PV.$('ly');
    if (!D || !root) return;
    var S = [  // site, lane, the answer box's state; the wires stay grey, only the probed feature takes a colour
      { k: 'img0', lane: 'img', box: '' },
      { k: 'img35', lane: 'imgb', box: '' },
      { k: 'txt35', lane: 'txt', box: '' },
      { k: 'txt0', lane: 'txt', box: '' },
      { k: 'zs', lane: 'zs', box: 'zs' }
    ];
    var box = el('div', { 'class': 'vlm' }, root), mq = window.matchMedia ? matchMedia('(max-width: 640px)') : null;
    var cues = clues(D).slice(0, 7);
    var taps, dc, dt, ans;
    function build() {
      var g = VLMG[mq && mq.matches ? 'v' : 'h'];
      box.textContent = '';
      var V = vlmBase(box, g, 'Where the probe reads Gemma-4-E2B'), s = V.s;
      var fo = svg('foreignObject', { x: g.fo[0], y: g.fo[1], width: g.fo[2], height: g.fo[3] }, V.under);
      ans = el('div', { 'class': 'ans' }, fo);
      taps = g.taps.map(function (t, i) {
        var k = ['A', 'B', 'C', ''][i];
        var gg = svg('g', { 'class': 'tap', tabindex: '0', role: 'button', 'aria-label': k ? 'Probe at ' + k : 'Probe on the tokenized answer' }, s);
        var c = svg('circle', { cx: t[0], cy: t[1], r: k ? 12 : 7 }, gg);
        var tx = k ? svg('text', { x: t[0], y: t[1] + 0.5 }, gg, k) : null;
        function pick() { loop.pause(); loop.set(i); }
        gg.addEventListener('click', pick);
        gg.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        return { c: c, t: tx };
      });
      var dl = svg('g', { 'class': 'dlab tap', tabindex: '0', role: 'button', 'aria-label': 'The VLM’s own answer, D' }, s);
      dc = svg('circle', { cx: g.d[0], cy: g.d[1], r: 12 }, dl); dt = svg('text', { x: g.d[0], y: g.d[1] + 0.5 }, dl, 'D');
      dl.addEventListener('click', function () { loop.pause(); loop.set(4); });
    }
    build();
    var world = el('div', { 'class': 'ly-world' }, root);
    var canvas = el('canvas', { 'class': 'globe', 'aria-label': 'The predicted distribution' }, world);
    var km = el('div', { 'class': 'ly-km' }, world);
    var btn = el('button', { 'class': 'play', type: 'button' }, world);
    var grids = {}, col = {}, cur = 0;
    function colours() { ['img', 'imgb', 'txt', 'zs', 'surface'].forEach(function (k) { col[k] = PV.css('--' + k); }); }
    colours();
    var LEAN = PV.hash.lean != null ? +PV.hash.lean : 26;  // the target above the disc's centre: its relief seen from the side
    var view = new PV.View(D.truth[0] - LEAN, D.truth[1]), globe = new PV.Globe(canvas, view, { max: 440, fit: PV.hash.fit != null ? +PV.hash.fit : PV.relief.fit, names: true });
    function text(zs) {
      ans.textContent = '';
      if (zs) { el('code', {}, ans, JSON.stringify(D.answer)); return; }
      var ul = el('ul', {}, ans);
      cues.forEach(function (l) { el('li', {}, ul, l); });
    }
    function go(i) {
      cur = i;
      var q = S[i];
      taps.forEach(function (t, k) {
        var me = k === i, cc = col[S[k].lane];
        t.c.style.stroke = cc; t.c.style.fill = me ? cc : col.surface;
        if (t.t) t.t.style.fill = me ? col.surface : cc;
      });
      dc.style.stroke = col.zs; dc.style.fill = i === 4 ? col.zs : col.surface; dt.style.fill = i === 4 ? col.surface : col.zs;
      text(q.box === 'zs');
      ans.className = 'ans ' + q.box;
      ans.style.opacity = q.box || q.k === 'txt35' || q.k === 'txt0' ? 1 : 0.55;
      var m = D.maps[q.k];
      grids[q.k] = grids[q.k] || PV.decode(m.z);
      globe.show(grids[q.k], { lane: q.lane, truth: D.truth, mode: m.mode, cn: window.COUNTRIES && window.COUNTRIES.truth.layer, ms: 900, r: (window.MAPS['layer/' + q.k] || {}).r });
      var c0 = m.km > 4000 ? m.mode : D.truth;  // a far prediction: the globe turns to it
      view.turn(c0[0] - LEAN, c0[1], 900);
      km.textContent = PV.fmt(m.km) + ' km';
    }
    var loop = Loop(root, S.length, function () { return 2800; }, go, btn);
    if (mq) mq.addEventListener('change', function () { build(); go(cur); });
    PV.onTheme.push(function () { colours(); globe.theme(); go(cur); });
    globe.resize();
  })();

  // ---- the cost chart: the tabbed site's
  PV.current = 'cost';
  if (PV.onShow.cost) PV.onShow.cost();
  // its families appear one after the other once the chart comes into view
  (function () {
    var tc = PV.$('tab-cost'), ch = PV.$('cost-chart');
    if (!tc || !ch || !('IntersectionObserver' in window)) return;
    tc.setAttribute('data-show', 0);
    var seen = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      seen.disconnect();
      [1, 2, 3, 4].forEach(function (k) {
        setTimeout(function () { if (k < 4) tc.setAttribute('data-show', k); else tc.removeAttribute('data-show'); }, 150 + (k - 1) * 550);
      });
    }, { threshold: 0.3 });
    seen.observe(ch);
  })();

  // ---- LoRA on the LLM: one photo's 20 nearest photos under A and under B along training
  (function () {
    var L = window.LORA, root = PV.$('lo');
    if (!L || !root) return;
    function pad4(j) { return ('000' + j).slice(-4); }
    function put(img, j) { img.src = 'img/n' + pad4(j) + '.jpg'; img.setAttribute('data-full', 'img/nf' + pad4(j) + '.jpg'); }
    var q = el('figure', { 'class': 'lo-query' }, root);
    var qi = el('img', { src: 'img/lp' + L.photo + '.jpg', alt: 'The query photo', 'data-full': 'img/lf' + L.photo + '.jpg' }, q);
    PV.zoomable(qi);
    var grids = el('div', { 'class': 'lo-grids' }, root), count = el('div', { 'class': 'lo-count', 'aria-live': 'polite' }, grids);
    function row(letter) {
      var r = el('div', { 'class': 'lo-row' }, grids);
      el('span', { 'class': 'cc ' + letter.toLowerCase(), 'aria-hidden': 'true' }, r, letter);
      var g = el('div', { 'class': 'lo-grid', role: 'list', 'aria-label': 'The 20 nearest photos under ' + letter }, r);
      var cells = [];
      for (var i = 0; i < L.k; i++) { var im = el('img', { alt: '', role: 'listitem', decoding: 'async' }, g); PV.zoomable(im); cells.push(im); }
      return cells;
    }
    var gA = row('A'), gB = row('B');
    // A's neighbours in the order they join B for good (then those that leave or never join), so the gain fills
    // the row; B's row under A's: the same photo where it is shared, B's other neighbours elsewhere
    var ins = L.steps.map(function (st) { var o = {}; L.nn[st.key].forEach(function (n) { o[n[0]] = 1; }); return o; });
    var ORD = L.nn.A.map(function (n, r) {
      var j = n[0], first = -1, stay = ins.length;
      ins.forEach(function (o, i) { if (o[j] && first < 0) first = i; });
      while (stay > 0 && ins[stay - 1][j]) stay--;
      return { j: j, key: [stay < ins.length ? stay : 1e3, first < 0 ? 1e3 : first, r] };
    }).sort(function (x, y) { for (var i = 0; i < 3; i++) if (x.key[i] !== y.key[i]) return x.key[i] - y.key[i]; return 0; })
      .map(function (x) { return x.j; });
    ORD.forEach(function (j, k) { put(gA[k], j); });
    Object.keys(L.pos).forEach(function (j) { var im = new Image(); im.src = 'img/n' + pad4(+j) + '.jpg'; });  // every step's thumbnails, ahead
    var side = el('div', { 'class': 'lo-side' }, root);
    function vs(other) {
      var t = el('div', { 'class': 'lo-vs' }, null);
      t.innerHTML = '<span class="cc b">B</span> vs ' + other
        + '<button type="button" class="i-btn" data-help="cka" aria-label="What are CKA and the 20 nearest neighbors overlap?">i</button>';
      return t;
    }
    side.appendChild(vs('<span class="cc a">A</span>'));
    var c = svg('svg', { viewBox: '-8 -14 236 150', 'aria-label': 'CKA and 20-NN overlap between A and B over LoRA training' }, side);
    var X = function (t) { return 28 + t / 100000 * 190; }, Y = function (v) { return 112 - (v - 0.3) / 0.7 * 106; };
    [0.4, 0.6, 0.8, 1.0].forEach(function (v) {
      svg('line', { 'class': 'axis', x1: 28, x2: 218, y1: Y(v), y2: Y(v), 'stroke-opacity': 0.4 }, c);
      svg('text', { 'class': 'tick', x: 22, y: Y(v) + 3, 'text-anchor': 'end' }, c, v.toFixed(1));
    });
    [[0, '0'], [50000, '50k'], [100000, '100k']].forEach(function (t) { svg('text', { 'class': 'tick', x: X(t[0]), y: 126, 'text-anchor': 'middle' }, c, t[1]); });
    svg('text', { 'class': 'tick', x: 123, y: 140, 'text-anchor': 'middle' }, c, 'LoRA training steps');
    [['cka', '--cka', 'CKA', 28], ['nn20_L0', '--nn', '20-NN overlap', 110]].forEach(function (m) {
      var pts = L.evo.step.map(function (t, i) { return X(t) + ',' + Y(L.evo[m[0]][i]); }).join(' ');
      svg('polyline', { points: pts, fill: 'none', stroke: 'var(' + m[1] + ')', 'stroke-width': 2.2 }, c);
      svg('line', { x1: m[3], x2: m[3] + 14, y1: -6, y2: -6, stroke: 'var(' + m[1] + ')', 'stroke-width': 2.4 }, c);
      svg('text', { 'class': 'tick term-svg', 'data-help': 'cka', x: m[3] + 18, y: -3 }, c, m[2]);
    });
    var cursor = svg('line', { x1: 0, x2: 0, y1: 6, y2: 112, stroke: 'var(--ink)', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }, c);
    var btn = el('button', { 'class': 'play', type: 'button' }, el('div', { 'class': 'lo-ctrl' }, side));
    // Fig. 7's right panel: B against the positions, A's levels dashed in each measure's colour
    var N = window.NUM, gcur = null, geo = PV.$('lo-geo');
    if (geo && N) {
      var gs = svg('svg', { viewBox: '-8 -16 300 172', 'aria-label': 'CKA and 20-NN overlap between B and the positions over LoRA training' }, null);
      geo.insertBefore(gs, geo.firstChild);
      geo.insertBefore(vs('S²'), gs);
      var GX = function (t) { return 34 + t / 100000 * 250; }, GY = function (v) { return 130 - (v - 0.04) / 0.07 * 124; };
      [0.04, 0.06, 0.08, 0.10].forEach(function (v) {
        svg('line', { 'class': 'axis', x1: 34, x2: 284, y1: GY(v), y2: GY(v), 'stroke-opacity': 0.4 }, gs);
        svg('text', { 'class': 'tick', x: 28, y: GY(v) + 3, 'text-anchor': 'end' }, gs, v.toFixed(2));
      });
      [[0, '0'], [50000, '50k'], [100000, '100k']].forEach(function (t) { svg('text', { 'class': 'tick', x: GX(t[0]), y: 144, 'text-anchor': 'middle' }, gs, t[1]); });
      svg('text', { 'class': 'tick', x: 159, y: 158, 'text-anchor': 'middle' }, gs, 'LoRA training steps');
      [['cka_gps', '--cka', 'CKA', 34, N.a_cka_gps], ['nn20_gps', '--nn', '20-NN overlap', 110, N.lora.A_geo]].forEach(function (m) {
        svg('line', { x1: 34, x2: 284, y1: GY(m[4]), y2: GY(m[4]), stroke: 'var(' + m[1] + ')', 'stroke-width': 1.6, 'stroke-dasharray': '5 4' }, gs);
        var pts = L.evo.step.map(function (t, i) { return GX(t) + ',' + GY(L.evo[m[0]][i]); }).join(' ');
        svg('polyline', { points: pts, fill: 'none', stroke: 'var(' + m[1] + ')', 'stroke-width': 2.2 }, gs);
        svg('line', { x1: m[3], x2: m[3] + 14, y1: -8, y2: -8, stroke: 'var(' + m[1] + ')', 'stroke-width': 2.4 }, gs);
        svg('text', { 'class': 'tick term-svg', 'data-help': 'cka', x: m[3] + 18, y: -5 }, gs, m[2]);
      });
      gcur = svg('line', { x1: 0, x2: 0, y1: 4, y2: 130, stroke: 'var(--ink)', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }, gs);
    }
    // not just geography: where B's gained geographic neighbours come from, and A's neighbours taken back
    var nt = PV.$('lo-not');
    if (nt && N) {  // text only: the numbers of the paper's 100k run
      var g = N.lora.geo_gained, t = N.lora.A_taken_back, pc = function (v) { return Math.round(100 * v); };
      var ul = el('ul', { 'class': 'lo-list' }, nt);
      var A = '<span class="cc a">A</span>', B = '<span class="cc b">B</span>';
      el('li', {}, ul).innerHTML = 'The geographic nearest neighbors that ' + B + '’s neighborhoods gain actually come from ' + A
        + '’s neighborhoods (' + pc(g.net_share_A) + ' % of the net gain, for the 20 nearest neighbors).';
      el('li', {}, ul).innerHTML = 'The nearest neighbors of ' + A + ' are incorporated in ' + B + ' at almost the same rate whether they are geographic nearest neighbors or not: over the first 100k steps, '
        + pc(t.geographic.gained_over_A) + ' % of the geographic nearest neighbors of ' + A + ' enter those of ' + B + ', against ' + pc(t.other.gained_over_A) + ' % of its other nearest neighbors.';
    }
    function go(i) {
      var st = L.steps[i], b = L.nn[st.key], inB = ins[i], rest = b.filter(function (n) { return !n[1]; }), r = 0;
      ORD.forEach(function (j, k) {
        var sh = !!inB[j];
        put(gB[k], sh ? j : rest[r++][0]);
        gA[k].className = gB[k].className = 'zoomable ' + (sh ? 'both' : 'out');
      });
      var x = X(st.step);
      cursor.setAttribute('x1', x); cursor.setAttribute('x2', x);
      if (gcur) { var gx = 34 + st.step / 100000 * 250; gcur.setAttribute('x1', gx); gcur.setAttribute('x2', gx); }
      count.innerHTML = b.filter(function (n) { return n[1]; }).length + ' / ' + L.k + ' <small>shared neighbors</small>';
    }
    Loop(root, L.steps.length, function (i) { return i === 0 ? 1600 : i === L.steps.length - 1 ? 3000 : 520; }, go, btn);
  })();

  // ---- the hero's mosaic of street views and pictures: photos turn into .txt files, a few at a time, and back
  (function () {
    var m = PV.$('mosaic');
    if (!m) return;
    var ICON = '<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M6 2h20l10 10v32a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="2"/>'
      + '<path d="M26 2v10h10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 22h20M10 28h20M10 34h14" stroke="currentColor" stroke-width="2"/></svg><span>.txt</span>';
    var tiles = [];
    function tile(i) {  // the 48 photos, then again in another order
      var t = el('div', { 'class': 'tile' }, m), j = i < 48 ? i : (i * 29 + 11) % 48;
      el('img', { src: 'img/bg/' + ('0' + j).slice(-2) + '.jpg', alt: '' }, t);
      el('div', { 'class': 'ticon' }, t).innerHTML = ICON;
      tiles.push(t);
    }
    // as many rows of ~4:3 cells as the hero's height holds, the cells filling it exactly (no bands, no overlap)
    function layout() {
      var w = m.clientWidth, h = m.clientHeight, gap = 3, c = w < 840 ? 6 : 12;
      if (!w || !h) return;
      var r = Math.max(1, Math.round((h + gap) / ((w - (c - 1) * gap) / c * 0.75 + gap)));
      while (tiles.length < r * c) tile(tiles.length);
      m.style.gridTemplateColumns = 'repeat(' + c + ', minmax(0, 1fr))';
      m.style.gridTemplateRows = 'repeat(' + r + ', minmax(0, 1fr))';
      tiles.forEach(function (t, k) { t.hidden = k >= r * c; });
    }
    for (var i = 0; i < 48; i++) tile(i);
    layout();
    if (window.ResizeObserver) new ResizeObserver(layout).observe(m); else window.addEventListener('resize', layout);
    // the photos are destroyed one by one while the hero is on screen; off screen, they come back for the next visit
    var timer = 0;
    function start() {
      if (timer) return;
      timer = setInterval(function () {
        var left = tiles.filter(function (t) { return !t.hidden && !t.classList.contains('txt'); });
        if (!left.length) { clearInterval(timer); timer = 0; return; }
        left[Math.floor(Math.random() * left.length)].classList.add('txt');
      }, 900);
    }
    function reset() { clearInterval(timer); timer = 0; tiles.forEach(function (t) { t.classList.remove('txt'); }); }
    reset();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (es[0].isIntersecting) start(); else reset(); }, { threshold: 0.05 }).observe(m.parentNode);
    } else start();
  })();

  // ---- the intro's layout: index.html#intro=a (two columns), b (cards) or c (prose)
  (function () {
    var it = PV.$('intro'), h = (PV.hash.intro || '').toLowerCase();
    if (it && /^[abc]$/.test(h)) it.setAttribute('data-layout', h);
  })();

  // ---- the GeoScore helper, one for the page: a prediction to drag around a true location, and the distance of a hovered score
  var RAD = Math.PI / 180, SCALE = 1492.7;
  function score(d) { return 5000 * Math.exp(-d / SCALE); }
  function dist(s) { return SCALE * Math.log(5000 / s); }
  function hav(a, b) {
    var h = Math.pow(Math.sin((b[0] - a[0]) * RAD / 2), 2) + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.pow(Math.sin((b[1] - a[1]) * RAD / 2), 2);
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function dest(p, d, brg) {  // the point d km from p at bearing brg
    var a = d / 6371, la = p[0] * RAD, b = brg * RAD, l2 = Math.asin(Math.sin(la) * Math.cos(a) + Math.cos(la) * Math.sin(a) * Math.cos(b));
    return [l2 / RAD, p[1] + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(la), Math.cos(a) - Math.sin(la) * Math.sin(l2)) / RAD];
  }
  var GS = (function () {
    var T = window.OPEN ? window.OPEN.truth : [48.86, 2.35];
    var box = el('aside', { 'class': 'gs-help', 'aria-label': 'What a GeoScore means' }, document.body);
    box.hidden = true;
    var hd = el('div', { 'class': 'gs-hd', title: 'Drag to move' }, box);
    el('b', {}, hd, 'GeoScore');
    el('button', { type: 'button', 'class': 'gs-x', 'aria-label': 'Close' }, hd, '×').addEventListener('click', function () { close(); });
    el('p', { 'class': 'gs-f' }, box).innerHTML = '5000 · e<sup>−<i>d</i> / 1492.7 km</sup>, with <i>d</i> the distance to the true location (we report means over test sets)';
    var wrap = el('div', { 'class': 'gs-globe' }, box);
    var canvas = el('canvas', { 'class': 'globe', 'aria-label': 'A prediction (ring) to drag around a true location (cross)' }, wrap);
    var out = el('p', { 'class': 'gs-out', 'aria-live': 'polite' }, box);
    el('p', { 'class': 'gs-note' }, box, 'Drag the prediction around the true location, or hover a score on the page to see its corresponding distance.');
    var view = new PV.View(T[0], T[1]), globe = new PV.Globe(canvas, view, { max: 300 });
    var pred = dest(T, dist(3414), 55), hov = null, drag = false;
    globe.overlay = function (o) {
      var c = o.ctx;
      if (hov) hov.forEach(function (h) { o.halo(function () { o.line(PV.circle(T[0], T[1], h.km), true); }, PV.css('--' + h.lane), 2.4); });
      else {
        c.setLineDash([4, 4]); c.globalAlpha = 0.6;
        o.halo(function () { o.line(PV.circle(T[0], T[1], hav(T, pred)), true); }, PV.col.muted, 1.4);
        c.setLineDash([]); c.globalAlpha = 1;
      }
    };
    function frame(k) { view.turn(T[0], T[1], 450, Math.max(1, Math.min(400, 0.5 / Math.sin(Math.min(k / 6371, 1.4))))); }
    function draw() {
      globe.show(null, { truth: T, mode: hov ? null : pred, lane: 'zs', ms: 0 });
      if (hov) {
        out.innerHTML = hov.map(function (h) {
          return h.gs ? (h.name ? h.name + ': ' : '') + 'GeoScore <b style="color:var(--' + h.lane + ')">' + PV.fmt(h.gs) + '</b> = one prediction <b>' + PV.fmt(h.km) + ' km</b> away'
            : 'Accuracy within <b>' + h.km + ' km</b>: the share of photos predicted inside this circle';
        }).join('<br>');
      } else {
        var d = hav(T, pred);
        out.innerHTML = '<i>d</i> = <b>' + PV.fmt(d) + ' km</b> → GeoScore <b>' + PV.fmt(score(d)) + '</b>';
      }
    }
    function axes() {
      var la = view.lat * RAD, lo = view.lon * RAD;
      return [[-Math.sin(lo), Math.cos(lo), 0], [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)],
        [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]];
    }
    function onScreen(p) {
      var A = axes(), c = Math.cos(p[0] * RAD), v = [c * Math.cos(p[1] * RAD), c * Math.sin(p[1] * RAD), Math.sin(p[0] * RAD)];
      var f = function (a) { return a[0] * v[0] + a[1] * v[1] + a[2] * v[2]; }, R = globe.radius(), C = globe.C;
      return f(A[2]) > 0 ? [C / 2 + f(A[0]) * R, C / 2 - f(A[1]) * R] : null;
    }
    function onSphere(X, Y) {
      var A = axes(), R = globe.radius(), C = globe.C, x = (X - C / 2) / R, y = (C / 2 - Y) / R, r2 = x * x + y * y;
      if (r2 >= 1) return null;
      var z = Math.sqrt(1 - r2), v = [0, 1, 2].map(function (i) { return x * A[0][i] + y * A[1][i] + z * A[2][i]; });
      return [Math.asin(v[2]) / RAD, Math.atan2(v[1], v[0]) / RAD];
    }
    function at(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function near(e) { var p = onScreen(pred), q = at(e); return !hov && p && Math.hypot(q[0] - p[0], q[1] - p[1]) < 18; }
    // the ring is dragged, the rest of the globe turns it (core.js's own drag)
    wrap.addEventListener('pointerdown', function (e) {
      if (hov) { hov = null; frame(hav(T, pred)); draw(); return; }
      if (!near(e)) return;
      e.stopPropagation(); drag = true; wrap.setPointerCapture(e.pointerId);
    }, true);
    wrap.addEventListener('pointermove', function (e) {
      if (!drag) { wrap.style.cursor = near(e) ? 'move' : ''; return; }
      e.stopPropagation();
      var q = at(e), p = onSphere(q[0], q[1]);
      if (p) { pred = p; draw(); }
    }, true);
    function drop(e) { if (drag) { drag = false; e.stopPropagation(); } }
    wrap.addEventListener('pointerup', drop, true); wrap.addEventListener('pointercancel', drop, true);
    // moved by its title bar, kept inside the window
    var grab = null;
    function keep(x, y) {
      var W = document.documentElement.clientWidth, Hh = window.innerHeight, w = box.offsetWidth, h = box.offsetHeight;
      box.style.left = Math.max(4, Math.min(W - w - 4, x)) + 'px'; box.style.top = Math.max(4, Math.min(Hh - h - 4, y)) + 'px';
      box.style.right = 'auto'; box.style.bottom = 'auto';
    }
    hd.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      var r = box.getBoundingClientRect();
      grab = [e.clientX - r.left, e.clientY - r.top]; hd.setPointerCapture(e.pointerId); e.preventDefault();
    });
    hd.addEventListener('pointermove', function (e) { if (grab) keep(e.clientX - grab[0], e.clientY - grab[1]); });
    hd.addEventListener('pointerup', function () { grab = null; });
    hd.addEventListener('pointercancel', function () { grab = null; });
    window.addEventListener('resize', function () { if (box.style.left) { var r = box.getBoundingClientRect(); keep(r.left, r.top); } });
    function open() { box.hidden = false; document.body.classList.add('gs-open'); globe.resize(); frame(hav(T, pred)); draw(); }
    function close() { box.hidden = true; document.body.classList.remove('gs-open'); hov = null; }
    PV.onTheme.push(function () { globe.theme(); });
    return {
      toggle: function () { if (box.hidden) open(); else close(); },
      // fit: the distance the view frames (a group's largest), so the circles of one group share a scale;
      // show: a click, which opens the helper first
      hover: function (list, fit, show) {
        if (show && box.hidden) { box.hidden = false; document.body.classList.add('gs-open'); globe.resize(); }
        if (box.hidden || drag) return;
        hov = list;
        frame(hov ? fit || Math.max.apply(null, hov.map(function (h) { return h.km; })) : hav(T, pred));
        draw();
      }
    };
  })();
  // the cost scatter's hovered point (cost.js calls PV.costHot), in its family's colour
  var FAMC = { zeroshot: 'zs', specialized: 'txt', dedicated: 'img', ours: 'ink' };
  // three scales by GeoScore band (>= 3,000, 2,000 to 3,000, below), the worst point framing the last
  var CP = (window.COST && window.COST.points) || [], WORST = Math.min.apply(null, CP.map(function (p) { return p.score; }).filter(function (s) { return s > 0; }).concat([1000]));
  var costP = null;
  function costShow(p, show) {
    GS.hover([{ gs: p.score, km: dist(p.score), lane: FAMC[p.fam] || 'ink', name: p.label || p.model }],
      dist(p.score >= 3000 ? 3000 : p.score >= 2000 ? 2000 : WORST), show);
  }
  var cch = PV.$('cost-chart');
  PV.costHot = function (p) { costP = p; if (cch) cch.style.cursor = p ? 'pointer' : ''; if (p) costShow(p); };
  if (cch) cch.addEventListener('click', function () { if (costP) costShow(costP, true); });
  // a number of the page tagged data-gs (GeoScores, comma-separated) or data-km (an accuracy radius), data-lane its colour(s),
  // data-scale its group; the circles stay until another number is hovered or the helper's globe is pressed
  function kmOf(t) {
    return t.hasAttribute('data-km') ? +t.getAttribute('data-km') : Math.max.apply(null, t.getAttribute('data-gs').split(',').map(function (s) { return dist(+s); }));
  }
  function numShow(e, show) {
    var t = e.target.closest && e.target.closest('[data-gs], [data-km]');
    if (!t) return;
    var lanes = (t.getAttribute('data-lane') || 'ink').split(','), g = t.getAttribute('data-scale'), fit = 0;
    if (g) Array.prototype.forEach.call(document.querySelectorAll('[data-scale="' + g + '"]'), function (u) { fit = Math.max(fit, kmOf(u)); });
    if (t.hasAttribute('data-km')) { GS.hover([{ km: +t.getAttribute('data-km'), lane: lanes[0] }], fit, show); return; }
    GS.hover(t.getAttribute('data-gs').split(',').map(function (s, k) { return { gs: +s, km: dist(+s), lane: lanes[k] || lanes[0] }; }), fit, show);
  }
  document.addEventListener('mouseover', function (e) { numShow(e); });
  document.addEventListener('click', function (e) { numShow(e, true); });

  // ---- notes under the term that opened them: CKA and the 20-NN overlap; A to D, where the probes read the VLM (the paper's figure)
  var NOTE = (function () {
    var pop = el('div', { 'class': 'i-pop', role: 'dialog' }, document.body);
    pop.hidden = true;
    var A = '<span class="cc a">A</span>', B = '<span class="cc b">B</span>';
    el('button', { type: 'button', 'class': 'gs-x', 'aria-label': 'Close' }, pop, '×').addEventListener('click', function () { hide(); });
    var body = el('div', {}, pop), notes = {};
    notes.cka = ['CKA and the 20 nearest neighbors overlap',
      '<p><b>CKA</b> (centered kernel alignment) compares two sets of representations of the same images: '
      + '1 when the matrices of similarities between images are proportional, 0 when unrelated. Here, linear CKA (unbiased estimator) on each image’s mean token, every channel standardized.</p>'
      + '<p><b>20 nearest neighbors overlap</b>: for each image, the share of its 20 nearest images under ' + A + ' (smallest Euclidean distances between representations from ' + A
      + ') that are also among its 20 nearest under ' + B + ', |N<sub>A</sub> ∩ N<sub>B</sub>| / 20, averaged over the 5,000 images.</p>'
      + '<p><b>' + B + ' vs S²</b>: CKA with the images’ true 3-D coordinates on the sphere, and overlap between the 20 nearest neighbors under ' + B + ' and the 20 geographically nearest images.</p>'];
    var LANE = { A: 'img', B: 'imgb', C: 'txt', D: 'zs' };
    notes.abcd = function (b) {
      var on = b.classList.contains('cc') ? b.textContent.trim() : '', D = window.LAYER, g = VLMG[vlmPhone() ? 'v' : 'h'];
      function cc(k) { return '<span class="cc ' + k.toLowerCase() + '">' + k + '</span>'; }
      var w = el('div', { 'class': 'vlm' }), V = vlmBase(w, g, 'The VLM read at A, B, C and D');
      var fo = svg('foreignObject', { x: g.fo[0], y: g.fo[1], width: g.fo[2], height: g.fo[3] }, V.under);
      var ans = el('div', { 'class': 'ans' + (on === 'D' ? ' zs' : on === 'C' ? ' txt' : '') }, fo);
      if (on === 'D' && D) el('code', {}, ans, JSON.stringify(D.answer));
      else {
        el('div', { 'class': 'ans-h' }, ans, 'generated text');
        var ul = el('ul', {}, ans);
        clues(D).forEach(function (l) { el('li', {}, ul, l); });
      }
      ['A', 'B', 'C', 'D'].forEach(function (k, i) {
        var t = k === 'D' ? g.d : g.taps[i], c = 'var(--' + LANE[k] + ')', me = k === on, m = svg('g', { 'class': 'tap' }, V.s);
        svg('circle', { cx: t[0], cy: t[1], r: 12, style: 'stroke:' + c + ';fill:' + (me ? c : 'var(--surface)') }, m);
        svg('text', { x: t[0], y: t[1] + 0.5, style: 'fill:' + (me ? 'var(--surface)' : c) }, m, k);
      });
      el('p', {}, w).innerHTML = 'We train a geolocation probe on image tokens from the vision encoder ' + cc('A')
        + ', image tokens after LLM processing ' + cc('B') + ', or generated text tokens ' + cc('C') + '. We also evaluate the VLM’s direct textual zero-shot predictions '
        + cc('D') + '.';
      return ['Where the probes read the VLM (A to D)', w];
    };
    // a hover shows a note, a click pins it (closed by a click elsewhere, Escape or its cross)
    var at = null, pinned = false, hT = 0, hB = null;
    function hide() { pop.hidden = true; at = null; pinned = false; }
    function show(b, k) {
      var n = typeof notes[k] === 'function' ? notes[k](b) : notes[k], inside = pop.contains(b);
      if (!n) return;
      pop.setAttribute('aria-label', n[0]);
      if (typeof n[1] === 'string') body.innerHTML = n[1]; else { body.textContent = ''; body.appendChild(n[1]); }
      pop.classList.toggle('wide', k === 'abcd');
      if (inside) return;  // a letter of the open note: redrawn in place
      at = b; pop.hidden = false;
      var r = b.getBoundingClientRect(), w = pop.offsetWidth;
      pop.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + window.scrollX - w / 2)) + 'px';
      pop.style.top = (r.bottom + window.scrollY + 8) + 'px';
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { hide(); GS.hover(null); } });
    document.addEventListener('click', function (e) { if (!pop.hidden && !pop.contains(e.target) && !(at && at.contains(e.target))) hide(); });
    if (window.matchMedia && matchMedia('(hover: hover)').matches) {
      document.addEventListener('pointerover', function (e) {
        if (e.pointerType !== 'mouse') return;
        if (pop.contains(e.target)) { clearTimeout(hT); hB = pop; return; }
        var b = e.target.closest && e.target.closest('[data-help], .cc:not(.def)');
        if (b && b.getAttribute('data-help') === 'gs') b = null;
        if (b === hB) return;
        hB = b; clearTimeout(hT);
        if (pinned) return;
        if (b) hT = setTimeout(function () { show(b, b.getAttribute('data-help') || 'abcd'); }, pop.hidden ? 250 : 60);
        else if (!pop.hidden) hT = setTimeout(hide, 300);
      });
      document.addEventListener('pointerout', function (e) {
        if (e.pointerType === 'mouse' && !e.relatedTarget && !pinned) { hB = null; clearTimeout(hT); hT = setTimeout(hide, 300); }
      });
    }
    return {
      click: function (b, k) {
        clearTimeout(hT);
        if (pinned && at === b) { hide(); return; }
        if (pop.hidden || at !== b) show(b, k);
        pinned = true;
      }
    };
  })();
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-help], .cc:not(.def)');
    if (!b) return;
    var k = b.getAttribute('data-help') || 'abcd';
    if (k === 'gs') GS.toggle(); else NOTE.click(b, k);
  });

  // ---- hover, the helper closed: what a click on a GeoScore term or a score opens
  (function () {
    if (!window.matchMedia || !matchMedia('(hover: hover)').matches) return;
    var tip = el('div', { 'class': 'h-tip', role: 'tooltip' }, document.body), cur = null;
    tip.hidden = true;
    function text(t) {
      if (t.getAttribute('data-help') === 'gs')
        return '<b>GeoScore</b> = 5000 · e<sup>−<i>d</i> / 1492.7 km</sup>, <i>d</i> the distance to the true location.<br>Click for the interactive globe.';
      if (t.hasAttribute('data-km')) return 'Accuracy within ' + t.getAttribute('data-km') + ' km.<br>Click to see this circle on the globe.';
      var v = t.getAttribute('data-gs').split(',');
      return v.map(function (x) { return 'GeoScore ' + PV.fmt(+x) + ' = one prediction ' + PV.fmt(dist(+x)) + ' km away'; }).join('<br>')
        + '<br>Click to see ' + (v.length > 1 ? 'them' : 'it') + ' on the globe.';
    }
    function move(e) {
      var w = tip.offsetWidth, h = tip.offsetHeight, W = document.documentElement.clientWidth;
      tip.style.left = Math.max(4, Math.min(W - w - 4, e.clientX - w / 2)) + window.scrollX + 'px';
      tip.style.top = (e.clientY - h - 14 < 4 ? e.clientY + 22 : e.clientY - h - 14) + window.scrollY + 'px';
    }
    document.addEventListener('pointerover', function (e) {
      if (e.pointerType !== 'mouse') return;
      var t = e.target.closest && e.target.closest('[data-help="gs"], [data-gs], [data-km]');
      if (t === cur) return;
      cur = t;
      tip.hidden = !t || document.body.classList.contains('gs-open');
      if (!tip.hidden) { tip.innerHTML = text(t); move(e); }
    });
    document.addEventListener('pointermove', function (e) { if (!tip.hidden) move(e); });
    document.addEventListener('pointerout', function (e) { if (!e.relatedTarget) { cur = null; tip.hidden = true; } });
    document.addEventListener('click', function () { tip.hidden = true; }, true);
  })();

  var N = window.NUM;
  // a number written in the text: data-num names its value(s) in NUM, read by the helper as the figures' numbers are; one value replaces the text
  Array.prototype.forEach.call(document.querySelectorAll('[data-num]'), function (t) {
    var v = t.getAttribute('data-num').split(',').map(function (k) { return k.split('.').reduce(function (o, q) { return o[q]; }, N); });
    t.setAttribute('data-gs', v.join(','));
    if (v.length === 1) t.textContent = PV.fmt(v[0]);
  });
  if (!N) return;
  function r0(v) { return PV.fmt(v); }
  var GSW = '<button type="button" class="term" data-help="gs">GeoScore</button>';
  function gsv(v, lane) { return '<span data-gs="' + v + '" data-lane="' + lane + '" data-scale="vs">' + r0(v) + '</span>'; }
  function acc(v, lane) { return '<span data-km="25" data-lane="' + lane + '" data-scale="acc">' + v.toFixed(1) + ' %</span>'; }

  // ---- two versus: the probed LLM text tokens against the probed vision encoder, a VLM a row (Tab. 1);
  // the best frontier VLM against PE-Core-G + LoRA with our probe, score and cost (Fig. 2); bars from the centre, counted up once on screen
  (function () {
    var v = PV.$('vs');
    if (!v) return;
    function block(title, left, right, rows) {
      var b = el('div', { 'class': 'vs-block' }, v);
      el('p', { 'class': 'vs-title' }, b, title);
      var h = el('div', { 'class': 'vs-grid' }, b);
      el('div', { 'class': 'vs-h txt' }, h, left); el('div', {}, h); el('div', { 'class': 'vs-h img' }, h, right);
      rows.forEach(function (r) {
        if (r.split) {  // one row in two lines, a VLM a line; each side's label beside its scores
          var lc = el('div', { 'class': 'vs-v txt vs-split' }, h), mc = el('div', { 'class': 'vs-m vs-split' }, h),
            rc = el('div', { 'class': 'vs-v img vs-split' }, h);
          el('em', {}, lc, r.left);
          var ls = el('span', { 'class': 'vs-stack' }, lc), ms = el('span', { 'class': 'vs-stack' }, mc), rs = el('span', { 'class': 'vs-stack' }, rc);
          el('em', {}, rc, r.right);
          r.names.forEach(function (n, k) {
            var both = { 'data-gs': r.L[k] + ',' + r.R[k], 'data-lane': 'txt,img', 'data-scale': 'vs' };
            el('span', both, ls, r0(r.L[k]));
            el('span', Object.assign({ 'class': 'vs-name' }, both), ms, n);
            el('span', both, rs, r0(r.R[k]));
          });
          el('small', {}, mc).innerHTML = r.title;
          return;
        }
        el('div', { 'class': 'vs-v txt' }, h).innerHTML = r[1];
        el('div', { 'class': 'vs-m' }, h).innerHTML = r[0];
        el('div', { 'class': 'vs-v img' }, h).innerHTML = r[2];
      });
      return b;
    }
    function duel(f, ours) {
      var d = el('div', { 'class': 'duel' }, v), bars = [];
      var hd = el('div', { 'class': 'duel-hd' }, d);
      el('span', { 'class': 'txt' }, hd, 'Text'); el('span', { 'class': 'duel-vs' }, hd, 'vs'); el('span', { 'class': 'img' }, hd, 'Image');
      var pct = function (x) { return x.toFixed(1) + ' %'; };
      function group(k, cap, who, rows, max, fmt) {
        var g = el('div', { 'class': 'duel-g' }, d), lone = rows.length === 1 && !rows[0].name;
        el('span', { 'class': 'duel-who txt' }, g).innerHTML = who[0];
        el('span', { 'class': 'duel-cap' + (lone ? ' lone' : '') }, g).innerHTML = cap;
        el('span', { 'class': 'duel-who img' }, g).innerHTML = who[1];
        rows.forEach(function (r) {
          var rw = el('div', { 'class': 'duel-r' }, g), sides = [el('div', Object.assign({ 'class': 'duel-side txt' }, r.at), rw)];
          if (!lone) el('span', Object.assign({ 'class': 'duel-mid' }, r.at), rw, r.name);
          sides.push(el('div', Object.assign({ 'class': 'duel-side img' }, r.at), rw));
          sides.forEach(function (s, j) {
            var b = el('span', { 'class': 'duel-bar' }, s), n = el('span', { 'class': 'duel-num' }, b), t = el('b', {}, n, fmt(r.v[j]));
            if (r.cost) el('small', {}, n, r.cost[j]);
            bars.push({ b: b, t: t, v: r.v[j], w: r.v[j] / max, fmt: fmt, at: k * 260 });
          });
        });
      }
      var both = function (L, R) { return { 'data-gs': L + ',' + R, 'data-lane': 'txt,img', 'data-scale': 'vs' }; };
      group(0, GSW + ' of the probes<br>OSV-5K', ['best text tokens', 'vision encoder'], [
        { name: 'Gemma-4-E2B', v: [N.gemma.C, N.gemma.A], at: both(N.gemma.C, N.gemma.A) },
        { name: 'Qwen3-VL-8B', v: [N.qwen.C, N.qwen.A], at: both(N.qwen.C, N.qwen.A) }], 5000, r0);
      group(1, GSW + ', OSV-5K<br><small>cost of 5,000 images</small>', ['best frontier VLM (' + f.vlm.name + ')', ours], [
        { v: [f.vlm.score, f.ours.score], cost: ['$' + f.vlm.cost.toFixed(0), '$' + f.ours.cost.toFixed(2)], at: both(f.vlm.score, f.ours.score) }], 5000, r0);
      group(2, 'Im2GPS3k<br><small>accuracy within 25 km</small>', ['best VLM-based method', ours], [
        { v: [N.sota.i3k25_vlm, N.sota.i3k25], at: { 'data-km': 25, 'data-lane': 'img', 'data-scale': 'acc' } }], 100, pct);
      function put(ms) {  // ms since the start, none: the end
        var done = true;
        bars.forEach(function (b) {
          var u = ms == null ? 1 : Math.max(0, Math.min(1, (ms - b.at) / 1100)), e = 1 - Math.pow(1 - u, 3);
          if (u < 1) done = false;
          b.b.style.setProperty('--p', b.w * e); b.t.textContent = b.fmt(b.v * e);
        });
        return done;
      }
      if (!('IntersectionObserver' in window)) { put(); return; }
      put(0);
      var seen = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        seen.disconnect();
        var t0 = performance.now();
        (function tick(t) { if (!put(t - t0)) requestAnimationFrame(tick); })(t0);
      }, { threshold: 0.4 });
      seen.observe(d);
    }
    var f = N.fig2, sub = function (t) { return '<em>' + t + '</em>'; }, ours = 'PE-Core-G + LoRA + our probe';
    if (!/vs=old/.test(location.hash)) duel(f, ours);
    else block('', 'Text', 'Image', [
      { split: true, title: GSW + ' of the probes, OSV-5K', left: 'best text tokens', right: 'vision encoder',
        names: ['Gemma-4-E2B', 'Qwen3-VL-8B'], L: [N.gemma.C, N.qwen.C], R: [N.gemma.A, N.qwen.A] },
      [GSW + ', OSV-5K<br><small>cost of 5,000 images</small>', gsv(f.vlm.score, 'txt') + '<small>$' + f.vlm.cost.toFixed(0) + '</small>' + sub('best frontier VLM (' + f.vlm.name + ')'),
        gsv(f.ours.score, 'img') + '<small>$' + f.ours.cost.toFixed(2) + '</small>' + sub(ours)],
      ['Im2GPS3k<br><small>accuracy within 25 km</small>', acc(N.sota.i3k25_vlm, 'txt') + sub('best VLM-based method'), acc(N.sota.i3k25, 'img') + sub(ours)]]);
    var o5 = PV.$('ours-osv5m');
    if (o5) o5.textContent = r0(N.sota.osv5m);
    var o = PV.$('ours-score');
    if (o) { o.textContent = r0(f.ours.score); o.setAttribute('data-gs', f.ours.score); }
  })();

  // ---- Tab. 1, the probes on A to D, and the concatenations, behind the layers' Details
  (function () {
    var T = N.tab1, box = PV.$('t1-more'), btn = PV.$('t1-btn');
    if (!T || !box || !btn) return;
    var ROWS = [['a', 'img', 'Vision encoder tokens'], ['b', 'imgb', 'LLM image tokens'], ['c', 'txt', 'Generated text tokens'], ['d', 'zs', 'Text answer (zero-shot)']];
    var term = function (t) { return '<button type="button" class="term bare" data-help="gs">' + t + '</button>'; };
    var h = '<div class="t1-wrap"><table class="t1"><thead><tr><th></th>';
    T.forEach(function (v) { h += '<th colspan="2" class="t1-vlm">' + v.vlm + '</th>'; });
    h += '</tr><tr><th></th>';
    T.forEach(function () { h += '<th class="t1-vlm">' + term('GeoScore') + ' ↑</th><th>' + term('Dist.') + ' (km) ↓</th>'; });
    h += '</tr></thead><tbody>';
    ROWS.forEach(function (r, i) {
      h += '<tr' + (i ? '' : ' class="best"') + '><th><span class="cc ' + r[0] + '">' + r[0].toUpperCase() + '</span> ' + r[2] + '</th>';
      T.forEach(function (v) {
        h += '<td class="t1-vlm"><span data-gs="' + v.rows[i][0] + '" data-lane="' + r[1] + '" data-scale="tab1">' + PV.fmt(v.rows[i][0]) + '</span></td><td>' + PV.fmt(v.rows[i][1]) + '</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table></div><p class="t1-note">Mean ' + GSW + ' and mean <button type="button" class="term" data-help="gs">geodesic distance</button>'
      + ' on OSV-5K, for probes trained for 100k steps on OSV-5M.</p>';
    // the concatenations (the paper's bar chart): one token sequence or two, a VLM a panel, A's level dashed
    var C = N.concat;
    if (C) {
      var cc = function (k) { return '<span class="cc ' + k.toLowerCase() + '">' + k + '</span>'; };
      var two = function (a, b) { return '<span class="cx-w">concat: </span>[' + cc(a) + ', ' + cc(b) + ']'; };
      var BARS = [['a', 'img', cc('A') + ' <em>Vision encoder tokens</em>'], ['b', 'imgb', cc('B') + ' <em>LLM image tokens</em>'],
        ['c', 'txt', cc('C') + ' <em>Generated text tokens</em>'], ['ab', 'ink', two('A', 'B')], ['ac', 'ink', two('A', 'C')], ['bc', 'ink', two('B', 'C')]];
      var LO = 2500, HI = 4100, pos = function (v) { return (100 * (v - LO) / (HI - LO)).toFixed(2) + '%'; };
      var x = '<p class="t1-claim">Concatenating those representations does not perform better than the vision encoder ' + cc('A') + ' alone.</p><div class="cx">';
      C.forEach(function (v) {
        x += '<div class="cx-p"><div class="cx-lab"></div><div class="cx-h">' + v.vlm + '</div>';
        BARS.forEach(function (b, i) {
          x += '<div class="cx-lab">' + b[2] + '</div><div class="cx-track"><i class="cx-ref" style="left:' + pos(v.v[0]) + '"></i>'
            + '<i class="cx-bar ' + b[0] + '" style="width:' + pos(v.v[i]) + '"></i><span class="cx-v" style="left:' + pos(v.v[i]) + '" data-gs="' + v.v[i]
            + '" data-lane="' + b[1] + '" data-scale="concat">' + PV.fmt(v.v[i]) + '</span></div>';
        });
        x += '<div class="cx-lab"></div><div class="cx-axis">';
        [2500, 3000, 3500, 4000].forEach(function (t) { x += '<span style="left:' + pos(t) + '">' + PV.fmt(t) + '</span>'; });
        x += '</div></div>';
      });
      h += x + '</div><p class="t1-note">' + GSW + ' on OSV-5K for probes conditioned on individual token sequences or their concatenation (dashed: ' + cc('A')
        + ' alone). All probes share the same architecture and are trained for 100k steps on OSV-5M.</p>';
    }
    box.innerHTML = h;
    btn.addEventListener('click', function () { var o = box.hidden; box.hidden = !o; btn.setAttribute('aria-expanded', String(o)); });
  })();

  // ---- LoRA for geolocation, before and after (the adapters table): a row an adaptation, open circle before, filled after;
  // the frozen vision encoder's level dashed
  (function () {
    var e = PV.$('lo-gs'), D = N.adapt;
    if (!e || !D) return;
    var GEO = {
      h: { vb: '0 0 720 196', x0: 300, x1: 610, rows: [78, 136], lab: 34, sub: 19, top: 30, base: 166, axis: 188, narrow: false },
      v: { vb: '0 0 360 272', x0: 22, x1: 262, rows: [92, 192], lab: 0, sub: 0, top: 38, base: 230, axis: 254, narrow: true }
    };
    var ROWS = [['A', 'img', 'LoRA on the vision encoder', 'probe on vision encoder tokens', D.L0, D['L0-lora']],
      ['B', 'imgb', 'LoRA on the LLM', 'probe on LLM image tokens', D.L35, D['L35-lora']]];
    var LO = 3500, HI = 4000, mq = window.matchMedia ? matchMedia('(max-width: 640px)') : null, s = null, lines = [], late = [];
    function tag(n, v, lane) { n.setAttribute('data-gs', v); n.setAttribute('data-lane', lane); n.setAttribute('data-scale', 'adapt'); return n; }
    function build() {
      var G = GEO[mq && mq.matches ? 'v' : 'h'], old = s, X = function (v) { return G.x0 + (v - LO) / (HI - LO) * (G.x1 - G.x0); };
      s = svg('svg', { viewBox: G.vb, 'class': 'dumb', role: 'img', 'aria-label': 'LoRA on the vision encoder: ' + PV.fmt(D.L0) + ' to '
        + PV.fmt(D['L0-lora']) + '. LoRA on the LLM, read at its image tokens: ' + PV.fmt(D.L35) + ' to ' + PV.fmt(D['L35-lora']) + '.' }, null);
      if (old) e.replaceChild(s, old); else e.insertBefore(s, e.querySelector('.t1-note'));
      lines = []; late = [];
      [3500, 3750, 4000].forEach(function (v) {
        svg('line', { 'class': 'grid', x1: X(v), x2: X(v), y1: G.top, y2: G.base }, s);
        svg('text', { 'class': 'ax', x: X(v), y: G.axis, 'text-anchor': 'middle' }, s, PV.fmt(v));
      });
      var ref = X(D.L0);
      svg('line', { 'class': 'ref', x1: ref, x2: ref, y1: G.top - 4, y2: G.base }, s);
      svg('text', { 'class': 'reft', x: ref, y: G.top - 12, 'text-anchor': 'middle' }, s, 'frozen vision encoder');
      ROWS.forEach(function (r, i) {
        var y = G.rows[i], c = 'var(--' + r[1] + ')', a = X(r[4]), b = X(r[5]), onRef = Math.abs(r[4] - D.L0) < 1, d = Math.round(r[5]) - Math.round(r[4]);
        var k = svg('g', { 'class': 'tap' }, s), lx = G.narrow ? 11 : 11, ly = G.narrow ? y - 34 : y - 6;
        svg('circle', { cx: lx, cy: ly, r: 10.5, style: 'stroke:' + c + ';fill:var(--surface)' }, k);
        svg('text', { x: lx, y: ly + 0.5, style: 'fill:' + c }, k, r[0]);
        svg('text', { 'class': 'lab', x: 30, y: ly + 5.5 }, s, r[2]);
        if (!G.narrow) svg('text', { 'class': 'sub', x: 30, y: ly + 5.5 + G.sub }, s, r[3]);
        lines.push(svg('line', { 'class': 'dl', x1: a, x2: b, y1: y, y2: y, style: 'stroke:' + c }, s));
        tag(svg('circle', { 'class': 'from', cx: a, cy: y, r: 7, style: 'stroke:' + c }, s), r[4], r[1]);
        tag(svg('text', { 'class': 'v0', x: onRef ? a - 12 : a, y: onRef ? y + 5 : G.narrow ? y + 24 : y - 14, 'text-anchor': onRef ? 'end' : 'middle' }, s, PV.fmt(r[4])), r[4], r[1]);
        var end = svg('g', { 'class': 'late' }, s);
        tag(svg('circle', { 'class': 'to', cx: b, cy: y, r: 7.5, style: 'fill:' + c }, end), r[5], r[1]);
        var t = tag(svg('text', { 'class': 'v1', x: b + 13, y: y + 5 }, end, PV.fmt(r[5])), r[5], r[1]);
        svg('tspan', { 'class': 'dv' }, t, ' (+' + d + ')');
        late.push(end);
      });
    }
    function play(on) {
      lines.forEach(function (l) {
        var L = Math.abs(+l.getAttribute('x2') - l.getAttribute('x1'));
        l.style.transition = 'none'; l.style.strokeDasharray = L + ' ' + L; l.style.strokeDashoffset = on ? L : 0;
        if (on) { getComputedStyle(l).strokeDashoffset; l.style.transition = 'stroke-dashoffset .9s cubic-bezier(.3,.7,.3,1) .15s'; l.style.strokeDashoffset = 0; }
      });
      late.forEach(function (g) { g.style.transition = on ? 'opacity .35s ease .95s' : 'none'; g.style.opacity = on ? 1 : 0; });
    }
    e.innerHTML = '<h3>So adapt the vision encoder, not the LLM</h3><p class="t1-note">' + GSW
      + ' on OSV-5K, probes on Gemma-4-E2B trained for 500k steps on OSV-5M: open circle before LoRA, filled after.</p>';
    build();
    if (mq) mq.addEventListener('change', function () { build(); play(false); });
    if (!('IntersectionObserver' in window)) return;
    late.forEach(function (g) { g.style.opacity = 0; });
    lines.forEach(function (l) { var L = Math.abs(+l.getAttribute('x2') - l.getAttribute('x1')); l.style.strokeDasharray = L + ' ' + L; l.style.strokeDashoffset = L; });
    var seen = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      seen.disconnect(); play(true);
    }, { threshold: 0.4 });
    seen.observe(e);
  })();

  // ---- SigLIP2 NaFlex before and inside Qwen3-VL-8B (on phones: the encoder, the LLM and the loss in a column, the bar beside)
  (function () {
    var e = PV.$('enc');
    if (!e) return;
    var p = N.enc[0];
    var d = PV.$('enc-drop');
    if (d) { d.textContent = r0(p.orig - p.in); tag(d, p.in + ',' + p.orig, 'img,muted'); }
    function tag(t, v, lane) { t.setAttribute('data-gs', v); t.setAttribute('data-lane', lane); t.setAttribute('data-scale', 'enc'); }
    // left: the pretrained vision encoder alone, then the LLM joins and the text loss, through it, trains the encoder;
    // right: its GeoScore, the bar dropping as it trains, the original level kept dimmed (axis from 3000, as Fig. 6)
    var GEO = {
      h: { vb: '0 0 980 270', photo: [10, 100], w1: 'M80 128 H110', enc: [110, 88, 130, 80], w2: 'M240 128 H290', llm: [290, 70, 150, 116],
        llmLab: [[365, 98], [365, 116]], w3: 'M440 128 H470', tok: [476, 110], back: 'M470 128 H240',
        loss: [[365, 210, 'text-generation loss, backpropagated']], sep: [575, 30, 575, 240], tick: [652, 660, 900], Y0: 225, H: 175,
        head: [[660, 26, ' of the probe, OSV-5K']], bar: [730, 64] },
      v: { vb: '0 0 410 400', photo: [45, 0], w1: 'M80 56 V76', enc: [15, 76, 130, 70], w2: 'M80 146 V176', llm: [15, 176, 205, 96],
        llmLab: [[150, 216], [150, 236]], w3: 'M80 272 V298', tok: [53, 300], back: 'M80 300 V146',
        loss: [[115, 364, 'text-generation loss,'], [115, 383, 'backpropagated']], sep: [240, 20, 240, 390], tick: [292, 300, 392], Y0: 330, H: 240,
        head: [[250, 22, ''], [250, 41, 'of the probe,'], [250, 60, 'OSV-5K']], bar: [306, 48] }
    };
    var mq = window.matchMedia ? matchMedia('(max-width: 640px)') : null, LO = 3000, HI = 4000;
    var G, s = null, lg, encBox, toks, back, pulses, ghost, gt, bar, bt, dv, where, x, L;
    function Y(v) { return G.Y0 - (v - LO) / (HI - LO) * G.H; }
    function box(g, b, label) {
      var r = svg('rect', { x: b[0], y: b[1], width: b[2], height: b[3], rx: 10, fill: 'var(--surface)', stroke: 'var(--axis)', 'stroke-width': 1.6 }, g);
      label.forEach(function (t, i) { svg('text', { 'class': 'lbl', x: b[0] + b[2] / 2, y: b[1] + b[3] / 2 + 5 + (i - (label.length - 1) / 2) * 18, 'text-anchor': 'middle' }, g, t); });
      return r;
    }
    function wire(g, d) { return svg('path', { d: d, fill: 'none', stroke: 'var(--axis)', 'stroke-width': 2 }, g); }
    function build() {
      var vert = !!(mq && mq.matches), old = s;
      G = GEO[vert ? 'v' : 'h'];
      s = svg('svg', { viewBox: G.vb, 'class': vert ? 'vert' : '', 'aria-label': 'SigLIP2 NaFlex trained inside Qwen3-VL-8B for text generation: its GeoScore drops from ' + r0(p.orig) + ' to ' + r0(p.in) }, null);
      if (old) e.replaceChild(s, old); else e.appendChild(s);
      var dg = svg('g', {}, s), a = G.photo;
      lg = svg('g', { opacity: 0 }, s);
      svg('rect', { x: a[0], y: a[1], width: 70, height: 56, rx: 6, fill: 'color-mix(in srgb, var(--img) 22%, var(--surface))', stroke: 'var(--axis)' }, dg);
      svg('path', { d: 'M' + (a[0] + 6) + ' ' + (a[1] + 50) + ' L' + (a[0] + 24) + ' ' + (a[1] + 24) + ' L' + (a[0] + 36) + ' ' + (a[1] + 38)
        + ' L' + (a[0] + 48) + ' ' + (a[1] + 18) + ' L' + (a[0] + 64) + ' ' + (a[1] + 50) + ' Z', fill: 'color-mix(in srgb, var(--img) 55%, var(--surface))' }, dg);
      wire(dg, G.w1);
      encBox = box(dg, G.enc, ['SigLIP2', 'NaFlex']);
      wire(lg, G.w2);
      box(lg, G.llm, []);
      svg('text', { 'class': 'lbl', x: G.llmLab[0][0], y: G.llmLab[0][1], 'text-anchor': 'middle' }, lg, 'LLM');
      svg('text', { 'class': 'lbl', x: G.llmLab[1][0], y: G.llmLab[1][1], 'text-anchor': 'middle' }, lg, '(Qwen3-VL-8B)');
      wire(lg, G.w3);
      toks = [0, 1, 2].map(function (k) { return svg('rect', { x: G.tok[0], y: G.tok[1] + k * 14, width: 54 - k * 12, height: 8, rx: 3, fill: 'var(--txt)', opacity: 0.25 }, lg); });
      back = wire(lg, G.back);  // the forward line through the LLM, which carries the text loss back to the encoder
      G.loss.forEach(function (t) { svg('text', { x: t[0], y: t[1], 'text-anchor': 'middle' }, lg, t[2]); });
      pulses = [0, 1, 2, 3].map(function () { return svg('circle', { r: 5, fill: 'var(--txt)', opacity: 0 }, s); });
      svg('line', { x1: G.sep[0], y1: G.sep[1], x2: G.sep[2], y2: G.sep[3], stroke: 'var(--border)' }, s);
      [3000, 3500, 4000].forEach(function (v) {
        svg('line', { x1: G.tick[1], x2: G.tick[2], y1: Y(v), y2: Y(v), stroke: 'var(--axis)', 'stroke-opacity': v > LO ? 0.35 : 1 }, s);
        svg('text', { x: G.tick[0], y: Y(v) + 4, 'text-anchor': 'end' }, s, PV.fmt(v));
      });
      G.head.forEach(function (h, i) {
        var t = svg('text', { 'class': 'head', x: h[0], y: h[1] }, s);
        if (!i) svg('tspan', { 'class': 'term-svg', 'data-help': 'gs' }, t, 'GeoScore');
        t.appendChild(document.createTextNode(h[2]));
      });
      x = G.bar[0];
      var w = G.bar[1], Y0 = G.Y0;
      ghost = svg('rect', { x: x, y: Y(p.orig), width: w, height: Y0 - Y(p.orig), rx: 3, fill: 'var(--ink2)', opacity: 0.55 }, s);
      gt = svg('text', { 'class': 'v', x: x + w / 2, y: Y(p.orig) - 7, 'text-anchor': 'middle' }, s, r0(p.orig));
      bar = svg('rect', { x: x, y: Y(p.orig), width: w, height: Y0 - Y(p.orig), rx: 3, fill: 'var(--img)', opacity: 0 }, s);
      bt = svg('text', { 'class': 'v', x: x + w / 2, y: Y(p.orig) + 20, 'text-anchor': 'middle', fill: 'var(--surface)', style: 'fill: var(--surface)', opacity: 0 }, s, '');
      dv = svg('text', { 'class': 'dv', x: x + w + (vert ? 6 : 10), y: Y(p.orig) + 5 }, s, '');
      tag(gt, p.orig, 'muted'); tag(bt, p.in, 'img'); tag(dv, p.in + ',' + p.orig, 'img,muted');
      svg('text', { 'class': 'head', x: x + w / 2, y: Y0 + 20, 'text-anchor': 'middle' }, s, p.enc);
      where = svg('text', { x: x + w / 2, y: Y0 + 36 + (vert ? 4 : 0), 'text-anchor': 'middle' }, s, 'original weights');
      L = back.getTotalLength();
    }
    build();
    var T = 9000;
    function ramp(u, a, b) { return Math.max(0, Math.min(1, (u - a) / (b - a))); }
    function frame(now) {
      // 0-0.15 the encoder alone, 0.15-0.27 the LLM joins, 0.3-0.8 training, then held
      var u = (now % T) / T, join = ramp(u, 0.15, 0.27), train = ramp(u, 0.3, 0.8);
      lg.setAttribute('opacity', join);
      pulses.forEach(function (c, k) {
        var on = u > 0.3 && u < 0.8, pt = back.getPointAtLength(((u * 7 + k / 4) % 1) * L);
        c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('opacity', on ? 0.85 : 0);
      });
      toks.forEach(function (r) { r.setAttribute('opacity', u > 0.3 ? 0.85 : 0.25); });
      back.setAttribute('stroke', u > 0.3 && u < 0.8 ? 'var(--txt)' : 'var(--axis)');
      encBox.setAttribute('stroke', train > 0 ? 'var(--txt)' : 'var(--axis)');
      encBox.setAttribute('stroke-width', train > 0 && train < 1 ? 2.6 : 1.6);
      var v = p.orig + (p.in - p.orig) * train, on = u > 0.3;
      ghost.setAttribute('opacity', on ? 0.25 : 0.55);
      gt.setAttribute('opacity', on ? 0.45 : 1);
      bar.setAttribute('opacity', on ? 1 : 0); bar.setAttribute('y', Y(v)); bar.setAttribute('height', G.Y0 - Y(v));
      bt.setAttribute('opacity', on ? 1 : 0); bt.setAttribute('y', Y(v) + 20); bt.textContent = r0(v);
      var dd = Math.round(v - p.orig);
      dv.setAttribute('y', Y(v) + 5); dv.textContent = dd < 0 ? '−' + (-dd) : '';
      where.textContent = u > 0.3 ? 'inside ' + p.vlm : 'original weights';
      requestAnimationFrame(frame);
    }
    if (mq) mq.addEventListener('change', build);
    requestAnimationFrame(frame);
  })();

  // ---- the state of the art's examples: a picture above its likelihood on a globe, Wikimedia pictures and street
  //      views half and half; one card at a time moves on to the next example of its kind (?ex=all: every one at once)
  (function () {
    var X = window.EX, root = PV.$('ex'), btn = PV.$('ex-btn');
    if (!X || !root) return;
    var row = el('div', { 'class': 'ex-row' }), pool = { g: [], s: [] }, at = { g: 0, s: 0 }, grids = {}, slots = [];
    var all = location.search.indexOf('ex=all') >= 0;
    root.insertBefore(row, root.firstChild);
    X.items.forEach(function (it) { pool[it.kind].push(it); });
    function next(kind) { return pool[kind][at[kind]++ % pool[kind].length]; }
    function src(it) { return 'img/ex/' + it.id + '.jpg'; }
    function plain(it) { return it.name.replace(/<[^>]*>/g, ''); }
    function label(it) {
      var v = it.share != null ? Math.round(100 * it.share) + ' % in its range' : PV.fmt(it.km) + ' km';
      var t = it.share != null ? 'The share of the predicted mass inside the species’ range'
        : 'The distance from the probe’s prediction (the ring) to ' + (it.truth ? 'the true location (the cross)' : 'the subject’s place: the nearest reference place of its region');
      return '<span class="ex-name">' + (all ? it.id + ' · ' : '') + it.name + '</span><span class="ex-km" title="' + t + '">' + v + '</span>';
    }
    function put(s, it, now) {
      s.it = it;
      function show() {
        if (s.it !== it) return;
        s.img.src = src(it); s.img.alt = plain(it) + (it.kind === 's' ? ', street-view photo' : '');
        s.lab.innerHTML = label(it);
        s.card.classList.remove('swap');
        s.cur = it;
        s.globe.show(grids[it.id] || (grids[it.id] = PV.decode(it.z)), { lane: 'img', truth: null, mode: null, ms: now ? 1 : 700 });
        if (now) { s.view.lat = it.view[0]; s.view.lon = it.view[1]; s.view.zoom = it.view[2]; s.view.changed(); }
        else s.view.turn(it.view[0], it.view[1], 1000, it.view[2]);
        new Image().src = src(pool[s.kind][at[s.kind] % pool[s.kind].length]);  // the kind's next photo, ready for its turn
      }
      if (now) return show();
      var pre = new Image();
      pre.onload = pre.onerror = function () { s.card.classList.add('swap'); setTimeout(show, 280); };
      pre.src = src(it);
    }
    (all ? X.items.map(function (it) { return it.kind; }) : ['g', 's', 'g', 's']).forEach(function (kind) {
      var card = el('div', { 'class': 'ex-card ' + kind }, row);
      var img = el('img', { alt: '', decoding: 'async' }, el('div', { 'class': 'ex-ph' }, card));
      var lab = el('div', { 'class': 'ex-lab' }, card);
      var canvas = el('canvas', { 'class': 'globe', 'aria-label': 'The predicted likelihood, the probe’s prediction (ring) and the true location (cross)' }, el('div', { 'class': 'ex-lens' }, card));
      var view = new PV.View(0, 0), globe = new PV.Globe(canvas, view, { max: 320 });
      PV.zoomable(img);
      var s = { kind: kind, card: card, img: img, lab: lab, view: view, globe: globe, it: null, cur: null };
      // the marks of the page's maps: the prediction a ring, the true location a cross, a dashed arc between them;
      // the cross open at its centre, so a sharp likelihood shows through
      globe.overlay = function (o) {
        var it = s.cur, ctx = o.ctx;
        if (!it) return;
        var p = o.proj(it.pred[0], it.pred[1]), t = it.truth && o.proj(it.truth[0], it.truth[1]);
        if (t) {
          ctx.save(); ctx.setLineDash([3, 4]); ctx.beginPath(); o.line(o.arc(it.truth, it.pred), true);
          ctx.strokeStyle = PV.col.ink; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
        }
        if (p[2] > 0) o.halo(function () { ctx.arc(o.cx + p[0] * o.R, o.cy - p[1] * o.R, 7, 0, 2 * Math.PI); }, PV.col.img, 2);
        if (t && t[2] > 0) {
          var X = o.cx + t[0] * o.R, Y = o.cy - t[1] * o.R;
          o.halo(function () {
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { ctx.moveTo(X + 5 * d[0], Y + 5 * d[1]); ctx.lineTo(X + 11 * d[0], Y + 11 * d[1]); });
          }, PV.col.truth, 2);
        }
      };
      slots.push(s);
    });
    slots.forEach(function (s) { put(s, next(s.kind), true); s.globe.resize(); });
    if (all) { root.classList.add('all'); btn.style.display = 'none'; }
    // a card every 12 s / (cards on screen); held while the pointer is on the strip, off screen, or paused
    var on = true, vis = !('IntersectionObserver' in window), held = false, timer = 0, turn = 0;
    function shown() { return slots.filter(function (s) { return s.card.offsetParent !== null; }); }
    function arm() {
      clearTimeout(timer);
      var v = shown();
      if (all || !on || !vis || held || !v.length) return;
      timer = setTimeout(function () { var s = v[turn++ % v.length]; put(s, next(s.kind)); arm(); }, 12000 / v.length);
    }
    function mark() { btn.textContent = on ? '❚❚' : '▶'; btn.setAttribute('aria-label', on ? 'Pause the examples' : 'Play the examples'); }
    btn.addEventListener('click', function () { on = !on; mark(); arm(); });
    row.addEventListener('pointerenter', function () { held = true; arm(); });
    row.addEventListener('pointerleave', function () { held = false; arm(); });
    if (!vis) new IntersectionObserver(function (es) { vis = es[0].isIntersecting; arm(); }, { threshold: 0.25 }).observe(root);
    mark(); arm();
    PV.onTheme.push(function () { slots.forEach(function (s) { s.globe.theme(); }); });
  })();

  // ---- the images' credits: one line, each name linked to its picture's page
  (function () {
    var X = window.EX, f = PV.$('credits');
    if (!X || !f) return;
    function a(href, text, title) { return '<a href="' + href + '" target="_blank" rel="noopener"' + (title ? ' title="' + title.replace(/"/g, '&quot;') + '"' : '') + '>' + text + '</a>'; }
    var groups = [];
    X.credits.forEach(function (c) {
      var g = groups.filter(function (x) { return x.lic === c.lic; })[0];
      if (!g) groups.push(g = { lic: c.lic, deed: c.deed, by: [] });
      g.by.push(a(c.page, c.by, c.what));
    });
    f.innerHTML = 'Images: street views by ' + a('https://www.mapillary.com/', 'Mapillary') + ' contributors, from '
      + a('https://huggingface.co/datasets/osv5m/osv5m', 'OpenStreetView-5M') + ' (' + a('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')
      + '); Wikimedia Commons pictures by ' + groups.map(function (g) { return g.by.join(', ') + ' (' + a(g.deed, g.lic) + ')'; }).join('; ')
      + '; Flickr photos from Im2GPS3k and YFCC4k. Resized; cropped in the header.';
  })();

  // ---- the state of the art: Tab. 3 and 4
  (function () {
    var s = PV.$('sota-tiles');
    if (!s) return;
    [[r0(N.sota.osv5m), r0(N.sota.osv5m_pinpoint), GSW + ' on OSV-5M (previous best: Pinpoint, retrieval method)',
      { 'data-gs': N.sota.osv5m, 'data-lane': 'img', 'data-scale': 'sota' }, { 'data-gs': N.sota.osv5m_pinpoint, 'data-lane': 'muted', 'data-scale': 'sota' }],
     [N.sota.i3k25.toFixed(1) + ' %', N.sota.i3k25_pinpoint.toFixed(1) + ' %', 'accuracy within 25 km on Im2GPS3k (previous best: Pinpoint, retrieval method)',
      { 'data-km': 25, 'data-lane': 'img', 'data-scale': 'acc' }, { 'data-km': 25, 'data-lane': 'muted', 'data-scale': 'acc' }]].forEach(function (t) {
      var d = el('div', {}, s), b = el('b', {}, d);
      el('span', t[3], b, t[0]); b.appendChild(document.createTextNode(' '));
      el('small', t[4], b, 'vs ' + t[1]);
      el('span', {}, d).innerHTML = t[2];
    });
  })();
})();
