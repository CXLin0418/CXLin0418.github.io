// Radial solutions ψ(t, r) of
//
//     i ∂ₜψ + Δψ = 2μ δ_{S¹} |ψ|² ψ   on ℝ²,   μ = +1 defocusing, μ = −1 focusing, μ = 0 free,
//
// the equation of X. Chen and J. Huang, arXiv:2610.32180, with Σ the unit circle.
// For radial ψ this reads i ∂ₜψ + ψ_rr + ψ_r / r = 2μ δ(r − 1) |ψ|² ψ: the free
// equation on each side of r = 1, with ψ continuous and
//
//     ∂ᵣψ(1⁺) − ∂ᵣψ(1⁻) = 2μ |ψ(1)|² ψ(1).
//
// Scheme. Finite volumes on r_j = j h with a node exactly on the circle
// (h = 1/J, so r_J = 1). The cell around r_j has weight w_j = r_j h (w_0 = h²/8)
// and the cubic term enters only the balance of cell J, with no smoothing of δ.
// Time stepping is the implicit midpoint rule with the cubic term averaged as
//
//     ½(|a|² + |b|²) · ½(a + b),   a = ψ_J at step n, b = ψ_J at step n + 1.
//
// This conserves the discrete mass and the discrete energy
//
//     M = π Σ w_j |ψ_j|²,   E = π Σ (r_{j+½} / h) |ψ_{j+1} − ψ_j|² + π μ |ψ_J|⁴
//
// exactly; they are the ½‖ψ‖² and ½‖∇ψ‖² + (μ/2) ∫_Σ |ψ|⁴ dS of the paper.
// Since the nonlinearity sits in one cell, each step costs one tridiagonal
// solve and a scalar fixed-point iteration.
const NLSRadial = (() => {
  'use strict';

  // options: cells (J, nodes per unit length), radius (R, Dirichlet wall), dt, mu.
  function createSolver(options) {
    const J = options.cells;
    const h = 1 / J;
    const N = Math.round(options.radius * J);       // unknowns ψ_0 … ψ_{N−1}; ψ_N = 0
    const dt = options.dt;
    const mu = options.mu;
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    const weight = new Float64Array(N);
    for (let j = 1; j < N; j++) weight[j] = j * h * h;
    weight[0] = h * h / 8;
    const flux = j => j + 0.5;                      // r_{j+½} / h

    // A = i w/dt + ½ (w L): symmetric tridiagonal, constant in time.
    // Factor it once: cRe/cIm hold the modified super-diagonal of the Thomas algorithm.
    const upper = new Float64Array(N);              // ½ r_{j+½}/h, real
    const diagRe = new Float64Array(N);
    const diagIm = new Float64Array(N);
    for (let j = 0; j < N; j++) {
      upper[j] = 0.5 * flux(j);
      diagRe[j] = -0.5 * (flux(j) + (j > 0 ? flux(j - 1) : 0));
      diagIm[j] = weight[j] / dt;
    }
    const cRe = new Float64Array(N);
    const cIm = new Float64Array(N);
    const pivRe = new Float64Array(N);              // reciprocal pivots
    const pivIm = new Float64Array(N);
    {
      let dRe = diagRe[0];
      let dIm = diagIm[0];
      for (let j = 0; j < N; j++) {
        if (j > 0) {
          // pivot = diag_j − lower_j · c_{j−1}, with lower_j = upper_{j−1}.
          dRe = diagRe[j] - upper[j - 1] * cRe[j - 1];
          dIm = diagIm[j] - upper[j - 1] * cIm[j - 1];
        }
        const m = dRe * dRe + dIm * dIm;
        pivRe[j] = dRe / m;
        pivIm[j] = -dIm / m;
        cRe[j] = upper[j] * pivRe[j];
        cIm[j] = upper[j] * pivIm[j];
      }
    }
    // Solve A x = b in place.
    function solve(xRe, xIm) {
      let pr = xRe[0] * pivRe[0] - xIm[0] * pivIm[0];
      let pi = xRe[0] * pivIm[0] + xIm[0] * pivRe[0];
      xRe[0] = pr; xIm[0] = pi;
      for (let j = 1; j < N; j++) {
        const br = xRe[j] - upper[j - 1] * pr;
        const bi = xIm[j] - upper[j - 1] * pi;
        pr = br * pivRe[j] - bi * pivIm[j];
        pi = br * pivIm[j] + bi * pivRe[j];
        xRe[j] = pr; xIm[j] = pi;
      }
      for (let j = N - 2; j >= 0; j--) {
        xRe[j] -= cRe[j] * xRe[j + 1] - cIm[j] * xIm[j + 1];
        xIm[j] -= cRe[j] * xIm[j + 1] + cIm[j] * xRe[j + 1];
      }
    }
    // q = A⁻¹ e_J: the response to a unit source in the cell on the circle.
    const qRe = new Float64Array(N);
    const qIm = new Float64Array(N);
    qRe[J] = 1;
    solve(qRe, qIm);

    const bRe = new Float64Array(N);
    const bIm = new Float64Array(N);
    let iterations = 0;

    function step() {
      // b = i (w/dt) ψⁿ − ½ (w L ψⁿ).
      for (let j = 0; j < N; j++) {
        const upRe = j + 1 < N ? re[j + 1] : 0;
        const upIm = j + 1 < N ? im[j + 1] : 0;
        let lRe = flux(j) * (upRe - re[j]);
        let lIm = flux(j) * (upIm - im[j]);
        if (j > 0) {
          lRe -= flux(j - 1) * (re[j] - re[j - 1]);
          lIm -= flux(j - 1) * (im[j] - im[j - 1]);
        }
        bRe[j] = -weight[j] / dt * im[j] - 0.5 * lRe;
        bIm[j] = weight[j] / dt * re[j] - 0.5 * lIm;
      }
      solve(bRe, bIm);
      // ψⁿ⁺¹ = p + s q, where the source s = 2μ · ½(|a|² + |z|²) · ½(a + z) depends on z = ψⁿ⁺¹_J.
      const aRe = re[J];
      const aIm = im[J];
      const a2 = aRe * aRe + aIm * aIm;
      let zRe = bRe[J];
      let zIm = bIm[J];
      let sRe = 0;
      let sIm = 0;
      if (mu !== 0) {
        let change = Infinity;
        let scale = 1;
        for (let k = 0; k < 100 && change > 1e-14 * scale; k++) {
          const g = mu * 0.5 * (a2 + zRe * zRe + zIm * zIm);
          sRe = g * (aRe + zRe);
          sIm = g * (aIm + zIm);
          const nRe = bRe[J] + sRe * qRe[J] - sIm * qIm[J];
          const nIm = bIm[J] + sRe * qIm[J] + sIm * qRe[J];
          change = Math.abs(nRe - zRe) + Math.abs(nIm - zIm);
          scale = 1 + Math.abs(nRe) + Math.abs(nIm);
          zRe = nRe; zIm = nIm;
          iterations = k + 1;
        }
        // The iteration contracts while |ψ(1)|² √dt is small. If it stalls, the
        // solution has grown past what this step size resolves: stop there.
        if (!(change <= 1e-9 * scale)) { solver.failed = true; return; }
        const g = mu * 0.5 * (a2 + zRe * zRe + zIm * zIm);
        sRe = g * (aRe + zRe);
        sIm = g * (aIm + zIm);
      }
      for (let j = 0; j < N; j++) {
        re[j] = bRe[j] + sRe * qRe[j] - sIm * qIm[j];
        im[j] = bIm[j] + sRe * qIm[j] + sIm * qRe[j];
      }
      solver.time += dt;
    }

    const solver = {
      cells: J, h, size: N, dt, mu, re, im,
      time: 0,
      failed: false,
      radius: j => j * h,
      get iterations() { return iterations; },
      // ψ(0, r) = f(r), where f returns [Re, Im].
      setInitial(f) {
        for (let j = 0; j < N; j++) {
          const value = f(j * h);
          re[j] = value[0];
          im[j] = value[1];
        }
        solver.time = 0;
        solver.failed = false;
      },
      // Advance by `count` steps of length dt. Stops early, with solver.failed set, if a step does not converge.
      step(count) { for (let s = 0; s < (count || 1) && !solver.failed; s++) step(); },
      // M(ψ) = ½ ∫ |ψ|² dx.
      mass() {
        let sum = 0;
        for (let j = 0; j < N; j++) sum += weight[j] * (re[j] * re[j] + im[j] * im[j]);
        return Math.PI * sum;
      },
      // ½ ∫ |∇ψ|² dx.
      kinetic() {
        let sum = 0;
        for (let j = 0; j < N; j++) {
          const dRe = (j + 1 < N ? re[j + 1] : 0) - re[j];
          const dIm = (j + 1 < N ? im[j + 1] : 0) - im[j];
          sum += flux(j) * (dRe * dRe + dIm * dIm);
        }
        return Math.PI * sum;
      },
      // ½ ∫_Σ |ψ|⁴ dS = π |ψ(1)|⁴.
      interfaceTerm() {
        const d = re[J] * re[J] + im[J] * im[J];
        return Math.PI * d * d;
      },
      // E(ψ) = ½ ∫ |∇ψ|² dx + (μ/2) ∫_Σ |ψ|⁴ dS.
      energy() { return solver.kinetic() + mu * solver.interfaceTerm(); }
    };
    return solver;
  }

  return {createSolver};
})();
if (typeof module !== 'undefined') module.exports = NLSRadial;
