// "Taut air": a hairline under the hero that bends towards the pointer and settles back when it rests.
// The line is 101 points across; each point is pushed vertically by a smooth sin² bell centred on the
// pointer. Only runs with a mouse (hover + fine pointer) and normal motion; otherwise it is a plain
// straight hairline. Draws only while on screen and stops the loop once it has gone flat again.
(() => {
  'use strict';

  const box = document.getElementById('air-line');
  if (!box) return;
  const canvas = box.querySelector('canvas');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');

  const mq = q => window.matchMedia && window.matchMedia(q).matches;
  const interactive = mq('(hover: hover) and (pointer: fine)') && !mq('(prefers-reduced-motion: reduce)');

  const POINTS = 100;
  const MAX_DEV = 30;          // px the line can be pulled away from the centre
  const EASE = 0.08;           // pointer position follows the mouse
  const FLATTEN_MS = 300;      // after this long without movement the line is straight again

  let w = 0, h = 0, cy = 0, dpr = 1;
  let targetX = -100, targetY = 0, curX = -100, curY = 0, dispX = -100, dispY = 0;
  let lastX = null, lastY = null, speed = 0, lastMove = 0;
  let inside = false, visible = true, running = false;

  function resize() {
    const r = box.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    w = r.width; h = r.height; cy = h / 2;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    curY = dispY = cy; targetY = cy;
    draw(performance.now());
  }

  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    const flat = Math.max(0, 1 - (now - lastMove) / FLATTEN_MS);
    let influence = w * 0.12 + w * 0.1 * Math.min(1, speed / 30);
    const off = Math.max(-MAX_DEV, Math.min(MAX_DEV, dispY - cy));
    ctx.beginPath();
    for (let i = 0; i <= POINTS; i++) {
      const x = (i / POINTS) * w;
      let y = cy;
      const dx = Math.abs(x - dispX);
      if (dx < influence) {
        const s = Math.sin(((1 - dx / influence) * Math.PI) / 2);
        y += off * s * s * flat;
      }
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = getComputedStyle(document.body).color || '#525A65';
    ctx.lineWidth = 0.5;
    ctx.stroke();
    return flat;
  }

  function frame(now) {
    if (inside) {
      curX += (targetX - curX) * EASE;
      curY += (targetY - curY) * EASE;
    } else {
      curY += (cy - curY) * 0.1;
    }
    dispX += (curX - dispX) * EASE;
    dispY += (curY - dispY) * EASE;
    if (Math.abs(curX - targetX) > 0.5 || Math.abs(curY - targetY) > 0.5) lastMove = now;
    if (now - lastMove > 50) speed *= 0.9;

    const flat = draw(now);
    if (visible && (inside || flat > 0 || Math.abs(dispY - cy) > 0.3)) {
      requestAnimationFrame(frame);
    } else {
      running = false;
    }
  }
  function start() {
    if (running || !visible) return;
    running = true;
    requestAnimationFrame(frame);
  }

  resize();
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
  document.addEventListener('vairem:content-swapped', () => requestAnimationFrame(resize));

  if (!interactive) return; // static hairline only

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      if (visible) start();
    }, { rootMargin: '100px 0px' }).observe(box);
  }

  box.addEventListener('mousemove', e => {
    const r = box.getBoundingClientRect();
    if (lastX !== null) speed += (Math.hypot(e.clientX - lastX, e.clientY - lastY) - speed) * 0.2;
    lastX = e.clientX; lastY = e.clientY;
    targetX = e.clientX - r.left;
    targetY = e.clientY - r.top;
    inside = true;
    lastMove = performance.now();
    start();
  });
  box.addEventListener('mouseenter', () => { inside = true; start(); });
  box.addEventListener('mouseleave', () => { inside = false; lastX = lastY = null; start(); });
})();
