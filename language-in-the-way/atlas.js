// Nicolas's pieces: the wall and the title plate's live map, the two clues, the A-D gallery, the samples, BibTeX copy
(function () {
  'use strict';
  var PV = window.PV, el = PV.el, svg = PV.svg;
  // ---- the examples of the paper (examples.js): image paths follow build_assets.py
  var EX = window.EXS || null;
  function plain(html) { return html.replace(/<[^>]+>/g, ''); }

  // ---- the wall under the title: test photos with the map our model predicts and its error, two rows drifting
  (function () {
    var host = PV.$('wall');
    if (!host || !EX) return;
    var by = {};
    EX.samples.forEach(function (s) { by[s.id] = s; });
    [['wiki01', 'osv09', 'flickr01', 'wiki11', 'osv22', 'flickr18', 'wiki06', 'osv42', 'flickr33', 'wiki12', 'osv52', 'flickr36', 'wiki02', 'osv21'],
     ['flickr41', 'wiki07', 'osv54', 'flickr29', 'wiki04', 'osv38', 'flickr60', 'wiki10', 'osv28', 'flickr35', 'wiki16', 'osv49', 'flickr40', 'wiki08']
    ].forEach(function (ids) {
      var row = el('div', { 'class': 'wall-row' }, host);
      [0, 1].forEach(function (copy) {  // two copies: the row loops seamlessly at -50%
        ids.forEach(function (id) {
          var s = by[id];
          if (!s) return;
          var f = el('figure', copy ? { 'class': 'tile', 'data-id': id, 'aria-hidden': 'true' } : { 'class': 'tile', 'data-id': id }, row);
          el('img', { 'class': 'ph', src: 'img/samples/' + id + '.webp', alt: copy ? '' : plain(s.name), decoding: 'async' }, f);
          PV.mini('samples/' + id, 'mp', copy ? '' : 'Where our model places it', f);
          el('figcaption', {}, f).innerHTML = s.name + '<b>' + s.v + '</b>';
        });
      });
    });
  })();

  // ---- the title plate: an engraved world map (Equal Earth; coasts water-lined, as on old atlas plates),
  // a + where each photo of the wall was taken; pointing at a photo writes its place on the map
  (function () {
    var hero = PV.$('top'), wall = PV.$('wall'), L = window.LAND, M = window.MAPS;
    if (!hero || !wall || !L || !M || !EX) return;
    var RAD = Math.PI / 180, A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, MM = Math.sqrt(3) / 2;
    function ee(lat, lon) {
      var l = Math.asin(MM * Math.sin(lat * RAD)), l2 = l * l, l6 = l2 * l2 * l2;
      return [lon * RAD * Math.cos(l) / (MM * (A1 + 3 * A2 * l2 + l6 * (7 * A3 + 9 * A4 * l2))), l * (A1 + A2 * l2 + l6 * (A3 + A4 * l2))];
    }
    var cv = el('canvas', { 'class': 'hero-map', 'aria-hidden': 'true' });
    hero.insertBefore(cv, hero.firstChild);
    var pin = el('div', { 'class': 'hero-pin', 'aria-hidden': 'true' }, hero), pinName = el('span', {}, pin);
    var names = {}, spots = [];
    EX.samples.forEach(function (s) { names[s.id] = plain(s.name); });
    wall.querySelectorAll('.tile[data-id]').forEach(function (t) {
      var id = t.getAttribute('data-id'), m = M['samples/' + id];
      if (m && m.t && !spots.some(function (s) { return s.id === id; })) spots.push({ id: id, t: m.t });
    });
    var D = [2.4, 5, 7.8, 10.9, 14.3, 18, 22.2], scratch = document.createElement('canvas'), f = null, timer = 0;

    function frame() {
      var w = hero.clientWidth, h = wall.offsetTop, narrow = w < 700, wide = w > 980, k, cx, cy, right = 0;
      if (wide) {  // a plate right of the title, from the Arctic to the Cape, starting where the text ends
        textBoxes(true).forEach(function (b) { if (b[3] < h) right = Math.max(right, b[2]); });
        k = (h - 54) / (ee(78, 0)[1] - ee(-40, 0)[1]);
        cx = right + 10 - ee(42, -16)[0] * k; cy = 26 + ee(78, 0)[1] * k;
        hero.style.setProperty('--fade', Math.round(right) + 'px');
      } else { k = narrow ? w / 3.3 : w / 5.5; cx = narrow ? w * 0.42 : w * 0.54; cy = (narrow ? 20 : 30) + 1.3064 * k; }
      return { w: w, h: h, k: k, cx: cx, cy: cy, n: narrow ? 5 : D.length, x0: wide ? right - 30 : 14, px: wide ? right - 30 : w * 0.46 };  // x0: events, anywhere clear of the text; px: the hover pin
    }
    function P(lat, lon) { var p = ee(lat, lon); return [f.cx + p[0] * f.k, f.cy - p[1] * f.k]; }
    function land(x) {
      x.beginPath();
      L.rings.forEach(function (r) {
        for (var i = 0; i < r.length; i += 2) { var p = P(r[i + 1] / 100, r[i] / 100); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }
        x.closePath();
      });
    }
    function lines(x, list, deg) {
      x.beginPath();
      list.forEach(function (l) {
        for (var i = 0; i < l.length; i += 2) { var p = deg ? P(l[i], l[i + 1]) : P(l[i + 1] / 100, l[i] / 100); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }
      });
    }
    function ctx(c, dpr) { var x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.lineJoin = 'round'; x.lineCap = 'round'; return x; }
    // one water line: a band around the coast, hollowed out to a thin line at distance d, land cleared
    function ring(x, i, dpr, ink) {
      var s = ctx(scratch, dpr), d = D[i], lw = 0.75;
      s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, scratch.width, scratch.height); s.setTransform(dpr, 0, 0, dpr, 0, 0);
      land(s);
      s.strokeStyle = ink; s.lineWidth = 2 * d + lw; s.stroke();
      s.globalCompositeOperation = 'destination-out'; s.lineWidth = 2 * d - lw; s.stroke(); s.fill();
      s.globalCompositeOperation = 'source-over';
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 0.24 * Math.pow(0.82, i); x.drawImage(scratch, 0, 0); x.restore();
    }
    function draw(animate) {
      clearTimeout(timer);
      f = frame();
      if (!f.w || !f.h) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1), ink = PV.css('--ink'), i;
      cv.style.height = f.h + 'px';
      cv.width = scratch.width = Math.round(f.w * dpr); cv.height = scratch.height = Math.round(f.h * dpr);
      var x = ctx(cv, dpr), g = [], a, b, l;
      for (a = -180; a <= 180; a += 30) { l = []; for (b = -90; b <= 90; b += 3) l.push(b, a); g.push(l); }
      for (a = -60; a <= 60; a += 30) { l = []; for (b = -180; b <= 180; b += 3) l.push(a, b); g.push(l); }
      lines(x, g, true); x.strokeStyle = ink; x.globalAlpha = 0.055; x.lineWidth = 0.7; x.stroke();
      l = []; for (b = -180; b <= 180; b += 3) l.push(90, b);
      a = []; for (b = -180; b <= 180; b += 3) a.push(-90, b);
      lines(x, [g[0], g[12], l, a], true); x.globalAlpha = 0.2; x.lineWidth = 1; x.stroke();  // the edge of the world
      x.globalAlpha = 0.55; land(x); x.fillStyle = PV.css('--sheet'); x.fill();
      x.globalAlpha = 0.42; x.strokeStyle = ink; x.lineWidth = 0.7; x.stroke();
      x.globalAlpha = 0.05; lines(x, L.borders); x.lineWidth = 0.5; x.stroke();
      x.globalAlpha = 1;
      if (!animate) { for (i = 0; i < f.n; i++) ring(x, i, dpr, ink); return; }
      // the one moment of the page: the water lines ripple out from the coasts
      i = 0;
      (function next() { ring(x, i, dpr, ink); if (++i < f.n) timer = setTimeout(next, 110); })();
    }
    function show(id) {
      var s = spots.filter(function (q) { return q.id === id; })[0];
      var p = s && f ? P(s.t[0], s.t[1]) : null;
      if (!p || p[0] < f.px || p[1] > f.h) { pin.classList.remove('on'); return; }  // under the title, or off the plate
      pin.style.left = p[0] + 'px'; pin.style.top = p[1] + 'px';
      pinName.textContent = names[id] || '';
      pin.classList.toggle('left', p[0] > f.w - 220);
      pin.classList.add('on');
    }
    wall.addEventListener('mouseover', function (e) { var t = e.target.closest && e.target.closest('.tile'); show(t ? t.getAttribute('data-id') : null); });
    wall.addEventListener('mouseleave', function () { pin.classList.remove('on'); });
    // ---- live: a test photo pops up near where it was taken, the text Gemma-4-E2B generated about it beside it, a stem from the
    // joint of the two to the place; from there a guess flies along the great circle, blue from the image tokens, red from the text
    // tokens (the A and C globes of the gallery below); a few at a time, never over the title
    var live = el('div', { 'class': 'hero-live', 'aria-hidden': 'true' }, hero);
    var lsv = svg('svg', { 'class': 'hero-arcs' }, live);
    var EV = EX.abcd.map(function (r) {
      var A = M['abcd/' + r.n + '_A'], C = M['abcd/' + r.n + '_C'];
      if (!A || !C || !A.t || !A.p || !C.p || !C.w) return null;
      return { n: r.n, t: A.t, a: A.p, c: C.p, w: C.w.join(' '), last: Math.random() };  // last shown: a random first round
    }).filter(Boolean);
    var act = [], blocked = [], every = 0, CW = 76, CH = 57, WW = 128, GAP = 4;
    function textBoxes(title) {  // each line of text in the title block, tight; title: without the map's key
      var hr = hero.getBoundingClientRect(), out = [];
      hero.querySelectorAll('.wrap > *').forEach(function (e) {
        if (title && e.classList.contains('live-key')) return;
        var rg = document.createRange(); rg.selectNodeContents(e);
        Array.prototype.forEach.call(rg.getClientRects(), function (q) {
          if (q.width && q.height) out.push([q.left - hr.left - 12, q.top - hr.top - 10, q.right - hr.left + 12, q.bottom - hr.top + 10]);
        });
      });
      return out;
    }
    function hit(r, list) { return list.some(function (b) { return r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]; }); }
    function around(p, s) { return [p[0] - s, p[1] - s, p[0] + s, p[1] + s]; }
    function place(e) {
      // the cross on a pixel's centre; a guess within 2.5 px of it shares its centre
      var T = P(e.t[0], e.t[1]).map(function (v) { return Math.round(v - 0.5) + 0.5; }), x0 = f.x0;
      var near = function (q) { return Math.abs(q[0] - T[0]) < 2.5 && Math.abs(q[1] - T[1]) < 2.5 ? T : q; };
      var A = near(P(e.a[0], e.a[1])), C = near(P(e.c[0], e.c[1])), pts = [T, A, C];
      if (pts.some(function (p) { return p[0] < x0 || p[0] > f.w - 14 || p[1] < 14 || p[1] > f.h - 14; })) return null;
      var busy = blocked.concat.apply(blocked, act.map(function (o) { return o.rects; }));
      if (pts.some(function (p) { return hit(around(p, 12), busy); })) return null;
      // the photo and its words side by side, the joint between them above or below the place, nearest first;
      // the words on the side the text's guess lies first
      var right = C[0] >= T[0], sides = [right, !right];
      for (var i = 0; i < SPOTS.length; i++) {
        var J = [T[0] + SPOTS[i][0], T[1] + SPOTS[i][1]], top = SPOTS[i][1] < 0 ? J[1] - CH : J[1];
        for (var k = 0; k < 2; k++) {
          var x = J[0] - GAP / 2 - (sides[k] ? CW : WW);  // the left card's left edge
          var r = [x - 5, top - 5, x + CW + GAP + WW + 5, top + CH + 5];
          if (r[0] < x0 || r[2] > f.w - 8 || r[1] < 8 || r[3] > f.h - 8 || hit(r, busy)) continue;
          if (pts.some(function (p) { return hit(around(p, 10), [r]); })) continue;
          return { T: T, A: A, C: C, J: J, card: [sides[k] ? x : x + WW + GAP, top], words: [sides[k] ? x + CW + GAP : x, top],
                   rects: [r].concat(pts.map(function (p) { return around(p, 20); })) };
        }
      }
      return null;
    }
    var SPOTS = [];  // the joint's offset from the place, [dx, dy]: nearest first, above before below
    [16, 40, 76].forEach(function (dy) {
      [0, 30, -30, 70, -70, 120, -120].forEach(function (dx) { SPOTS.push([dx, -dy], [dx, dy]); });
    });
    SPOTS.sort(function (a, b) { return Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || a[1] - b[1]; });
    // the great circle from the place S (lat, lon a) to a guess E (b) on the plate; none when the guess sits on the place
    function path(a, b, S, E) {
      if (Math.abs(S[0] - E[0]) < 8 && Math.abs(S[1] - E[1]) < 8) return null;
      var q = PV.arc(a, b), pts = [S], d = '';
      for (var i = 2; i < q.length - 2; i += 2) pts.push(P(q[i], q[i + 1]));
      pts.push(E);
      pts.forEach(function (p, i) { d += (i && Math.abs(p[0] - pts[i - 1][0]) < f.w / 3 ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); });
      return d;
    }
    function anim(node, kf, o) { return node.animate ? node.animate(kf, Object.assign({ fill: 'both', easing: 'cubic-bezier(.2,.75,.25,1)' }, o)) : null; }
    function run(e, g) {
      var grp = svg('g', {}, lsv), card = el('div', { 'class': 'live-card' }, live), words = el('div', { 'class': 'live-words' }, live);
      var item = { e: e, g: g, rects: g.rects, grp: grp, cards: [card, words] };
      el('img', { src: 'img/abcd/t/' + e.n + '.webp', alt: '' }, card);
      el('span', {}, words, e.w);
      card.style.left = g.card[0] + 'px'; card.style.top = g.card[1] + 'px';
      words.style.left = g.words[0] + 'px'; words.style.top = g.words[1] + 'px';
      var far = function (a, b, d) { return Math.abs(a[0] - b[0]) > d || Math.abs(a[1] - b[1]) > d; };
      anim(svg('line', { x1: g.T[0], y1: g.T[1], x2: g.J[0], y2: g.J[1], 'class': 'stem' }, grp), [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
      var cross = ['halo', 'ink'].map(function (k) {
        return svg('path', { d: 'M' + (g.T[0] - 6) + ',' + g.T[1] + 'h12M' + g.T[0] + ',' + (g.T[1] - 6) + 'v12', 'class': 'plus ' + k }, grp);
      });
      var pop = [{ opacity: 0, transform: 'translateY(10px) scale(.86)' }, { opacity: 1, transform: 'none' }];
      anim(card, pop, { duration: 420 });
      anim(words, pop, { duration: 420, delay: 420 });
      [[e.a, g.A, 'img', 450], [e.c, g.C, 'txt', 1050]].forEach(function (s) {
        var d = path(e.t, s[0], g.T, s[1]), land = s[3];
        if (d) ['halo', s[2]].forEach(function (k) {
          var p = svg('path', { d: d, 'class': 'fly ' + k }, grp), L = p.getTotalLength(), ms = Math.max(450, Math.min(1100, L * 3));
          p.style.strokeDasharray = L + ' ' + L;
          anim(p, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: ms, delay: s[3], easing: 'cubic-bezier(.45,.05,.3,1)' });
          land = s[3] + ms;
        });
        var rip = svg('circle', { cx: s[1][0], cy: s[1][1], r: 7, 'class': 'pop rip ' + s[2] }, grp);
        anim(rip, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 0.7, transform: 'scale(.7)', offset: 0.04 }, { opacity: 0, transform: 'scale(3.4)' }], { duration: 1100, delay: land, easing: 'ease-out' });
        // both guesses on one place: the text's ring around the image's
        var wide = s[2] === 'txt' && !far(g.A, g.C, 5);
        var dot = svg('circle', { cx: s[1][0], cy: s[1][1], r: wide ? 10.5 : 6.5, 'class': 'pop ring ' + s[2] + (wide ? ' wide' : '') }, grp);
        anim(dot, [{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1.25)', offset: 0.6 }, { opacity: 1, transform: 'scale(1)' }], { duration: 380, delay: land });
      });
      cross.forEach(function (c) { grp.appendChild(c); });  // over the rings
      act.push(item);
      var out = 6600;
      anim(grp, [{ opacity: 1 }, { opacity: 0 }], { duration: 900, delay: out, easing: 'ease-in', fill: 'forwards' });
      item.cards.forEach(function (c) { anim(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 700, delay: out, easing: 'ease-in', fill: 'forwards' }); });
      item.end = setTimeout(function () { drop(item); }, out + 950);
    }
    function drop(item) {
      clearTimeout(item.end);
      [item.grp].concat(item.cards).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      act = act.filter(function (o) { return o !== item; });
    }
    function spawn() {
      if (!f || f.w < 700 || act.length >= (f.w > 980 ? 4 : 3) || !EV.length) return;
      // the photo not seen for longest that fits on the map now (ones that never fit, say in the Americas, just wait)
      var c = EV.filter(function (e) { return !act.some(function (o) { return o.e === e; }); }).sort(function (a, b) { return a.last - b.last; });
      for (var i = 0; i < c.length; i++) {
        var g = place(c[i]);
        if (g) { c[i].last = 1 + performance.now(); run(c[i], g); return; }
      }
    }
    function relive() {
      act.slice().forEach(drop);
      live.style.height = (f ? f.h : 0) + 'px';
      lsv.setAttribute('viewBox', '0 0 ' + (f ? f.w : 1) + ' ' + (f ? f.h : 1));
      blocked = textBoxes();
    }
    function go(on) {
      clearInterval(every); every = 0;
      if (on) { spawn(); every = setInterval(spawn, 1500); }
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { go(es[0].isIntersecting && f); }).observe(hero);

    var w0 = 0;
    function resized() { if (hero.clientWidth !== w0) { w0 = hero.clientWidth; draw(false); relive(); } }
    PV.onTheme.push(function () { draw(false); });
    if (window.ResizeObserver) new ResizeObserver(resized).observe(hero); else window.addEventListener('resize', resized);
    w0 = hero.clientWidth;
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () { w0 = hero.clientWidth; draw(true); relive(); setTimeout(function () { go(true); }, 900); });
  })();

  // ---- one clue: the probe on its words, and on its pixels alone (Qwen3-VL-8B)
  (function () {
    var host = PV.$('cue-list');
    if (!host || !EX) return;
    var h = el('div', { 'class': 'cue-head', 'aria-hidden': 'true' }, host);
    [['Photo', ''], ['The clue, in Qwen3-VL-8B’s words', ''], ['Probe on these words', 'w'], ['Only the clue’s pixels', ''], ['Probe on these pixels', 'i']]
      .forEach(function (t) { el('span', t[1] ? { 'class': t[1] } : {}, h, t[0]); });
    EX.cues.forEach(function (c) {
      var r = el('div', { 'class': 'cue' }, host), b = 'img/cues/' + c.k, a = el('div', {}, r), w, i;
      el('img', { 'class': 'ph', src: b + '.webp', alt: 'Street-view photo from ' + c.place, loading: 'lazy' }, a);
      el('p', { 'class': 'pl' }, a, c.place);
      el('q', {}, r, c.cue);
      w = el('div', {}, r);
      PV.mini('cues/' + c.k + '_w', 'gl', 'The probe on the words: ' + c.words, w);
      el('b', {}, el('p', { 'class': 'out w' }, w), c.words);
      el('img', { 'class': 'ph', src: b + '_px.webp', alt: 'The photo with only the clue left visible', loading: 'lazy' }, r);
      i = el('div', {}, r);
      PV.mini('cues/' + c.k + '_i', 'gl', 'The probe on the pixels: ' + c.pixels, i);
      el('b', {}, el('p', { 'class': 'out i' }, i), c.pixels);
      if (c.note) el('p', { 'class': 'note' }, r, c.note);
    });
  })();

  // ---- more photos read at A, B, C and D: pick a photo, see its four maps side by side, large
  (function () {
    var host = PV.$('abcd');
    if (!host || !EX || !EX.abcd.length) return;
    var T = [['A', 'Vision encoder tokens'], ['B', 'LLM image tokens'], ['C', 'Generated text tokens'], ['D', 'Gemma’s own answer']];
    var SETS = [['osv', 'Street view'], ['flickr', 'Flickr']];
    var left = el('div', { 'class': 'ab-left' }, host);
    var big = el('img', { 'class': 'ab-photo', alt: '', width: 720, height: 540 }, left);
    var pick = el('div', { 'class': 'ab-pick' }, left);
    var maps = el('div', { 'class': 'ab-maps' }, host);
    var cvs = T.map(function (t) {
      var f = el('figure', {}, maps);
      var cv = PV.mini('abcd/' + EX.abcd[0].n + '_' + t[0], 'gl', '', f);
      var c = el('figcaption', {}, f);
      el('span', { 'class': 'cc ' + t[0].toLowerCase(), 'aria-hidden': 'true' }, c, t[0]);
      el('span', {}, c, t[1]);
      return cv;
    });
    var list = [], btns = [], cur = -1;
    SETS.forEach(function (st) {
      var rows = EX.abcd.filter(function (r) { return r.d === st[0]; });
      if (!rows.length) return;
      el('p', { 'class': 'ab-set' }, pick, st[1]);
      var g = el('div', { 'class': 'ab-thumbs', role: 'group', 'aria-label': st[1] }, pick);
      rows.forEach(function (r, i) {
        var k = list.length, b = el('button', { type: 'button', 'aria-label': st[1] + ' photo ' + (i + 1) + ' of ' + rows.length }, g);
        r.label = st[1] + ' photo ' + (i + 1);
        el('img', { src: 'img/abcd/t/' + r.n + '.webp', alt: '', loading: 'lazy', width: 168, height: 126 }, b);
        b.addEventListener('click', function () { show(k); });
        b.addEventListener('pointerenter', function () { warm(k); });
        b.addEventListener('focus', function () { warm(k); });
        list.push(r); btns.push(b);
      });
    });
    function warm(k) { var r = list[k]; if (r) T.forEach(function (t) { PV.prefetch('abcd/' + r.n + '_' + t[0]); }); }
    function show(k) {
      if (k === cur) return;
      cur = k;
      var r = list[k];
      big.src = 'img/abcd/' + r.n + '.webp';
      big.alt = r.label + ', the one read in the four maps';
      btns.forEach(function (b, i) { b.setAttribute('aria-pressed', i === k ? 'true' : 'false'); });
      cvs.forEach(function (cv, i) {
        PV.remap(cv, 'abcd/' + r.n + '_' + T[i][0], (i < 3 ? 'Where the probe on the ' + T[i][1].toLowerCase() + ' (' + T[i][0] + ') places ' : 'Where Gemma’s own answers (D) place ') + r.label.toLowerCase());
      });
      warm((k + 1) % list.length);
    }
    show(0);
  })();

  // ---- random samples: three sets, twelve shown at first, one card at a time rolling on to the set's next photo
  //      (every 2.5 s; held while the pointer is on the grid, off screen, paused, or all shown)
  (function () {
    var grid = PV.$('samp-grid'), tabs = PV.$('samp-tabs'), more = PV.$('samp-more'), note = PV.$('samp-note'), btn = PV.$('samp-btn');
    if (!grid || !EX) return;
    var SETS = [
      { k: 'osv', label: 'Street view', note: 'Drawn at random from OSV-5K, one photo per country; probe trained on OSV-5M. Under each photo: its country and how far our prediction lands from the true location (+ on the map).' },
      { k: 'flickr', label: 'Flickr photos', note: 'Drawn at random from YFCC4k and Im2GPS3k; probe trained on MP-16.' },
      { k: 'wiki', label: 'Art, crafts and wildlife', note: 'Not random: pictures from Wikimedia Commons whose subject belongs to a region; probe trained on MP-16. For species, the share of the prediction inside the species’ range. ' +
        'Images by J. Láscar (Ramakien mural) and S. Powell (snow monkey), CC BY 2.0; FaizAttariqi (wayang kulit), S. Kannur (Kathakali) and W. Bulach (Māori carving), CC BY-SA 4.0; ' +
        'calflier001 (riad) and J. Komen (polder), CC BY-SA 2.0; ignis (tatami), R. Bartz (puffin) and A. Buisse (reindeer), CC BY-SA 3.0; T. Niermann (koala), CC BY 3.0; ' +
        'J. Kameníček (Easter eggs), davidgsteadman (sumo), Dtarazona (Puya), the Great Wave and the carpet, public domain.' }
    ];
    var cur = 0, all = false, N = 12, list = [], cards = [], next = 0, turn = 0, timer = 0, on = true, held = false, vis = !('IntersectionObserver' in window);
    var bs = SETS.map(function (t, i) {
      var b = el('button', { type: 'button' }, tabs, t.label);
      b.addEventListener('click', function () { cur = i; all = false; draw(); });
      return b;
    });
    function src(s) { return 'img/samples/' + s.id + '.webp'; }
    function card(s) {
      var f = el('figure', { 'class': 'samp' }, grid), c = { f: f, s: s };
      c.img = el('img', { 'class': 'ph', src: src(s), alt: plain(s.name), loading: 'lazy' }, f);
      PV.zoomable(c.img);
      c.cv = PV.mini('samples/' + s.id, 'mp', 'Where our model places it: its prediction (ring), the true location (cross)', f);
      var cap = el('figcaption', {}, f);
      c.name = el('span', {}, cap); c.km = el('b', {}, cap);
      c.name.innerHTML = s.name; c.km.textContent = s.v;
      return c;
    }
    function swap(c, s) {
      var pre = new Image();
      c.s = s;
      pre.onload = pre.onerror = function () {
        c.f.classList.add('swap');
        setTimeout(function () {
          if (c.s !== s) return;
          c.img.src = src(s); c.img.alt = plain(s.name);
          PV.remap(c.cv, 'samples/' + s.id);
          c.name.innerHTML = s.name; c.km.textContent = s.v;
          c.f.classList.remove('swap');
        }, 280);
      };
      pre.src = src(s);
    }
    function arm() {
      clearTimeout(timer);
      if (all || !on || !vis || held || list.length <= cards.length) return;
      timer = setTimeout(function () {
        var c = cards[turn++ % cards.length], s;
        do s = list[next++ % list.length]; while (cards.some(function (o) { return o.s === s; }));  // not already on a card
        swap(c, s);
        PV.prefetch('samples/' + list[next % list.length].id);
        arm();
      }, 2500);
    }
    function draw() {
      list = EX.samples.filter(function (s) { return s.set === SETS[cur].k; });
      bs.forEach(function (b, i) { b.setAttribute('aria-pressed', i === cur ? 'true' : 'false'); });
      grid.textContent = '';
      cards = list.slice(0, all ? list.length : N).map(card);
      next = cards.length; turn = 0;
      more.hidden = list.length <= N;
      more.textContent = all ? 'Show fewer' : 'Show all ' + list.length;
      note.textContent = SETS[cur].note;
      btn.hidden = all || list.length <= N;
      arm();
    }
    function mark() { btn.textContent = on ? '❚❚' : '▶'; btn.setAttribute('aria-label', on ? 'Pause the samples' : 'Play the samples'); }
    btn.addEventListener('click', function () { on = !on; mark(); arm(); });
    grid.addEventListener('pointerenter', function () { held = true; arm(); });
    grid.addEventListener('pointerleave', function () { held = false; arm(); });
    if (!vis) new IntersectionObserver(function (es) { vis = es[0].isIntersecting; arm(); }, { threshold: 0.2 }).observe(grid);
    more.addEventListener('click', function () { all = !all; draw(); if (!all) grid.scrollIntoView({ block: 'nearest' }); });
    mark(); draw();
  })();

  // ---- BibTeX: copy
  (function () {
    var b = PV.$('copy-bib'), pre = PV.$('bibtex');
    if (!b || !pre) return;
    b.addEventListener('click', function () {
      var done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(pre.textContent).then(done, function () {});
      else { var r = document.createRange(); r.selectNodeContents(pre); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    });
  })();
})();
