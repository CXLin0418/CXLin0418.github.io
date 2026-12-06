// Checks for assets/nls-radial.js, the solver behind Figure 1 of nls.html.
// Run with:  node tests/nls-radial.test.js      (about a minute, no dependencies)
const NLSRadial = require('../assets/nls-radial.js');

let failures = 0;
function check(label, ok, detail) {
  console.log((ok ? 'ok    ' : 'FAIL  ') + label + '   ' + detail);
  if (!ok) failures++;
}
// Modified Bessel functions of order zero, from their integral representations.
function besselI0(z) { let s = 0; for (let j = 0; j < 400; j++) s += Math.exp(z * Math.cos(Math.PI * (j + 0.5) / 400)); return s / 400; }
function besselK0(z) { let s = 0; for (let j = 0; j <= 6000; j++) s += (j % 6000 ? 1 : 0.5) * Math.exp(-z * Math.cosh(14 * j / 6000)); return s * 14 / 6000; }
const supDistance = (solver, exact, rMax) => {
  let worst = 0;
  for (let j = 0; j * solver.h <= rMax; j++) { const e = exact(j * solver.h); worst = Math.max(worst, Math.hypot(solver.re[j] - e[0], solver.im[j] - e[1])); }
  return worst;
};

// 1. Free flow. e^{itΔ} of the Gaussian exp(−|x|²/(2σ²)) on ℝ² is σ²/(σ²+2it) · exp(−|x|²/(2(σ²+2it))).
{
  const sigma = 0.8, T = 1, errors = [];
  for (const [cells, dt] of [[50, 0.004], [100, 0.002]]) {
    const s = NLSRadial.createSolver({cells, radius: 40, dt, mu: 0});
    s.setInitial(r => [Math.exp(-r * r / (2 * sigma * sigma)), 0]);
    s.step(Math.round(T / dt));
    errors.push(supDistance(s, r => {
      const m = sigma ** 4 + 4 * T * T, ir = sigma * sigma / m, ii = -2 * T / m;        // 1/(σ²+2iT)
      const amp = Math.exp(-r * r * ir / 2), arg = -r * r * ii / 2;
      const pr = sigma * sigma * ir, pi = sigma * sigma * ii;
      return [amp * (pr * Math.cos(arg) - pi * Math.sin(arg)), amp * (pr * Math.sin(arg) + pi * Math.cos(arg))];
    }, 6));
  }
  check('free Gaussian, second order', errors[1] < 5e-5 && errors[0] / errors[1] > 3.8, 'errors ' + errors.map(e => e.toExponential(2)).join(', '));
}

// 2. Focusing standing wave ψ = e^{it} Q(r): Q = A I₀(r)/I₀(1) inside the circle, A K₀(r)/K₀(1) outside.
//    The Wronskian I₀K₀' − I₀'K₀ = −1/r gives Q'(1⁺) − Q'(1⁻) = −A/(I₀(1)K₀(1)), which equals −2A³ when A² = 1/(2 I₀(1) K₀(1)).
{
  const I = besselI0(1), K = besselK0(1), A = 1 / Math.sqrt(2 * I * K), T = 0.5, errors = [];
  const Q = r => A * (r <= 1 ? besselI0(r) / I : besselK0(r) / K);
  let drift = 0;
  for (const [cells, dt] of [[50, 0.002], [100, 0.001]]) {
    const s = NLSRadial.createSolver({cells, radius: 30, dt, mu: -1});
    s.setInitial(r => [Q(r), 0]);
    const M = s.mass(), E = s.energy();
    s.step(Math.round(T / dt));
    errors.push(supDistance(s, r => [Q(r) * Math.cos(T), Q(r) * Math.sin(T)], 6));
    drift = Math.max(drift, Math.abs(s.mass() - M) / M, Math.abs(s.energy() - E));
  }
  check('standing wave e^{it}Q, second order', errors[1] < 1e-4 && errors[0] / errors[1] > 3.8, 'errors ' + errors.map(e => e.toExponential(2)).join(', '));
  check('standing wave, mass and energy', drift < 1e-11, 'largest drift ' + drift.toExponential(1));
}

// 3. The figure's own runs: conservation, and stability of the plotted curves under refinement.
{
  const amplitude = 1.4, T = 3;
  for (const mu of [-1, 1]) {
    const run = (cells, dt, radius) => {
      const s = NLSRadial.createSolver({cells, radius, dt, mu});
      s.setInitial(r => [amplitude * Math.exp(-r * r / 2), 0]);
      const M = s.mass(), E = s.energy(), frames = [];
      for (let k = 1; k <= 6; k++) { s.step(Math.round(T / 6 / dt)); frames.push(Array.from({length: 201}, (_, i) => Math.hypot(s.re[i * cells / 50], s.im[i * cells / 50]))); }
      return {frames, drift: Math.max(Math.abs(s.mass() - M) / M, Math.abs(s.energy() - E) / Math.abs(E)), failed: s.failed};
    };
    const shown = run(50, 0.002, 60);            // the figure's grid
    const fine = run(200, 0.0005, 120);          // h/4, Δt/4, and a wall far enough for the faster numerical waves
    let gap = 0;
    shown.frames.forEach((frame, k) => frame.forEach((v, i) => { gap = Math.max(gap, Math.abs(v - fine.frames[k][i])); }));
    const name = mu < 0 ? 'focusing' : 'defocusing';
    check(name + ' a = 1.4, mass and energy', !shown.failed && shown.drift < 1e-11, 'largest relative drift ' + shown.drift.toExponential(1));
    check(name + ' a = 1.4, refinement', gap < 0.01 * 1.15 * amplitude, 'curves move by ' + (100 * gap / (1.15 * amplitude)).toFixed(2) + '% of the axis range');
  }
}

console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
process.exit(failures ? 1 : 0);
