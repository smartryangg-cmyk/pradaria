// Dentro do app Android (WebView com "PradariaApp/x" no user agent, ou aberto com ?appv=) e no app instalado
// (PWA), o jogo não pode ter cara de site: marca <html class="app"> e o CSS tira seleção de texto, menu de
// toque longo, arrastar imagem e o "elástico" da página. Script comum (não módulo), roda antes de tudo.
// A marca fica guardada na aba (sessionStorage) porque as outras páginas (xadrez, dama, pais...) abrem sem o ?appv.
(function () {
  var q = new URLSearchParams(location.search);
  var app = /Pradaria(App|Windows)\//.test(navigator.userAgent) || q.has('appv') || q.has('appw') || q.get('app') === 'android' ||
    !!navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  try { if (app) sessionStorage.setItem('pradaria.app', '1'); else app = sessionStorage.getItem('pradaria.app') === '1'; } catch (e) {}
  window.pradariaApp = app;
  if (!app) return;
  document.documentElement.classList.add('app');
  var campo = function (el) { return el && el.closest && el.closest('input, textarea, select, [contenteditable]'); };
  // menu de toque longo (copiar, abrir em nova aba...) só nos campos de texto
  document.addEventListener('contextmenu', function (e) { if (!campo(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', function (e) { if (!campo(e.target)) e.preventDefault(); });
  // link do próprio jogo que abriria "em nova aba" abre aqui mesmo (no app não existem abas)
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[target="_blank"]');
    if (a && a.origin === location.origin) a.removeAttribute('target');
  }, true);
})();
