/* Animated illustrations for the page, drawn on <canvas>.
   Hand-written, no library, no network request.

   Usage: any element with data-scene="NAME" gets a canvas that fills it
   (whatever the element contained before is the fallback shown without
   JavaScript). Scene names are listed at the bottom of this file.
   With "reduce motion" set in the system, each scene shows one still frame. */

(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var RAD = Math.PI / 180;
  var PIN = '255,193,94';

  /* ---------- small helpers ---------- */

  function rng(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function white(a) { return 'rgba(255,255,255,' + a.toFixed(3) + ')'; }
  function pin(a) { return 'rgba(' + PIN + ',' + a.toFixed(3) + ')'; }

  /* ---------- a very rough world: continents as coarse polygons ----------
     Each entry: [component, [lon, lat, lon, lat, ...]].
     Components: 0 Americas, 1 Europe, 2 Africa, 3 Asia, 4 Oceania.
     Drawn by hand, only good enough for a cloud of points to read as the Earth. */

  var LAND = [
    [0, [-166,68, -140,70, -110,72, -85,70, -78,62, -64,60, -56,52, -66,45, -75,38, -81,31, -81,25, -90,29, -97,26, -97,20, -88,21, -87,16, -83,10, -78,8, -85,12, -95,16, -105,20, -110,24, -117,32, -124,40, -124,48, -135,58, -150,60, -165,60]],
    [0, [-45,60, -22,70, -20,80, -40,83, -60,80, -55,70]],
    [0, [-78,8, -72,12, -62,10, -52,5, -50,0, -35,-6, -39,-15, -48,-26, -57,-37, -65,-42, -68,-52, -72,-52, -74,-42, -71,-30, -70,-18, -76,-14, -81,-5, -80,1]],
    [1, [-9,37, -9,43, -1,44, -4,48, 2,51, 8,54, 8,57, 5,59, 6,62, 14,68, 25,71, 40,67, 60,68, 60,55, 50,46, 40,47, 30,46, 28,41, 23,37, 20,40, 14,41, 16,38, 12,44, 7,44, 3,42, 0,39, -5,36]],
    [1, [-5,50, 1,51, -2,56, -6,58, -5,54]],
    [2, [-17,15, -16,22, -10,29, -6,35, 10,37, 11,33, 20,32, 32,31, 35,24, 38,18, 43,12, 51,12, 48,5, 41,-2, 39,-10, 40,-16, 35,-24, 32,-29, 26,-34, 19,-34, 15,-27, 12,-17, 13,-8, 9,-1, 9,4, 4,6, -4,5, -8,4, -13,8]],
    [2, [44,-25, 47,-25, 50,-15, 48,-13, 44,-17]],
    [3, [60,55, 60,68, 75,72, 100,77, 130,72, 160,70, 180,68, 178,62, 163,60, 157,52, 142,54, 135,44, 129,41, 127,35, 122,37, 121,31, 118,24, 110,21, 108,16, 109,11, 105,9, 100,13, 99,8, 103,2, 98,8, 97,17, 92,22, 87,21, 80,15, 78,8, 73,16, 72,21, 67,25, 57,26, 52,28, 48,30, 51,24, 56,25, 59,22, 52,16, 44,12, 42,17, 36,27, 35,36, 28,37, 28,41, 40,42, 50,46]],
    [3, [130,32, 136,34, 141,37, 142,44, 140,42, 137,37, 131,34]],
    [3, [95,5, 105,-5, 106,-6, 98,2]],
    [3, [109,1, 117,6, 118,1, 116,-4, 110,-3]],
    [3, [120,14, 124,13, 126,7, 122,7, 121,18]],
    [4, [131,-1, 141,-3, 150,-6, 147,-10, 138,-8, 132,-4]],
    [4, [114,-22, 122,-17, 130,-12, 136,-12, 137,-16, 142,-11, 146,-19, 153,-27, 150,-37, 144,-38, 138,-35, 131,-32, 124,-33, 115,-34]],
    [4, [173,-35, 178,-38, 175,-41, 171,-44, 167,-46, 170,-42, 173,-41]]
  ];

  function inside(lon, lat, p) {
    var c = false;
    for (var i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      var xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  // n points spread evenly over the land (equal-area sampling of the sphere).
  function sampleLand(n, seed) {
    var r = rng(seed), out = [];
    while (out.length < n) {
      var lon = r() * 360 - 180;
      var lat = Math.asin(r() * 1.85 - 0.87) / RAD;
      for (var k = 0; k < LAND.length; k++) {
        if (inside(lon, lat, LAND[k][1])) {
          out.push({ lon: lon, lat: lat, c: LAND[k][0], k: r() });
          break;
        }
      }
    }
    return out;
  }

  // Unit vector of a lon/lat point (degrees). z points to the viewer at lon 0.
  function vec(lon, lat) {
    var l = lon * RAD, p = lat * RAD, cp = Math.cos(p);
    return [cp * Math.sin(l), Math.sin(p), cp * Math.cos(l)];
  }
  // Turn a vector around the polar axis (rot), then tip the north pole toward the viewer (tilt).
  function turn(v, rot, tilt, out) {
    var cr = Math.cos(rot), sr = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);
    var x = v[0] * cr + v[2] * sr, z = -v[0] * sr + v[2] * cr, y = v[1];
    out[0] = x; out[1] = y * ct - z * st; out[2] = y * st + z * ct;
    return out;
  }
  function slerp(a, b, q) {
    var d = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1), w = Math.acos(d);
    if (w < 1e-4) return [b[0], b[1], b[2]];
    var s = Math.sin(w), ka = Math.sin((1 - q) * w) / s, kb = Math.sin(q * w) / s;
    return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
  }

  /* ---------- tiny "photos": a square with a sky and a ground ---------- */

  var GROUND = [
    ['#e8eef0', '#b9c7cc'],              // polar
    ['#5f9c72', '#3f7d5e', '#86b57a'],   // temperate
    ['#d9c088', '#c79f63', '#a9b06d'],   // arid
    ['#3d9a66', '#2c8358', '#6dbb78']    // tropical
  ];
  var SKY = ['#bcd9ea', '#d7e6ee', '#f0d9b0', '#9fc4e0'];

  /* ---------- real photos, when there are some ----------
     img/photos.js (loaded before this file) describes a sheet of small photos
     and where each one was taken. With it, the header uses those photos and
     their true positions; without it, it falls back on drawn tiles spread
     over the rough continents above. */

  var ATLAS = window.PHOTO_ATLAS || null, sheet = null;
  if (ATLAS) { sheet = new Image(); sheet.src = ATLAS.src; }

  // Which of the five components a place belongs to: the polygon it is in,
  // or else the one with the nearest corner.
  function continentOf(lon, lat) {
    var best = 0, bd = 1e9, k, i, p, dx, dy, d, c = Math.cos(lat * RAD);
    for (k = 0; k < LAND.length; k++) if (inside(lon, lat, LAND[k][1])) return LAND[k][0];
    for (k = 0; k < LAND.length; k++) {
      p = LAND[k][1];
      for (i = 0; i < p.length; i += 2) {
        dx = (p[i] - lon) * c; dy = p[i + 1] - lat; d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = LAND[k][0]; }
      }
    }
    return best;
  }
  function worldPoints(n, seed) {
    if (!ATLAS) return sampleLand(n, seed);
    return ATLAS.pts.slice(0, n).map(function (q, i) {
      return { lon: q[0], lat: q[1], c: continentOf(q[0], q[1]), k: (i * 0.6180339) % 1, photo: i };
    });
  }
  function tileSize(w) { return ATLAS ? (w < 420 ? 7 : 9) : (w < 420 ? 4 : 5); }

  function dress(pts, seed) {
    var r = rng(seed);
    pts.forEach(function (p) {
      var a = Math.abs(p.lat), band = a > 58 ? 0 : a > 34 ? 1 : a > 14 ? 2 : 3;
      p.sky = SKY[(r() * SKY.length) | 0];
      p.ground = GROUND[band][(r() * GROUND[band].length) | 0];
      p.v = vec(p.lon, p.lat);
    });
    return pts;
  }
  function tile(ctx, x, y, s, p, alpha) {
    ctx.globalAlpha = alpha;
    if (p.photo !== undefined && sheet.complete && sheet.naturalWidth) {
      var ts = ATLAS.tile;
      ctx.drawImage(sheet, (p.photo % ATLAS.cols) * ts, Math.floor(p.photo / ATLAS.cols) * ts, ts, ts, x - s / 2, y - s / 2, s, s);
      return;
    }
    ctx.fillStyle = p.sky;
    ctx.fillRect(x - s / 2, y - s / 2, s, s * 0.45);
    ctx.fillStyle = p.ground;
    ctx.fillRect(x - s / 2, y - s / 2 + s * 0.45, s, s * 0.55);
  }
  function outline(ctx, cx, cy, R, a) {
    if (a <= 0.005) return;
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU);
    ctx.fillStyle = white(0.045 * a); ctx.fill();
    ctx.strokeStyle = white(0.38 * a); ctx.lineWidth = 1; ctx.stroke();
  }

  // The globe does not spin all the way round (half the Earth is ocean):
  // it swings slowly between the Americas and Asia.
  function sway(t) { return -15 * RAD + 1.45 * Math.sin(t * 0.13 + 0.6); }

  var scenes = {};
  var tmp = [0, 0, 0];

  /* =====================================================================
     HEADER. All the photos start on one rolled-up sheet (a "Swiss roll"),
     in which the five continents are wrapped around each other. The roll
     comes apart into five separate linked clusters, each still bent out of
     shape; the clusters are then carried onto a sphere, where they assemble
     into the Earth.
     ===================================================================== */

  scenes['hero-latent'] = function () {
    var pts = dress(worldPoints(1000, 11), 3), N = pts.length;
    var r = rng(21);
    // where each cluster sits in the canvas (not a map layout on purpose)
    var centers = [[0.79, 0.37], [0.50, 0.17], [0.60, 0.78], [0.21, 0.40], [0.30, 0.86]];
    var order = [1, 0, 2, 3, 4];             // order in which clusters leave
    var groups = [[], [], [], [], []];
    pts.forEach(function (p, i) { groups[p.c].push(i); });

    groups.forEach(function (g, c) {
      var mx = 0, my = 0;
      g.forEach(function (i) { mx += pts[i].lon * Math.cos(pts[i].lat * RAD); my += pts[i].lat; });
      mx /= g.length; my /= g.length;
      var rms = 0;
      g.forEach(function (i) {
        var p = pts[i];
        p.u = p.lon * Math.cos(p.lat * RAD) - mx; p.w = p.lat - my;
        rms += p.u * p.u + p.w * p.w;
      });
      rms = Math.sqrt(rms / g.length);
      var th = r() * TAU, a1 = r() * TAU, a2 = r() * TAU, size = Math.sqrt(g.length / N);
      var radii = g.map(function (i) { return Math.hypot(pts[i].u, pts[i].w) / rms; }).sort(function (a, b) { return a - b; });
      var lim = radii[Math.floor(radii.length * 0.9)] || 1.9;
      g.forEach(function (i) {
        var p = pts[i], u = p.u / rms, w = p.w / rms;
        var far = Math.hypot(u, w);
        if (far > lim) { u *= lim / far; w *= lim / far; }   // remote islands stay with their cluster
        var x = u * Math.cos(th) - w * Math.sin(th), y = u * Math.sin(th) + w * Math.cos(th);
        p.lu = (x + 0.24 * Math.sin(1.9 * y + a1)) * size;
        p.lw = (y + 0.24 * Math.sin(1.6 * x + a2)) * size;
      });
      // place on the roll: how far along its own stretch a photo is, and how far across
      g.slice().sort(function (a, b) { return pts[a].lu - pts[b].lu; }).forEach(function (i, n) {
        pts[i].along = (n + 0.5) / g.length;
        pts[i].across = clamp(pts[i].lw / (size * lim), -1, 1);
      });
    });
    // the five continents follow each other along the roll, from the core outwards
    var start = 0;
    [1, 4, 2, 0, 3].forEach(function (c) {
      groups[c].forEach(function (i) { pts[i].roll = start + pts[i].along * groups[c].length / N; });
      start += groups[c].length / N;
    });
    var TURN0 = 1.5 * Math.PI, TURN1 = 4.5 * Math.PI;   // the roll makes one turn and a half

    // links: every photo to its two nearest neighbours inside its cluster
    var edges = [];
    groups.forEach(function (g) {
      g.forEach(function (i) {
        var b1 = -1, b2 = -1, d1 = 1e9, d2 = 1e9;
        g.forEach(function (j) {
          if (j === i) return;
          var dx = pts[i].lu - pts[j].lu, dy = pts[i].lw - pts[j].lw, d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = j; } else if (d < d2) { d2 = d; b2 = j; }
        });
        if (b1 >= 0) edges.push(i, b1);
        if (b2 >= 0) edges.push(i, b2);
      });
    });

    var X = new Float32Array(N), Y = new Float32Array(N), A = new Float32Array(N);
    var T = 33.5;

    return {
      still: 20,
      draw: function (ctx, w, h, t) {
        var tt = (t + 0.5) % T;
        // g: 0 rolled up, 1 five clusters.  m: 0 clusters, 1 globe.
        var g = tt < 5 ? 0 : tt < 9 ? (tt - 5) / 4 : tt < 30.5 ? 1 : 1 - (tt - 30.5) / 3;
        var m = tt < 11 ? 0 : tt < 15.5 ? (tt - 11) / 4.5 : tt < 26.5 ? 1 : tt < 30.5 ? 1 - (tt - 26.5) / 4 : 0;
        var cx = w * 0.5, cy = h * 0.5, R = Math.min(w, h) * 0.44, Rt = Math.min(w, h) * 0.42, spin = t * 0.3;
        var S = 0.27 * Math.min(h, w * 0.55), rot = sway(t), s = tileSize(w);

        outline(ctx, cx, cy, R, ease(m * 1.3 - 0.3));

        for (var i = 0; i < N; i++) {
          var p = pts[i], q = ease(m * 1.5 - order[p.c] * 0.125);
          turn(p.v, rot, 0.36, tmp);
          var lx = centers[p.c][0] * w + p.lu * S + Math.sin(t * 0.7 + p.k * TAU) * 1.5;
          var ly = centers[p.c][1] * h + p.lw * S + Math.cos(t * 0.6 + p.k * TAU) * 1.5;
          var u = ease(g * 1.4 - order[p.c] * 0.1);
          var near = 0.95;
          if (u < 1) {
            // on the roll, seen from above at an angle and turning slowly
            var turnAt = Math.sqrt(TURN0 * TURN0 + p.roll * (TURN1 * TURN1 - TURN0 * TURN0));
            var rx = turnAt / TURN1 * Math.cos(turnAt + spin), rz = turnAt / TURN1 * Math.sin(turnAt + spin), ry = p.across * 0.42;
            lx = lerp(cx + Rt * rx, lx, u);
            ly = lerp(cy - Rt * (ry * 0.62 - rz * 0.78), ly, u);
            near = lerp(clamp(0.62 + 0.4 * (ry * 0.78 + rz * 0.62), 0.25, 0.95), 0.95, u);
          }
          X[i] = lerp(lx, cx + R * tmp[0], q);
          Y[i] = lerp(ly, cy - R * tmp[1], q);
          A[i] = lerp(near, clamp(tmp[2] * 5 + 0.5, 0.07, 0.95), q);
        }

        var ea = (1 - ease(m * 1.6)) * lerp(0.28, 0.5, ease(g));
        if (ea > 0.01) {
          ctx.globalAlpha = 1; ctx.strokeStyle = white(ea); ctx.lineWidth = 0.8;
          ctx.beginPath();
          var reach = lerp(24, 400, ease(g));   // on the roll, only links between close photos
          for (var e = 0; e < edges.length; e += 2) {
            var ax = X[edges[e]], ay = Y[edges[e]], bx = X[edges[e + 1]], by = Y[edges[e + 1]];
            if (Math.abs(ax - bx) + Math.abs(ay - by) < reach) { ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
          }
          ctx.stroke();
        }
        for (i = 0; i < N; i++) tile(ctx, X[i], Y[i], s, pts[i], A[i]);
        ctx.globalAlpha = 1;
      }
    };
  };

  /* ---------- small drawn "photos" used by the geolocation card ----------
     kind: 0 mountains, 1 city, 2 seaside */

  function picture(ctx, k, x, y, pw, ph) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, pw, ph); ctx.clip();
    if (k === 0) {
      ctx.fillStyle = '#bcd9ea'; ctx.fillRect(x, y, pw, ph);
      ctx.fillStyle = '#5f7f8a';
      ctx.beginPath(); ctx.moveTo(x - 2, y + ph); ctx.lineTo(x + pw * 0.3, y + ph * 0.28); ctx.lineTo(x + pw * 0.52, y + ph * 0.7);
      ctx.lineTo(x + pw * 0.72, y + ph * 0.4); ctx.lineTo(x + pw + 2, y + ph); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(x + pw * 0.3, y + ph * 0.28); ctx.lineTo(x + pw * 0.22, y + ph * 0.48); ctx.lineTo(x + pw * 0.31, y + ph * 0.43); ctx.lineTo(x + pw * 0.37, y + ph * 0.42); ctx.fill();
      ctx.fillStyle = '#3f7d5e'; ctx.fillRect(x, y + ph * 0.8, pw, ph * 0.2);
    } else if (k === 1) {
      ctx.fillStyle = '#9fc4e0'; ctx.fillRect(x, y, pw, ph);
      ctx.fillStyle = '#44566a'; ctx.fillRect(x + pw * 0.1, y + ph * 0.35, pw * 0.2, ph); ctx.fillRect(x + pw * 0.6, y + ph * 0.22, pw * 0.18, ph);
      ctx.fillStyle = '#5b6f84'; ctx.fillRect(x + pw * 0.33, y + ph * 0.5, pw * 0.24, ph); ctx.fillRect(x + pw * 0.8, y + ph * 0.55, pw * 0.2, ph);
      ctx.fillStyle = '#6e7b85'; ctx.fillRect(x, y + ph * 0.88, pw, ph * 0.12);
    } else {
      ctx.fillStyle = '#bcd9ea'; ctx.fillRect(x, y, pw, ph);
      ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(x + pw * 0.78, y + ph * 0.24, ph * 0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2f7fa8'; ctx.fillRect(x, y + ph * 0.46, pw, ph * 0.54);
      ctx.fillStyle = '#5aa3c4'; ctx.fillRect(x, y + ph * 0.46, pw, ph * 0.06);
      ctx.fillStyle = '#e6d3a1';
      ctx.beginPath(); ctx.moveTo(x, y + ph * 0.6); ctx.quadraticCurveTo(x + pw * 0.45, y + ph * 0.68, x + pw * 0.62, y + ph); ctx.lineTo(x, y + ph); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = white(0.9); ctx.lineWidth = 1.5; ctx.strokeRect(x, y, pw, ph);
  }

  /* ---------- a small globe made of dots, for the geolocation card ---------- */

  function smallGlobe(ctx, pts, cx, cy, R, rot, tilt, a) {
    outline(ctx, cx, cy, R, 1);
    ctx.fillStyle = '#fff';
    for (var i = 0; i < pts.length; i++) {
      turn(pts[i].v, rot, tilt, tmp);
      if (tmp[2] < -0.1) continue;
      ctx.globalAlpha = clamp(tmp[2] * 4 + 0.4, 0.08, 1) * a;
      ctx.fillRect(cx + R * tmp[0] - 0.8, cy - R * tmp[1] - 0.8, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }

  /* =====================================================================
     VISUAL GEOLOCATION. A photo, and where it could have been taken:
     a seaside photo fits every coast, a mountain photo fits the mountain
     ranges, a street in a city can be placed almost exactly.
     ===================================================================== */

  scenes['geo-dist'] = function () {
    var pts = dress(sampleLand(420, 4), 1);
    var rot = -12 * RAD, tilt = 0.25, M = 190, T = 7;

    function isLand(lon, lat) {
      for (var k = 0; k < LAND.length; k++) if (inside(lon, lat, LAND[k][1])) return true;
      return false;
    }
    // the coast: points along the polygon edges that have land on one side only
    var coast = [];
    LAND.forEach(function (entry) {
      var p = entry[1];
      for (var i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        var dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], len = Math.hypot(dx, dy), steps = Math.max(1, Math.round(len / 2));
        for (var s = 0; s < steps; s++) {
          var lon = p[j] + dx * s / steps, lat = p[j + 1] + dy * s / steps;
          var nx = -dy / len * 1.2, ny = dx / len * 1.2;
          if (isLand(lon + nx, lat + ny) !== isLand(lon - nx, lat - ny)) coast.push([lon, lat]);
        }
      }
    });
    // mountain ranges on the visible side: [lon, lat, spread in lon, spread in lat, weight]
    var ranges = [[10, 46.5, 3.5, 1, 3], [0, 42.6, 2, 0.6, 1.5], [-4, 32, 4, 1.2, 2], [44, 42.5, 3, 0.7, 2],
                  [24, 47, 2.5, 1.2, 1.5], [12, 63, 2, 4, 2], [13, 42.5, 1, 2, 1], [38.5, 9.5, 2, 3, 2],
                  [50, 32, 3, 2.5, 2], [29, -29.5, 1.2, 2, 1], [34, 37.5, 4, 0.8, 1.5], [19, 43.5, 1.5, 1.5, 1],
                  [59.5, 58, 0.8, 5, 1.5], [6, 23, 1.2, 1, 0.5]];
    var total = ranges.reduce(function (s, m) { return s + m[4]; }, 0);
    var kinds = [2, 0, 1];   // seaside, mountains, city

    function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r() * 0.999)) * Math.cos(TAU * r()); }
    function targets(kind, r) {
      var out = [], guard = 0;
      while (out.length < M && guard++ < 20000) {
        var lon, lat;
        if (kind === 2) {
          var c = coast[(r() * coast.length) | 0];
          lon = c[0] + gauss(r) * 0.5; lat = c[1] + gauss(r) * 0.5;
        } else if (kind === 0) {
          var pick = r() * total, m = 0;
          while (m < ranges.length - 1 && pick > ranges[m][4]) { pick -= ranges[m][4]; m++; }
          lon = ranges[m][0] + gauss(r) * ranges[m][2]; lat = ranges[m][1] + gauss(r) * ranges[m][3];
        } else {
          lon = 2.35 + gauss(r) * 0.7; lat = 48.85 + gauss(r) * 0.5;
        }
        var v = turn(vec(lon, lat), rot, tilt, [0, 0, 0]);
        if (v[2] > 0.12) out.push(v);
      }
      return out;
    }
    var sets = kinds.map(function (k, i) { return targets(k, rng(40 + i)); });
    // every guess starts anywhere on the visible half of the Earth
    var r0 = rng(77), starts = [];
    for (var i = 0; i < M; i++) {
      var z = r0(), a = r0() * TAU, s = Math.sqrt(1 - z * z);
      starts.push([s * Math.cos(a), s * Math.sin(a), z]);
    }
    var P = new Float32Array(M * 2);

    return {
      still: 4.6,
      draw: function (ctx, w, h, t) {
        var n = Math.floor(t / T), tc = t - n * T, i = n % kinds.length, set = sets[i];
        var ph = h * 0.5, pw = ph * 1.3, x = w * 0.27 - pw / 2, y = h / 2 - ph / 2;
        var cx = w * 0.7, cy = h / 2, R = Math.min(w * 0.22, h * 0.42);
        var fade = clamp(tc / 0.5, 0, 1) * clamp((T - tc) / 0.6, 0, 1);
        var q = ease((tc - 0.9) / 2.8);

        smallGlobe(ctx, pts, cx, cy, R, rot, tilt, 0.4);
        ctx.globalAlpha = fade; picture(ctx, kinds[i], x, y, pw, ph); ctx.globalAlpha = 1;
        ctx.setLineDash([2, 4]); ctx.strokeStyle = white(0.4 * fade); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x + pw + 6, cy); ctx.lineTo(cx - R - 6, cy); ctx.stroke(); ctx.setLineDash([]);

        for (var m = 0; m < set.length; m++) {
          var v = slerp(starts[m], set[m], q);
          P[m * 2] = cx + R * v[0]; P[m * 2 + 1] = cy - R * v[1];
        }
        // a soft glow where guesses pile up, then the guesses themselves
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = pin(0.07 * fade * (0.4 + 0.6 * q));
        for (m = 0; m < set.length; m++) { ctx.beginPath(); ctx.arc(P[m * 2], P[m * 2 + 1], 4, 0, TAU); ctx.fill(); }
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = pin(0.9 * fade);
        for (m = 0; m < set.length; m++) { ctx.beginPath(); ctx.arc(P[m * 2], P[m * 2 + 1], 1.2, 0, TAU); ctx.fill(); }
      }
    };
  };

  /* =====================================================================
     GEOMETRY AND TOPOLOGY OF REPRESENTATIONS. Persistent homology on a
     closed surface that looks neither like a sphere nor like a tube: the skin
     of a thick-walled hollow pot (a ball pushed deep into itself), with three
     lobes that turn with height, bent and tipped over.
     First only the points. Balls grow, links appear, and the barcode is drawn
     (H0, H1, H2). Then the scale where the long H2 bar lives is selected, and
     the shape is inflated: it was a sphere all along.

     Vietoris-Rips filtration; the scale is the distance between two points.
     The H1 and H2 bars below were computed with Ripser on this exact cloud
     (340 points); H0 is computed here. Drawn: the ten longest of the 257 H1
     bars and the three longest of the 18 H2 bars. The long H2 bar is the
     inside of the pot's wall; the shorter ones are parts of that wall cut off
     for a moment while it fills up.
     ===================================================================== */

  scenes['topo-persist'] = function () {
    var N = 340, EMAX = 0.68, ESEL = 0.305, T = 18.5;
    var H1 = [[0.158, 0.291], [0.164, 0.277], [0.172, 0.268], [0.161, 0.252], [0.181, 0.27],
              [0.192, 0.281], [0.183, 0.268], [0.186, 0.271], [0.189, 0.268], [0.189, 0.268]];
    var H2 = [[0.294, 0.571], [0.452, 0.533], [0.486, 0.555]];

    var base = [], i, j;
    for (i = 0; i < N; i++) {
      var y0 = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y0 * y0), a = i * 2.39996;
      base.push([r * Math.cos(a), y0, r * Math.sin(a)]);
    }
    // the pot: outside wall, rim, inside wall. Each part gets a share of the
    // points equal to its share of the area, so the cloud is evenly dense.
    var MOUTH = 60 * RAD, INNER = 0.42, cm = Math.cos(MOUTH), sm = Math.sin(MOUTH);
    var aOut = 2 * Math.PI * (1 + cm), aRim = Math.PI * sm * (1 - INNER * INNER), aIn = 2 * Math.PI * INNER * INNER * (1 + cm);
    var f1 = aOut / (aOut + aRim + aIn), f2 = (aOut + aRim) / (aOut + aRim + aIn);
    var round = base, bumpy = base.map(function (v, n) {
      var around = n * 2.39996, u = (v[1] + 1) / 2;   // u: 0 at the bottom of the pot, 1 deep inside it
      var y, rad, r;
      if (u < f1) {
        y = -1 + (u / f1) * (1 + cm); rad = Math.sqrt(Math.max(0, 1 - y * y));
      } else if (u < f2) {
        r = Math.sqrt(1 - (u - f1) / (f2 - f1) * (1 - INNER * INNER)); y = r * cm; rad = r * sm;
      } else {
        y = INNER * (cm - (u - f2) / (1 - f2) * (1 + cm)); rad = Math.sqrt(Math.max(0, INNER * INNER - y * y));
      }
      var m = 1 + 0.24 * Math.cos(3 * around + 2.6 * y);          // three lobes, turning with height
      var x = rad * Math.cos(around) * m + 0.22 * y * y, z = rad * Math.sin(around) * m;   // and a bend
      var ct = Math.cos(0.55), st = Math.sin(0.55);               // tipped towards the viewer
      return [0.8 * x, 0.8 * (y * ct - z * st), 0.8 * (y * st + z * ct)];
    });

    var pairs = [];
    for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
      var dist = Math.hypot(bumpy[i][0] - bumpy[j][0], bumpy[i][1] - bumpy[j][1], bumpy[i][2] - bumpy[j][2]);
      if (dist <= EMAX) pairs.push([i, j, dist]);   // longer pairs never show
    }
    pairs.sort(function (p, q) { return p[2] - q[2]; });
    // H0: one bar per point, ended when two components merge
    var parent = base.map(function (_, n) { return n; }), deaths = [];
    function find(n) { while (parent[n] !== n) n = parent[n] = parent[parent[n]]; return n; }
    pairs.forEach(function (p) {
      var u = find(p[0]), v = find(p[1]);
      if (u !== v) { parent[u] = v; deaths.push(p[2]); }
    });
    var H0 = [Infinity];
    for (i = deaths.length - 1; i >= 0; i -= 31) H0.push(deaths[i]);   // one bar in thirty-one, longest first

    var X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);

    return {
      still: 15,
      draw: function (ctx, w, h, t) {
        var tc = t % T, eps, seen, sel = 0;
        if (tc < 1.6) eps = seen = 0;
        else if (tc < 8.6) eps = seen = EMAX * (tc - 1.6) / 7;
        else if (tc < 9.4) eps = seen = EMAX;
        else { seen = EMAX; sel = ease((tc - 9.4) / 1.3); eps = lerp(EMAX, ESEL, sel); }
        var bumpiness = 1 - ease((tc - 11) / 2.8);
        var fade = clamp(tc / 0.5, 0, 1) * clamp((T - tc) / 0.9, 0, 1);

        var cx = w * 0.29, cy = h * 0.5, R = Math.min(h * 0.37, w * 0.14);
        var ang = t * 0.35, ca = Math.cos(ang), sa = Math.sin(ang), ct = Math.cos(0.4), st = Math.sin(0.4);
        for (var n = 0; n < N; n++) {
          var x = lerp(round[n][0], bumpy[n][0], bumpiness), y = lerp(round[n][1], bumpy[n][1], bumpiness), z = lerp(round[n][2], bumpy[n][2], bumpiness);
          var x2 = x * ca + z * sa, z2 = -x * sa + z * ca;
          X[n] = cx + R * x2; Y[n] = cy - R * (y * ct - z2 * st); Z[n] = y * st + z2 * ct;
        }
        ctx.globalAlpha = fade;

        // balls
        var ball = 0.02 * (1 - sel) * clamp(1.2 - eps, 0.25, 1);
        if (eps > 0 && ball > 0.003) {
          ctx.fillStyle = white(ball);
          for (n = 0; n < N; n++) { ctx.beginPath(); ctx.arc(X[n], Y[n], eps / 2 * R, 0, TAU); ctx.fill(); }
        }
        // links: all pairs closer than the current scale, far side dimmer
        var K = 0;
        while (K < pairs.length && pairs[K][2] <= eps) K++;
        if (K) {
          var la = clamp(0.45 * 800 / Math.max(K, 800), 0.05, 0.45);
          if (K > 3000) K = 3000;   // beyond this the picture is a solid blob anyway
          for (var side = 0; side < 2; side++) {
            ctx.strokeStyle = white(side ? la : la * 0.4); ctx.lineWidth = 0.8;
            ctx.beginPath();
            for (var k = 0; k < K; k++) {
              var p = pairs[k];
              if ((Z[p[0]] + Z[p[1]] > 0) === (side === 1)) { ctx.moveTo(X[p[0]], Y[p[0]]); ctx.lineTo(X[p[1]], Y[p[1]]); }
            }
            ctx.stroke();
          }
        }
        for (n = 0; n < N; n++) {
          ctx.beginPath(); ctx.arc(X[n], Y[n], 1.2, 0, TAU);
          ctx.fillStyle = white(clamp(0.55 + 0.45 * Z[n], 0.2, 1)); ctx.fill();
        }

        // barcode
        var x0 = w * 0.62, len = w * 0.32, top = h * 0.13, rows = H0.length + H1.length + H2.length + 4, gap = h * 0.74 / rows;
        var dim = 1 - 0.6 * sel, row = 0;
        function bar(b, d, style, lw) {
          var yy = top + row * gap; row++;
          if (seen <= b) return;
          ctx.strokeStyle = style; ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(x0 + len * b / EMAX, yy); ctx.lineTo(x0 + len * Math.min(d, seen) / EMAX + 0.5, yy); ctx.stroke();
        }
        function label(text, from, to) {
          ctx.fillStyle = white(0.6); ctx.fillText(text, x0 - 7, top + (from + to - 1) / 2 * gap);
        }
        ctx.font = '600 10px -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.strokeStyle = white(0.25); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0, top - 6); ctx.lineTo(x0, top + rows * gap); ctx.stroke();

        label('H₀', 0, H0.length);
        H0.forEach(function (d) { bar(0, d, white(0.75 * dim), 1.5); });
        row += 2;
        label('H₁', row, row + H1.length);
        H1.forEach(function (b) { bar(b[0], b[1], 'rgba(143,208,230,' + (0.9 * dim).toFixed(3) + ')', 1.5); });
        row += 2;
        label('H₂', row, row + H2.length);
        H2.forEach(function (b, n) { bar(b[0], b[1], pin(n ? 0.75 * dim : 1), n ? 1.5 : 2.5 + sel); });

        // the current scale
        var xm = x0 + len * eps / EMAX;
        ctx.setLineDash(sel > 0.5 ? [] : [2, 3]);
        ctx.strokeStyle = sel > 0 ? pin(0.35 + 0.55 * sel) : white(0.4); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(xm, top - 6); ctx.lineTo(xm, top + rows * gap); ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
    };
  };

  /* ---------- mounting and the single animation loop ---------- */

  var items = [];
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var running = false, t0 = 0, frozen = null;

  function render(item, t) {
    if (!item.w || !item.h) return;
    item.ctx.clearRect(0, 0, item.w, item.h);
    item.scene.draw(item.ctx, item.w, item.h, t);
  }
  function frame(now) {
    if (!t0) t0 = now;
    var t = frozen !== null ? frozen : (now - t0) / 1000;
    for (var i = 0; i < items.length; i++) if (items[i].visible) render(items[i], t);
    window.requestAnimationFrame(frame);
  }
  function mount(host) {
    var make = scenes[host.getAttribute('data-scene')];
    if (!make || host.querySelector('canvas.illus')) return;
    var canvas = document.createElement('canvas');
    canvas.className = 'illus';
    canvas.setAttribute('aria-hidden', 'true');
    var item = { host: host, canvas: canvas, ctx: canvas.getContext('2d'), scene: make(), w: 0, h: 0, visible: true };
    if (!item.ctx) return;
    host.textContent = '';
    host.appendChild(canvas);
    function fit() {
      var box = host.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      item.w = box.width; item.h = box.height;
      canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr);
      item.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (still) render(item, item.scene.still);
    }
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(host); else window.addEventListener('resize', fit);
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (e) { item.visible = e[e.length - 1].isIntersecting; }).observe(host);
    }
    items.push(item);
    if (!still && !running) { running = true; window.requestAnimationFrame(frame); }
  }
  function start() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-scene]'), mount);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  // Scene names: hero-latent (header), geo-dist (visual geolocation),
  //              topo-persist (geometry and topology of representations).
  window.Illustrations = {
    names: Object.keys(scenes),
    mount: mount,
    // stops every mounted scene at time t (seconds), to look at one moment;
    // play() lets them run again
    renderAt: function (t) { frozen = t; items.forEach(function (item) { render(item, t); }); },
    play: function () { frozen = null; }
  };
})();
