// GeoScore against the inference cost of 5,000 images: every configuration run on the full benchmark; More adds the first-500 runs
(function () {
  'use strict';
  var C = window.COST, PV = window.PV;
  if (!C) return;
  var svg = PV.svg, el = PV.el, fmt = PV.fmt;
  var XMIN = 0.015, XMAX = 400, YMAX = 4700, XT = [[0.03, '$0.03'], [0.1, '$0.10'], [1, '$1'], [10, '$10'], [100, '$100']];
  var COL = { zeroshot: 'var(--zs)', specialized: 'var(--txt)', dedicated: 'var(--img)', ours: 'var(--ink)' };
  var CUES = ['no CoT', 'low', 'high'];
  var ANCHORS = ['west', 'east', 'south', 'north', 'south west', 'north west', 'south east', 'north east'];
  var P = C.points, FAM = C.families.map(function (f) { return f.id; });
  var st = { all: PV.hash.v === 'all', k: 0, off: {}, hot: -1, w: 0, anim: 0 };
  st.k = st.all ? 1 : 0;
  var built = false, root = PV.$('tab-cost'), wrap, chart, L = {}, G = null, tipE = PV.$('tip'), modeBtns = [], famBtns = [];

  // draw order: the zero-shot cloud first, ours on top; labels: ours first
  var order = P.map(function (p, i) { return i; }).sort(function (a, b) { return FAM.indexOf(P[a].fam) - FAM.indexOf(P[b].fam) || a - b; });
  var labelOrder = order.slice().reverse();

  // the first-500 strip: one column per reasoning setting, near-equal scores spread sideways
  [0, 1, 2].forEach(function (c) {
    var col = P.filter(function (p) { return p.col === c; }).sort(function (a, b) { return a.score - b.score; }), run = [];
    function spread() { run.forEach(function (p, j) { p.dx = (j - (run.length - 1) / 2) * 8; }); run = []; }
    col.forEach(function (p) { if (run.length && p.score - run[run.length - 1].score >= 45) spread(); run.push(p); });
    spread();
  });

  function star(R, r) {
    var d = '';
    for (var i = 0; i < 10; i++) {
      var a = (-90 + i * 36) * Math.PI / 180, q = i % 2 ? r : R;
      d += (i ? 'L' : 'M') + (q * Math.cos(a)).toFixed(2) + ',' + (q * Math.sin(a)).toFixed(2);
    }
    return d + 'Z';
  }
  function mark(parent, fam, x, y, hollow) {
    var g = svg('g', { transform: 'translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')' }, parent), c = COL[fam];
    if (fam === 'zeroshot') {
      if (hollow) svg('circle', { r: 3.8, fill: 'var(--surface)', stroke: c, 'stroke-width': 1.6 }, g);
      else svg('circle', { r: 4.6, fill: c, stroke: 'var(--surface)', 'stroke-width': 1.5 }, g);
    } else if (fam === 'specialized') {
      var d = 'M-4.4,-4.4L4.4,4.4M-4.4,4.4L4.4,-4.4';
      svg('path', { d: d, stroke: 'var(--surface)', 'stroke-width': 5.5, 'stroke-linecap': 'round' }, g);
      svg('path', { d: d, stroke: c, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, g);
    } else if (fam === 'dedicated') {
      svg('path', { d: 'M0,-6.2L6.2,0L0,6.2L-6.2,0Z', fill: c, stroke: 'var(--surface)', 'stroke-width': 1.5 }, g);
    } else {
      svg('path', { d: star(9, 3.9), fill: c, stroke: 'var(--surface)', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, g);
    }
    return g;
  }
  function radius(p) { return p.fam === 'ours' ? 9 : p.fam === 'dedicated' ? 6.2 : 4.8; }

  function geom() {
    var w = st.w, k = st.k, narrow = w < 560;
    var g = { w: w, k: k, narrow: narrow, h: Math.round(Math.max(330, Math.min(600, w * 0.55, window.innerHeight - 210))) };
    g.x0 = narrow ? 46 : 58; g.s1 = w - (narrow ? 6 : 14);
    g.s0 = g.s1 - k * Math.max(84, Math.min(132, w * 0.13));
    g.x1 = g.s0 - k * (narrow ? 12 : 24);
    g.y0 = g.h - (narrow ? 40 : 46); g.y1 = 12 + 18 * k;
    g.ymin = 1000 * (1 - k);
    return g;
  }
  function X(g, c) { return g.x0 + Math.log(c / XMIN) / Math.log(XMAX / XMIN) * (g.x1 - g.x0); }
  function Y(g, s) { return g.y0 - (s - g.ymin) / (YMAX - g.ymin) * (g.y0 - g.y1); }
  function alpha(p) { return st.off[p.fam] ? 0 : p.cost != null ? 1 : st.k; }

  function axes(g) {
    var a = L.axes, strip = g.s1 - g.s0 > 1, v, y;
    for (v = 0; v <= 4000; v += 1000) {
      if (v < g.ymin - 1e-6) continue;
      y = Y(g, v);
      svg('line', { x1: g.x0, x2: g.x1, y1: y, y2: y, stroke: 'var(--grid)' }, a);
      if (strip) svg('line', { x1: g.s0, x2: g.s1, y1: y, y2: y, stroke: 'var(--grid)', opacity: g.k }, a);
      svg('text', { x: g.x0 - 7, y: y + 4, 'text-anchor': 'end', 'class': 'muted' }, a, fmt(v));
    }
    var dec = (g.x1 - g.x0) / (Math.log(XMAX / XMIN) / Math.LN10);
    XT.forEach(function (t) {
      var x = X(g, t[0]);
      svg('line', { x1: x, x2: x, y1: g.y1, y2: g.y0, stroke: 'var(--grid)' }, a);
      if (t[0] !== 0.03 || dec >= 80) svg('text', { x: x, y: g.y0 + 16, 'text-anchor': 'middle', 'class': 'muted' }, a, t[1]);
    });
    svg('line', { x1: g.x0, x2: g.x1, y1: g.y0, y2: g.y0, stroke: 'var(--axis)' }, a);
    var yc = (g.y0 + g.y1) / 2;
    svg('text', { x: 12, y: yc, 'text-anchor': 'middle', transform: 'rotate(-90 12 ' + yc + ')' }, a, 'GeoScore on OSV-5K →');  // rotated: points up
    svg('text', { x: (g.x0 + g.x1) / 2, y: g.h - 6, 'text-anchor': 'middle' }, a,
      (g.x1 - g.x0 < 300 ? 'Cost' : 'Inference cost') + ' for 5,000 images (USD) →');
    if (!strip) return;
    var s = svg('g', { opacity: g.k }, a), cw = (g.s1 - g.s0) / 3;
    svg('line', { x1: g.s0, x2: g.s1, y1: g.y0, y2: g.y0, stroke: 'var(--axis)' }, s);
    CUES.forEach(function (c, i) { svg('text', { x: g.s0 + (i + 0.5) * cw, y: g.y0 + 16, 'text-anchor': 'middle', 'class': 'muted', style: 'font-size:12px' }, s, c); });
    svg('text', { x: g.s1, y: g.y1 - 9, 'text-anchor': 'end', 'class': 'muted' }, s, 'first 500 images, no cost');
  }

  function points(g) {
    var cw = (g.s1 - g.s0) / 3;
    order.forEach(function (i) {
      var p = P[i], a = alpha(p);
      p.vis = a > 0.02;
      if (!p.vis) return;
      p.x = p.cost != null ? X(g, p.cost) : g.s0 + (p.col + 0.5) * cw + p.dx * g.k;
      p.y = Y(g, p.score);
      var e = mark(L.pts, p.fam, p.x, p.y, p.n === 500);
      e.setAttribute('class', 'pt');
      e.setAttribute('data-i', i); e.setAttribute('data-fam', p.fam);
      if (a < 1) e.setAttribute('opacity', a.toFixed(3));
    });
  }

  // the paper's names, at the figure's anchor when it is free, else at the first free one, else none
  function at(p, an, size) {
    var g = radius(p) + 3, x = p.x, y = p.y, ta = 'middle', dy = 4;
    if (/west$/.test(an)) { x += an === 'west' ? g : 2; ta = 'start'; }
    if (/east$/.test(an)) { x -= an === 'east' ? g : 2; ta = 'end'; }
    if (/^south/.test(an)) dy = an === 'south' ? -g - 2 : -g + 1;
    if (/^north/.test(an)) dy = an === 'north' ? g + size - 1 : g + size - 3;
    return { x: x, y: y + dy, ta: ta };
  }
  function overlap(a, b) { return a.x < b.x + b.width && b.x < a.x + a.width && a.y + 2 < b.y + b.height && b.y + 2 < a.y + a.height; }
  function labels(g) {
    var size = g.narrow ? 10.5 : 11.5, placed = [], marks = [];
    P.forEach(function (p, i) { if (p.vis) { var r = radius(p) + 1; marks.push({ i: i, b: { x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r } }); } });
    labelOrder.forEach(function (i) {
      var p = P[i];
      if (!p.vis || !p.label) return;
      var cands = [p.anchor].concat(ANCHORS.filter(function (a) { return a !== p.anchor; }));
      var passes = g.narrow && g.k && p.fam !== 'ours' ? 1 : 2;  // a crowded phone view: no name over a point
      for (var pass = 0; pass < passes; pass++) {
        for (var c = 0; c < cands.length; c++) {
          var q = at(p, cands[c], size);
          var t = svg('text', { x: q.x.toFixed(1), y: q.y.toFixed(1), 'text-anchor': q.ta, 'data-i': i, 'data-fam': p.fam, style: 'font-size:' + size + 'px',
            'class': p.fam === 'ours' ? 'strong' : '' }, L.lab, p.label);
          var b = t.getBBox(), ok = b.x >= g.x0 + 1 && b.x + b.width <= (g.k ? g.x1 : g.w - 2) && b.y >= g.y1 - 6 && b.y + b.height <= g.y0 - 1;
          ok = ok && !placed.some(function (o) { return overlap(o, b); });
          if (ok && !pass) ok = !marks.some(function (m) { return m.i !== i && overlap(m.b, b); });
          if (ok) { placed.push(b); return; }
          L.lab.removeChild(t);
        }
      }
    });
  }

  function render() {
    if (!built || !wrap.clientWidth || root.hidden) return;
    st.w = wrap.clientWidth;
    var g = G = geom();
    chart.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
    chart.setAttribute('height', g.h);
    ['axes', 'links', 'pts', 'lab', 'hl'].forEach(function (k) { while (L[k].firstChild) L[k].removeChild(L[k].firstChild); });
    L.hit.setAttribute('width', g.w); L.hit.setAttribute('height', g.h);
    axes(g); points(g);
    if (g.k === 0 || g.k === 1) labels(g);
    hot();
  }

  // ---- hover: the nearest point, its model's other configurations joined
  function money(c) { return '$' + c.toFixed(2); }
  function text(p) {
    var conf = [];
    if (p.reasoning) conf.push('reasoning ' + p.reasoning);
    if (p.res) conf.push(p.res);
    conf.push((p.n === 500 ? 'first 500' : fmt(p.n)) + ' images');
    return p.model + '\nGeoScore ' + fmt(p.score) + ' · ' + (p.cost != null ? money(p.cost) + ' (' + p.basis + ')' : 'no cost reported') + '\n' + conf.join(' · ');
  }
  function place(e) { PV.move(e); tipE.style.top = Math.max(4, e.clientY - tipE.offsetHeight - 12) + 'px'; }
  function tip(e, i) { tipE.classList.add('cost-tip'); PV.tip(e, text(P[i])); place(e); }
  function untip() { PV.untip(); tipE.classList.remove('cost-tip'); }
  function hot() {
    if (PV.costHot) PV.costHot(st.hot >= 0 && P[st.hot].vis ? P[st.hot] : null);
    while (L.hl.firstChild) L.hl.removeChild(L.hl.firstChild);
    while (L.links.firstChild) L.links.removeChild(L.links.firstChild);
    [L.pts, L.lab].forEach(function (l) {
      l.classList.toggle('dim', st.hot >= 0);
      Array.prototype.forEach.call(l.children, function (c) { c.classList.remove('hl'); });
    });
    if (st.hot < 0 || !P[st.hot].vis) return;
    var p = P[st.hot], sib = [];
    P.forEach(function (q, i) { if (q.vis && q.model === p.model) sib.push(i); });
    sib.forEach(function (i) {
      Array.prototype.forEach.call(chart.querySelectorAll('[data-i="' + i + '"]'), function (c) { c.classList.add('hl'); });
      if (i !== st.hot) svg('circle', { cx: P[i].x, cy: P[i].y, r: radius(P[i]) + 3.5, fill: 'none', stroke: 'var(--muted)', 'stroke-width': 1 }, L.hl);
    });
    var line = sib.filter(function (i) { return P[i].cost != null; }).sort(function (a, b) { return P[a].cost - P[b].cost; });
    if (line.length > 1) svg('polyline', { points: line.map(function (i) { return P[i].x.toFixed(1) + ',' + P[i].y.toFixed(1); }).join(' '),
      fill: 'none', stroke: COL[p.fam], 'stroke-width': 1.5, opacity: 0.55, 'stroke-linejoin': 'round' }, L.links);
    svg('circle', { cx: p.x, cy: p.y, r: radius(p) + 4, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.6 }, L.hl);
  }
  function nearest(mx, my) {
    var best = -1, bd = 26 * 26;
    P.forEach(function (p, i) {
      if (!p.vis || alpha(p) < 0.5) return;
      var d = (p.x - mx) * (p.x - mx) + (p.y - my) * (p.y - my);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function pointer(e) {
    var r = chart.getBoundingClientRect(), i = nearest(e.clientX - r.left, e.clientY - r.top);
    if (i !== st.hot) { st.hot = i; hot(); if (i >= 0) tip(e, i); }
    if (i < 0) untip(); else place(e);
  }
  function leave() { st.hot = -1; hot(); untip(); }
  function keys(e) {
    var list = order.filter(function (i) { return P[i].vis && alpha(P[i]) >= 0.5; }).sort(function (a, b) {
      var A = P[a], B = P[b];
      return (A.cost == null) - (B.cost == null) || (A.cost || A.col) - (B.cost || B.col) || A.score - B.score;
    });
    var j = list.indexOf(st.hot);
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') j = (j + 1) % list.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') j = j <= 0 ? list.length - 1 : j - 1;
    else if (e.key === 'Escape') { leave(); return; }
    else return;
    e.preventDefault();
    st.hot = list[j]; hot();
    var r = chart.getBoundingClientRect(), p = P[st.hot];
    tip({ clientX: r.left + p.x, clientY: r.top + p.y }, st.hot);
  }

  // ---- the two views and the families
  function go(all) {
    st.all = all;
    modeBtns.forEach(function (b) { b.setAttribute('aria-pressed', all ? 'true' : 'false'); });
    leave();
    cancelAnimationFrame(st.anim); clearTimeout(st.end);
    var k0 = st.k, k1 = all ? 1 : 0, t0 = null;
    function done() { cancelAnimationFrame(st.anim); st.k = k1; render(); }
    if (PV.reduce || root.hidden) { done(); return; }
    function frame(now) {
      if (t0 == null) t0 = now;
      var t = Math.min(1, (now - t0) / 420), e = t * t * (3 - 2 * t);
      st.k = t >= 1 ? k1 : k0 + (k1 - k0) * e;
      render();
      if (t < 1) st.anim = requestAnimationFrame(frame);
    }
    st.anim = requestAnimationFrame(frame);
    st.end = setTimeout(function () { if (st.k !== k1) done(); }, 700);  // frames paused in a background tab
  }
  function family(id) {
    var on = FAM.filter(function (f) { return !st.off[f]; });
    if (!st.off[id] && on.length === 1) return;  // one family stays
    st.off[id] = !st.off[id];
    famBtns.forEach(function (b) { b.setAttribute('aria-pressed', st.off[b.getAttribute('data-fam')] ? 'false' : 'true'); });
    leave(); render();
  }

  function build() {
    built = true;
    var bar = el('div', { 'class': 'cost-bar' }, root);
    var sw = el('div', { 'class': 'switch small', role: 'group', 'aria-label': 'Points shown' }, bar);
    var mb = el('button', { type: 'button', 'class': 'mono', title: 'Adds the VLMs run on the first 500 images only, without and with reasoning (no cost reported)',
      'aria-pressed': st.all ? 'true' : 'false' }, sw, 'More configurations');
    mb.addEventListener('click', function () { go(!st.all); });
    modeBtns.push(mb);
    var lg = el('div', { 'class': 'cost-legend', role: 'group', 'aria-label': 'Model families' }, bar);
    C.families.forEach(function (f) {
      var b = el('span', { 'class': 'cost-fam', 'data-fam': f.id }, lg);
      var s = svg('svg', { viewBox: '-8 -8 16 16', 'aria-hidden': 'true' }, b);
      mark(s, f.id, 0, 0, false);
      el('span', {}, b, f.label);
      famBtns.push(b);
    });
    var panel = el('div', { 'class': 'panel cost-panel' }, root);
    el('p', { 'class': 'cost-claim' }, panel, C.claim);
    wrap = el('div', { 'class': 'cost-wrap' }, panel);
    chart = svg('svg', { id: 'cost-chart', tabindex: '0', role: 'img',
      'aria-label': 'GeoScore on OSV-5K against the inference cost of 5,000 images; arrow keys step through the points' }, wrap);
    ['axes', 'links', 'pts', 'lab', 'hl'].forEach(function (k) { L[k] = svg('g', {}, chart); });
    L.hit = svg('rect', { x: 0, y: 0, fill: 'transparent' }, chart);
    L.hit.addEventListener('pointermove', pointer);
    L.hit.addEventListener('pointerdown', pointer);
    L.hit.addEventListener('pointerleave', leave);
    chart.addEventListener('keydown', keys);
    chart.addEventListener('blur', leave);
    if (window.ResizeObserver) new ResizeObserver(function () { if (wrap.clientWidth && wrap.clientWidth !== st.w) render(); }).observe(wrap);
    else window.addEventListener('resize', render);
  }

  PV.onShow.cost = function () { if (!built) build(); render(); };
})();
