// Apply the saved theme before first paint (external file so CSP can forbid inline scripts).
(function () {
  try {
    if (localStorage.getItem('foodmap_theme') === 'light') document.documentElement.dataset.theme = 'light';
  } catch { /* storage blocked — default dark theme */ }
})();
