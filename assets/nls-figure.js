// Figure 1 of nls.html. Three radial solutions of i ∂ₜψ + Δψ = 2μ δ_{S¹} |ψ|² ψ on ℝ²
// (μ = −1, 0, +1) from the same data ψ₀(x) = a exp(−|x|²/2), computed in the
// browser by assets/nls-radial.js and drawn as |ψ| in the plane and as a profile in r.
(() => {
  'use strict';
  const root = document.querySelector('[data-nls-figure]');
  if (!root || typeof NLSRadial === 'undefined') return;
  const profile = root.querySelector('[data-profile]');
  if (!profile || !profile.getContext) return;

  const style = getComputedStyle(document.documentElement);
  const cases = [
    {mu: -1, name: 'focusing', color: style.getPropertyValue('--focusing').trim(), dash: [], width: 2},
    {mu: 0, name: 'free', color: style.getPropertyValue('--free').trim(), dash: [], width: 1.2},
    {mu: 1, name: 'defocusing', color: style.getPropertyValue('--defocusing').trim(), dash: [7, 4], width: 2}
  ];

  // Discretization. With dt = 0.002 no numerical wave travels faster than about 36,
  // so a wall at r = 60 cannot send anything back into r ≤ 4.5 before t = 3.
  const grid = {cells: 50, radius: 60, dt: 0.002};
  const stride = 5;                                   // time steps per stored frame
  const lastFrame = 300;                              // frames at t = 0, 0.01, …, 3
  const frameTime = grid.dt * stride;
  const kept = Math.round(4.5 * grid.cells) + 1;      // nodes stored per frame: r ≤ 4.5
  const plotRadius = 4;                               // profile axis: 0 ≤ r ≤ 4
  const viewHalf = 3;                                 // plane panels: [−3, 3]²
  const headroom = 1.15;                              // axis top and darkest tone at 1.15 a
  const playSeconds = 15;
  const field = 141;                                  // plane panels are sampled on field × field points

  const timeInput = root.querySelector('[data-time]');
  const timeOut = root.querySelector('[data-time-out]');
  const ampInput = root.querySelector('[data-amplitude]');
  const ampOut = root.querySelector('[data-amplitude-out]');
  const playButton = root.querySelector('[data-play]');
  const readout = root.querySelector('[data-readout]');
  const scaleTop = root.querySelector('[data-scale-top]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  for (const item of cases) {
    item.solver = NLSRadial.createSolver({cells: grid.cells, radius: grid.radius, dt: grid.dt, mu: item.mu});
    item.modulus = new Float32Array((lastFrame + 1) * kept);
    item.mass = new Float64Array(lastFrame + 1);
    item.kinetic = new Float64Array(lastFrame + 1);
    item.onCircle = new Float64Array(lastFrame + 1);
    item.frames = 0;                                  // number of frames computed so far
    item.canvas = root.querySelector('[data-field="' + item.name + '"]');
    item.cells = [...root.querySelectorAll('[data-row="' + item.name + '"] td')];
  }

  let amplitude = Number(ampInput.value);
  let playhead = 100;                                 // frame shown; starts at t = 1
  let playing = false;
  let playStart = 0;
  let pumping = false;
  let hoverRadius = null;
  let paintQueued = false;

  // ---- computation -------------------------------------------------------------------------

  function record(item) {
    const s = item.solver;
    const f = item.frames;
    const row = item.modulus.subarray(f * kept, (f + 1) * kept);
    for (let j = 0; j < kept; j++) row[j] = Math.hypot(s.re[j], s.im[j]);
    item.mass[f] = s.mass();
    item.kinetic[f] = s.kinetic();
    item.onCircle[f] = s.interfaceTerm();
    item.frames = f + 1;
  }
  function restart() {
    for (const item of cases) {
      item.solver.setInitial(r => [amplitude * Math.exp(-r * r / 2), 0]);
      item.frames = 0;
      record(item);
    }
    if (!pumping) { pumping = true; setTimeout(pump, 0); }
  }
  // Advance whichever solution is furthest behind, a few milliseconds at a time.
  function pump() {
    const started = performance.now();
    let pending = true;
    while (pending && performance.now() - started < 9) {
      let next = null;
      for (const item of cases) {
        if (item.frames <= lastFrame && !item.solver.failed && (!next || item.frames < next.frames)) next = item;
      }
      if (!next) { pending = false; break; }
      next.solver.step(stride);
      if (!next.solver.failed) record(next);
    }
    queuePaint();
    if (pending) setTimeout(pump, 0);
    else pumping = false;
  }
  const computed = () => Math.min(...cases.map(item => item.frames)) - 1;

  // ---- drawing -----------------------------------------------------------------------------

  const ratio = () => Math.min(2, window.devicePixelRatio || 1);
  const radiusIndex = new Float32Array(field * field);
  for (let iy = 0; iy < field; iy++) for (let ix = 0; ix < field; ix++) {
    const x = (2 * ix / (field - 1) - 1) * viewHalf;
    const y = (2 * iy / (field - 1) - 1) * viewHalf;
    radiusIndex[iy * field + ix] = Math.hypot(x, y) * grid.cells;
  }
  const buffer = document.createElement('canvas');
  buffer.width = buffer.height = field;
  const bufferContext = buffer.getContext('2d');
  const image = bufferContext.createImageData(field, field);

  function drawField(item, frame) {
    const canvas = item.canvas;
    const size = Math.max(1, Math.round(canvas.clientWidth * ratio()));
    if (canvas.width !== size) canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const row = item.modulus.subarray(frame * kept, (frame + 1) * kept);
    const top = headroom * amplitude;
    const pixels = image.data;
    for (let p = 0; p < field * field; p++) {
      const s = radiusIndex[p];
      const lo = s | 0;
      const value = row[lo] + (s - lo) * (row[lo + 1] - row[lo]);
      const tone = 255 - Math.round(255 * Math.min(1, value / top));
      pixels[4 * p] = pixels[4 * p + 1] = pixels[4 * p + 2] = tone;
      pixels[4 * p + 3] = 255;
    }
    bufferContext.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(buffer, 0, 0, size, size);
    // Σ: black and white dashes, so the circle shows on any tone.
    const unit = size / (2 * viewHalf);
    const line = Math.max(1, ratio());
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, unit, 0, 2 * Math.PI);
    ctx.setLineDash([]);
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.setLineDash([4 * line, 4 * line]);
    ctx.strokeStyle = '#000';
    ctx.stroke();
    ctx.setLineDash([]);
    // Unit ticks on the frame.
    ctx.beginPath();
    for (let k = -2; k <= 2; k++) {
      const q = size / 2 + k * unit;
      ctx.moveTo(q, size); ctx.lineTo(q, size - 5 * line);
      ctx.moveTo(0, q); ctx.lineTo(5 * line, q);
    }
    ctx.strokeStyle = '#000';
    ctx.stroke();
  }

  function niceStep(span) {
    const raw = span / 4;
    const power = Math.pow(10, Math.floor(Math.log10(raw)));
    const unit = raw / power;
    return (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10) * power;
  }
  // Text set from runs of upright and math-italic glyphs, in the KaTeX fonts used by the page.
  function mathText(ctx, runs, x, y, size, align) {
    const fonts = runs.map(run => (run[1] ? 'italic ' + size + 'px KaTeX_Math' : size + 'px KaTeX_Main') + ', "LM Roman", serif');
    let width = 0;
    runs.forEach((run, k) => { ctx.font = fonts[k]; width += ctx.measureText(run[0]).width; });
    let pen = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
    ctx.textAlign = 'left';
    runs.forEach((run, k) => { ctx.font = fonts[k]; ctx.fillText(run[0], pen, y); pen += ctx.measureText(run[0]).width; });
  }

  function drawProfile(frame) {
    const scale = ratio();
    const width = profile.clientWidth;
    const height = profile.clientHeight;
    if (profile.width !== Math.round(width * scale) || profile.height !== Math.round(height * scale)) {
      profile.width = Math.round(width * scale);
      profile.height = Math.round(height * scale);
    }
    const ctx = profile.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const text = Math.max(12, Math.min(17, parseFloat(getComputedStyle(root).fontSize) * 0.86));
    const left = 3.1 * text, right = 1.9 * text, top = 2 * text, bottom = 2 * text;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const topValue = headroom * amplitude;
    const px = r => left + r / plotRadius * plotWidth;
    const py = v => top + (1 - v / topValue) * plotHeight;
    ctx.lineJoin = 'round';

    // Axes with inward ticks.
    ctx.strokeStyle = '#000';
    ctx.fillStyle = '#000';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(left, top - 0.4 * text); ctx.lineTo(left, top + plotHeight); ctx.lineTo(left + plotWidth + 0.6 * text, top + plotHeight);
    for (let r = 0; r <= plotRadius; r++) { ctx.moveTo(px(r), top + plotHeight); ctx.lineTo(px(r), top + plotHeight - 5); }
    const step = niceStep(topValue);
    for (let v = step; v <= topValue + 1e-9; v += step) { ctx.moveTo(left, py(v)); ctx.lineTo(left + 5, py(v)); }
    ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    for (let r = 0; r <= plotRadius; r++) mathText(ctx, [[String(r), false]], px(r), top + plotHeight + 1.15 * text, text, 'center');
    const digits = step < 0.1 ? 2 : 1;
    mathText(ctx, [['0', false]], left - 0.5 * text, py(0) + 0.3 * text, text, 'right');
    for (let v = step; v <= topValue + 1e-9; v += step) mathText(ctx, [[v.toFixed(digits), false]], left - 0.5 * text, py(v) + 0.3 * text, text, 'right');
    mathText(ctx, [['r', true]], left + plotWidth + 1.0 * text, top + plotHeight + 0.3 * text, text * 1.08, 'left');
    mathText(ctx, [['|', false], ['ψ', true], ['(', false], ['t', true], [', ', false], ['r', true], [')|', false]], 0.15 * text, top - 0.55 * text, text * 1.08, 'left');

    // Σ at r = 1.
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(px(1), top + plotHeight); ctx.lineTo(px(1), top + 0.2 * text); ctx.stroke();
    ctx.setLineDash([]);
    mathText(ctx, [['Σ', false]], px(1), top - 0.1 * text, text * 1.08, 'center');

    // The data ψ₀, dotted.
    ctx.save();
    ctx.beginPath(); ctx.rect(left, top - 0.5 * text, plotWidth, plotHeight + 0.5 * text); ctx.clip();
    const lastNode = plotRadius * grid.cells;
    ctx.lineWidth = 0.9;
    ctx.setLineDash([1.5, 3]);
    ctx.beginPath();
    for (let j = 0; j <= lastNode; j++) {
      const r = j / grid.cells;
      const y = py(amplitude * Math.exp(-r * r / 2));
      if (j) ctx.lineTo(px(r), y); else ctx.moveTo(px(r), y);
    }
    ctx.stroke();
    // The three solutions: free first, focusing on top.
    for (const item of [cases[1], cases[2], cases[0]]) {
      const row = item.modulus.subarray(frame * kept, (frame + 1) * kept);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width;
      ctx.setLineDash(item.dash);
      ctx.beginPath();
      for (let j = 0; j <= lastNode; j++) {
        const x = px(j / grid.cells);
        if (j) ctx.lineTo(x, py(row[j])); else ctx.moveTo(x, py(row[j]));
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Crosshair under the pointer.
    if (hoverRadius !== null) {
      const s = hoverRadius * grid.cells;
      const lo = Math.min(lastNode - 1, Math.floor(s));
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(px(hoverRadius), top); ctx.lineTo(px(hoverRadius), top + plotHeight); ctx.stroke();
      const parts = [];
      for (const item of cases) {
        const row = item.modulus.subarray(frame * kept, (frame + 1) * kept);
        const value = row[lo] + (s - lo) * (row[lo + 1] - row[lo]);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(px(hoverRadius), py(value), 4.5, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = item.color;
        ctx.beginPath(); ctx.arc(px(hoverRadius), py(value), 3, 0, 2 * Math.PI); ctx.fill();
        parts.push(item.name + ' ' + value.toFixed(3));
      }
      readout.textContent = 'r = ' + hoverRadius.toFixed(2) + ':  ' + parts.join(',  ');
    }
    ctx.restore();
    profile.dataset.left = left;
    profile.dataset.plotWidth = plotWidth;
  }

  function paint() {
    paintQueued = false;
    const ready = computed();
    if (ready < 0) return;
    const frame = Math.max(0, Math.min(Math.round(playhead), ready));
    for (const item of cases) {
      drawField(item, frame);
      const interaction = item.mu * item.onCircle[frame];
      const values = [item.mass[frame], item.kinetic[frame], interaction, item.kinetic[frame] + interaction];
      values.forEach((value, k) => { item.cells[k].textContent = (k === 2 && item.mu === 0 ? '0' : value.toFixed(4)).replace('-', '−'); });
    }
    drawProfile(frame);
    if (hoverRadius === null) readout.textContent = '';
    const t = (frame * frameTime).toFixed(2);
    timeOut.textContent = t;
    if (!timeInput.matches(':active')) timeInput.value = String(Math.round(playhead));
    timeInput.setAttribute('aria-valuetext', 't = ' + t);
    scaleTop.textContent = (headroom * amplitude).toFixed(2);
    root.dataset.frame = String(frame);
    root.dataset.computed = String(ready);
  }
  function queuePaint() {
    if (paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(paint);
  }

  // ---- controls ----------------------------------------------------------------------------

  function setPlaying(on) {
    playing = on;
    playButton.textContent = on ? 'Pause' : 'Play';
    if (on) {
      if (playhead >= lastFrame) playhead = 0;
      playStart = performance.now() - playhead / lastFrame * playSeconds * 1000;
      requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    if (!playing) return;
    const ready = computed();
    const wanted = (now - playStart) / (playSeconds * 1000) * lastFrame;
    if (wanted > ready) playStart = now - ready / lastFrame * playSeconds * 1000;   // wait for the solver
    playhead = Math.min(lastFrame, Math.max(0, Math.min(wanted, ready)));
    paint();
    if (playhead >= lastFrame) setPlaying(false);
    else requestAnimationFrame(tick);
  }
  playButton.addEventListener('click', () => setPlaying(!playing));
  timeInput.addEventListener('input', () => {
    setPlaying(false);
    playhead = Number(timeInput.value);
    queuePaint();
  });
  ampInput.addEventListener('input', () => {
    amplitude = Number(ampInput.value);
    ampOut.textContent = amplitude.toFixed(2);
    restart();
    if (playing) playStart = performance.now() - Math.min(playhead, 1) / lastFrame * playSeconds * 1000;
    queuePaint();
  });
  function pointer(event) {
    const box = profile.getBoundingClientRect();
    const r = (event.clientX - box.left - Number(profile.dataset.left)) / Number(profile.dataset.plotWidth) * plotRadius;
    hoverRadius = r >= 0 && r <= plotRadius ? r : null;
    queuePaint();
  }
  profile.addEventListener('pointermove', pointer);
  profile.addEventListener('pointerdown', pointer);
  profile.addEventListener('pointerleave', () => { hoverRadius = null; queuePaint(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPlaying(false); });

  // ---- start -------------------------------------------------------------------------------

  timeInput.max = String(lastFrame);
  timeInput.value = String(playhead);
  ampOut.textContent = amplitude.toFixed(2);
  const still = root.parentElement.querySelector('.fig-still');
  if (still) still.remove();
  root.hidden = false;
  restart();
  if ('ResizeObserver' in window) new ResizeObserver(queuePaint).observe(root);
  else window.addEventListener('resize', queuePaint);
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('16px KaTeX_Main', 'Σ0'), document.fonts.load('italic 16px KaTeX_Math', 'ψ')]).then(queuePaint, () => {});
  }
  // Play once, the first time the three panels are on screen.
  if ('IntersectionObserver' in window && !reducedMotion.matches) {
    const watcher = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      watcher.disconnect();
      playhead = 0;
      setPlaying(true);
    }, {threshold: 0.9});
    watcher.observe(root.querySelector('.fig-panels'));
  }
})();
