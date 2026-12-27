/* Nagłówek "Powietrze nie jest puste" wyszyty nitkami (ścieg atłaskowy).
   Każda litera dostaje własny canvas: ściegi leżą w poprzek kreski i skręcają razem z nią,
   a każda nić ma cień, rdzeń i połysk. Tekst zostaje w DOM (przezroczysty), więc czytniki
   ekranu, tłumaczenia i animacja liter działają jak dotąd. */
(function () {
  'use strict';
  var h1 = document.querySelector('#hero-type h1.hero-title');
  if (!h1 || !document.fonts) return;

  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  // odległość każdego piksela litery od jej krawędzi (chamfer 3-4)
  function distance(inside, w, h) {
    var d = new Float32Array(w * h), x, y, i;
    for (i = 0; i < d.length; i++) d[i] = inside[i] ? 1e6 : 0;
    function relax(i, j, c) { if (d[j] + c < d[i]) d[i] = d[j] + c; }
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; relax(i, i - 1, 3); relax(i, i - w, 3); relax(i, i - w - 1, 4); relax(i, i - w + 1, 4);
    }
    for (y = h - 2; y > 0; y--) for (x = w - 2; x > 0; x--) {
      i = y * w + x; relax(i, i + 1, 3); relax(i, i + w, 3); relax(i, i + w + 1, 4); relax(i, i + w - 1, 4);
    }
    return d;
  }

  function blur(a, w, h, r) {
    var t = new Float32Array(a.length), x, y, s, i;
    for (y = 0; y < h; y++) for (s = 0, x = -r; x < w; x++) {
      if (x + r < w) s += a[y * w + x + r];
      if (x - r - 1 >= 0) s -= a[y * w + x - r - 1];
      if (x >= 0) t[y * w + x] = s;
    }
    for (x = 0; x < w; x++) for (s = 0, y = -r; y < h; y++) {
      if (y + r < h) s += t[(y + r) * w + x];
      if (y - r - 1 >= 0) s -= t[(y - r - 1) * w + x];
      if (y >= 0) { i = y * w + x; a[i] = s; }
    }
  }

  function shade(rgb, k) {
    return 'rgb(' + rgb.map(function (c) {
      return Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
    }).join(',') + ')';
  }

  function stitch(span, color, seed) {
    var old = span.querySelector('canvas');
    if (old) old.remove();
    var ch = span.textContent;
    var cs = getComputedStyle(span);
    var fs = parseFloat(cs.fontSize);
    var pad = Math.ceil(fs * 0.3);
    var cssW = span.offsetWidth + pad * 2, cssH = span.offsetHeight + pad * 2;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.ceil(cssW * dpr), h = Math.ceil(cssH * dpr);
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'left:' + -pad + 'px;top:' + -pad + 'px;width:' + w / dpr + 'px;height:' + h / dpr + 'px';
    var g = cv.getContext('2d', { willReadFrequently: true });
    g.scale(dpr, dpr);
    g.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var m = g.measureText(ch);
    var asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
    var pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
    var baseline = pad + pt + (span.offsetHeight - pt - pb - asc - desc) / 2 + asc;
    g.fillText(ch, pad + parseFloat(cs.paddingLeft), baseline);

    var px = g.getImageData(0, 0, w, h).data;
    var inside = new Uint8Array(w * h), i, x, y;
    for (i = 0; i < inside.length; i++) inside[i] = px[i * 4 + 3] > 110 ? 1 : 0;
    var dist = distance(inside, w, h);
    var soft = Float32Array.from(dist);
    blur(soft, w, h, Math.max(2, Math.round(fs * dpr * 0.008)));
    // kierunek "w poprzek kreski": gradient odległości uśredniony jako podwojony kąt
    var c2 = new Float32Array(w * h), s2 = new Float32Array(w * h);
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x;
      var gx = soft[i + 1] - soft[i - 1], gy = soft[i + w] - soft[i - w];
      c2[i] = gx * gx - gy * gy; s2[i] = 2 * gx * gy;
    }
    var r = Math.max(3, Math.round(fs * dpr * 0.022));
    blur(c2, w, h, r); blur(s2, w, h, r);

    // podkład pod nićmi, żeby tło nie prześwitywało
    g.clearRect(0, 0, cssW, cssH);
    g.fillStyle = shade(color, -0.3);
    g.globalAlpha = 0.55;
    g.fillText(ch, pad + parseFloat(cs.paddingLeft), baseline);
    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.lineCap = 'round';

    var tw = Math.max(1.5 * dpr, fs * dpr * 0.0095);   // grubość nici
    var covered = new Uint8Array(w * h);
    var rand = rng(seed + 7);
    var maxHalf = fs * dpr * 0.06;
    var queue = [];
    for (i = 0; i < inside.length; i++) if (inside[i]) queue.push(i);
    // najpierw środek kreski: stamtąd ścieg sięga równo do obu brzegów
    queue.sort(function (a, b) { return dist[b] - dist[a] || a - b; });

    function mark(cx, cy, rad) {
      for (var oy = -rad; oy <= rad; oy++) for (var ox = -rad; ox <= rad; ox++) {
        if (ox * ox + oy * oy <= rad * rad) covered[(cy + oy) * w + cx + ox] = 1;
      }
    }
    function line(x0, y0, x1, y1, width, style) {
      g.strokeStyle = style; g.lineWidth = width;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    var rad = Math.max(1, Math.round(tw * 0.62));
    for (var q = 0; q < queue.length; q++) {
      i = queue[q];
      if (covered[i]) continue;
      x = i % w; y = (i / w) | 0;
      var a = 0.5 * Math.atan2(s2[i], c2[i]) + 0.22;   // lekki skos, jak w hafcie
      var dx = Math.cos(a), dy = Math.sin(a), ends = [];
      for (var dir = -1; dir <= 1; dir += 2) {
        var t = 0, ex = x, ey = y;
        while (t < maxHalf) {
          var nx = Math.round(x + dx * dir * (t + 1)), ny = Math.round(y + dy * dir * (t + 1));
          if (!inside[ny * w + nx]) break;
          t++; ex = nx; ey = ny;
          mark(nx, ny, rad);
        }
        ends.push(ex + dx * dir * tw * 0.4, ey + dy * dir * tw * 0.4);
      }
      mark(x, y, rad);
      var k = rand() * 0.24 - 0.1;
      line(ends[0] + tw * 0.35, ends[1] + tw * 0.6, ends[2] + tw * 0.35, ends[3] + tw * 0.6, tw * 1.15, 'rgba(15,20,28,0.35)');
      line(ends[0], ends[1], ends[2], ends[3], tw * 1.1, shade(color, k + 0.06));
      var mx = (ends[0] + ends[2]) / 2, my = (ends[1] + ends[3]) / 2;
      line(mx + (ends[0] - mx) * 0.55 - tw * 0.15, my + (ends[1] - my) * 0.55 - tw * 0.2,
           mx + (ends[2] - mx) * 0.55 - tw * 0.15, my + (ends[3] - my) * 0.55 - tw * 0.2,
           tw * 0.42, shade(color, k + 0.45));
    }
    span.appendChild(cv);
    span.classList.add('is-stitched');
  }

  var job = 0;
  function run() {
    var mine = ++job;
    Promise.all([document.fonts.load('400 100px "Sketchy Times"'), document.fonts.load('400 100px Zeyada')]).then(function () {
      if (mine !== job) return;
      var probe = document.createElement('canvas').getContext('2d');
      probe.fillStyle = getComputedStyle(h1).getPropertyValue('--thread-color').trim() || getComputedStyle(h1).color;
      probe.fillRect(0, 0, 1, 1);
      var color = Array.from(probe.getImageData(0, 0, 1, 1).data).slice(0, 3);
      var spans = Array.from(h1.querySelectorAll('.char'));
      var n = 0;
      (function next() {
        if (mine !== job || n >= spans.length) return;
        stitch(spans[n], color, n * 101 + 1); n++;
        setTimeout(next, 0);
      })();
    });
  }
  var timer;
  function later(ms) { clearTimeout(timer); job++; timer = setTimeout(run, ms); }

  // zmiana języka przebudowuje litery; zmiana motywu zmienia kolor nici (po przejściu 0,8 s)
  new MutationObserver(function (list) {
    if (list.some(function (m) { return Array.from(m.addedNodes).some(function (n) { return n.nodeName !== 'CANVAS'; }); })) later(50);
  }).observe(h1, { childList: true });
  new MutationObserver(function () { later(900); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  var lastWidth = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth !== lastWidth) { lastWidth = window.innerWidth; later(250); }
  });
  run();
})();
