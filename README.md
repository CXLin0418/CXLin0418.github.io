# Xilin Chen

[cxlin0418.github.io](https://cxlin0418.github.io/)

Personal website. The home page is a profile; the paper on NLS with nonlinearity supported on a hypersurface and the Lean formalization of KdV orbit bounds each have a subpage. Plain HTML, CSS and JavaScript, typeset after the `amsart` class, with fonts and KaTeX bundled so that nothing loads from another site.

## Preview

```sh
python3 -m http.server --bind 127.0.0.1 8000
```

Then open `http://127.0.0.1:8000`.

## Edit

| File | Contents |
| --- | --- |
| `index.html` | Profile: introduction, education, research, talks and conferences, software, teaching |
| `nls.html` | The equation, Theorems 1.2–1.4, and Figure 1 |
| `kdv-lean.html` | The KdV theorem, the conserved quantity, and the agent pipeline |
| `playground.html` | Three guided Lean puzzles, linked from `kdv-lean.html` |
| `research.html`, `workflow.html` | Redirects from the old addresses |
| `assets/styles.css` | All typography and layout |
| `assets/math.js` | Renders TeX written as `\( … \)` and `\[ … \]` with KaTeX |
| `assets/nls-radial.js` | Solver for radial solutions with the nonlinearity on the unit circle |
| `assets/nls-figure.js` | Drawing and controls of Figure 1 |
| `assets/nls-radial.png` | Still of Figure 1, shown when JavaScript is off |
| `assets/avatar.jpg`, `assets/share.jpg` | The photo on the home page, and the picture shown when a link to the site is shared |
| `assets/playground.js`, `assets/Playground.lean` | The puzzles and their checked Lean source |
| `tests/nls-radial.test.js` | Checks of the solver |

Write mathematics in TeX between `\( … \)` or `\[ … \]`. Put a comma or period that follows inline mathematics inside the delimiters, as in `\(\Sigma,\)`, so that a line cannot break before it. The running head is repeated in each page, and the address block in each subpage.

## Figure 1

`assets/nls-radial.js` solves

    i ∂ₜψ + Δψ = 2μ δ_Σ |ψ|² ψ  on ℝ²,  Σ the unit circle,

for radial ψ, by finite volumes with a node on the circle (δ_Σ is not smoothed) and an implicit midpoint step that conserves the discrete mass and energy exactly. To check it against the free Gaussian solution, an explicit standing wave, the conservation laws, and a refined grid, run

```sh
node tests/nls-radial.test.js
```

## Credits

Text is set in Latin Modern (GUST Font License, `assets/fonts/`), subset and converted to WOFF. Mathematics is rendered by KaTeX 0.16 (MIT License, `assets/vendor/katex/`).
