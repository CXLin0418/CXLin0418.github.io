// Typeset TeX written as \( … \) and \[ … \] with the bundled KaTeX.
if (typeof renderMathInElement === 'function') {
  renderMathInElement(document.body, {
    delimiters: [
      {left: '\\[', right: '\\]', display: true},
      {left: '\\(', right: '\\)', display: false}
    ],
    macros: {'\\R': '\\mathbb{R}', '\\tr': '\\operatorname{tr}'},
    ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
    throwOnError: false
  });
}
