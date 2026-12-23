/* Conmutador del diseño PrintFlow (pf-skin.css) para 3DLab, 3DPlanner, Rebranding y 3DStock.
   · Activo por defecto. Se recuerda por app en localStorage («dp3-skin-<app>» = 'on' | 'off').
   · Añade un botón a la barra superior, junto al de tema, para volver al diseño anterior y al revés.
   · Se carga en el <head> para aplicar la clase antes de pintar (sin parpadeo). */
(function () {
  var s = document.currentScript, app = (s && s.getAttribute('data-app')) || location.pathname.split('/').slice(-2, -1)[0] || 'app';
  var KEY = 'dp3-skin-' + app, html = document.documentElement;
  function leer() { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } }
  html.setAttribute('data-pf-app', app);
  /* 3DStock y Rebranding: con el diseño PrintFlow, su menú lateral de secciones pasa a ser la barra de
     pestañas en píldora (y desplegable en móvil, con pf-menu.js). Al apagarlo vuelve a ser menú lateral. */
  var MENUS = { '3dstock': ['#nav', 'a[data-v]'], rebranding: ['#sidebar', '.navitem'] };
  function pestanas(on) {
    var m = MENUS[app], nav = m && document.querySelector(m[0]); if (!nav) return;
    var its = nav.querySelectorAll(m[1]);
    if (!nav.pfsListo) {
      nav.pfsListo = true; nav.classList.add('pfs-nav');
      its.forEach(function (t) {
        t.setAttribute('role', 'button'); t.tabIndex = 0;
        t.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); } });
      });
    }
    nav.classList.toggle('pf-tabs', on);
    its.forEach(function (t) { t.classList.toggle('pf-tab', on); if (!on) t.tabIndex = 0; });
    if (on && window.pfMenu && !nav.classList.contains('pfm')) window.pfMenu(nav);
    if (nav.pfmDecidir) nav.pfmDecidir();
  }
  function aplicar(on) {
    html.classList.toggle('pf-skin', on);
    pestanas(on);
    var b = document.getElementById('pfSkinTgl');
    if (b) {
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? 'Diseño PrintFlow activado · pulsa para volver al diseño anterior' : 'Diseño anterior · pulsa para activar el diseño PrintFlow';
      b.setAttribute('aria-label', on ? 'Volver al diseño anterior' : 'Activar el diseño PrintFlow');
    }
  }
  aplicar(leer());
  window.pfSkinToggle = function () {
    var on = !html.classList.contains('pf-skin');
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
    aplicar(on);
  };
  function boton() {
    var tema = document.getElementById('dpThemeBtn') || document.getElementById('dpTheme');
    if (!tema || document.getElementById('pfSkinTgl')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'pfSkinTgl'; b.className = 'pf-skin-tgl ' + (tema.className || '');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.5L12 15l-1.8-4.5L5.5 9l4.7-1.4z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>';
    b.addEventListener('click', window.pfSkinToggle);
    // mismo tamaño que el botón de tema de cada app
    var st = tema.getAttribute('style'); if (st) b.setAttribute('style', st);
    tema.parentNode.insertBefore(b, tema);
    aplicar(html.classList.contains('pf-skin'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boton); else boton();
})();
