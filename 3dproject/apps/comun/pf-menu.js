/* Menú desplegable de pestañas para móvil (PrintFlow y Contabilidad).
   Envuelve las pestañas de nav#nav en un panel plegable y añade un botón con la pestaña activa.
   En escritorio el CSS deja el menú exactamente como estaba. */
(function () {
  function iniciar(navDe) {
    var nav = navDe && navDe.nodeType ? navDe : document.getElementById('nav');
    if (!nav || nav.classList.contains('pfm')) return;
    var tabs = [].slice.call(nav.querySelectorAll('.pf-tab'));
    if (!tabs.length) return;
    nav.classList.add('pfm');
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'pfm-btn';
    btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'pfmPanel');
    btn.innerHTML = '<span class="pfm-ico"></span><span class="pfm-l"></span><span class="pfm-dot" aria-hidden="true" hidden></span><span class="pf-sr pfm-sr"></span>' +
      '<svg class="pfm-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    var panel = document.createElement('div'); panel.className = 'pfm-panel'; panel.id = 'pfmPanel';
    var dentro = document.createElement('div'); dentro.className = 'pfm-in';
    tabs.forEach(function (t) { dentro.appendChild(t); });
    panel.appendChild(dentro);
    nav.insertBefore(btn, nav.firstChild); nav.appendChild(panel);

    var html = document.documentElement, MQ = window.matchMedia('(max-width:760px)');
    function movil() { return html.classList.contains('pfm-dd'); }
    // desplegable en móvil o si las pestañas no caben en una fila (sin cortes a ningún ancho)
    function decidir() {
      // sin .pf-tabs (diseño anterior activo en otra app) el menú no se toca
      var antes = movil(), util = nav.classList.contains('pf-tabs'), dd = util && MQ.matches;
      if (!util) html.classList.remove('pfm-dd');
      else if (!dd) { html.classList.remove('pfm-dd'); dd = nav.scrollWidth > nav.clientWidth + 1; }
      html.classList.toggle('pfm-dd', dd);
      if (antes !== dd) abrir(false);
    }
    // nombre de la pestaña sin su icono ni su contador
    function texto(t) { var c = t.cloneNode(true); c.querySelectorAll('.ic, .badge').forEach(function (e) { e.remove(); }); return c.textContent.trim(); }
    function pintar() {
      var act = nav.querySelector('.pf-tab.on, .pf-tab.act') || nav.querySelector('.pf-tab[aria-current=page]') || nav.querySelector('.pf-tab.is-active') || tabs[0];
      var svg = act.querySelector('svg, .ic'), l = act.querySelector('.pf-tab-l');
      btn.querySelector('.pfm-ico').innerHTML = svg ? svg.outerHTML : '';
      btn.querySelector('.pfm-l').textContent = l ? l.textContent : texto(act);
      // contador del botón: suma de los avisos de las demás pestañas
      var n = 0;
      nav.querySelectorAll('.pf-tab .pf-badge, .pf-tab[data-v] .badge').forEach(function (b) {
        if (b.closest('.pf-tab') === act) return;
        if (b.hidden || getComputedStyle(b).display === 'none') return;
        var v = parseInt(b.textContent, 10); if (v > 0) n += v;
      });
      var dot = btn.querySelector('.pfm-dot'); dot.hidden = !n; dot.textContent = n > 99 ? '99+' : String(n);
      btn.querySelector('.pfm-sr').textContent = (n ? ', ' + n + ' avisos en otras secciones' : '') + '. Menú de secciones';
    }
    function abrir(si) {
      nav.classList.toggle('pfm-open', si); btn.setAttribute('aria-expanded', si ? 'true' : 'false');
      tabs.forEach(function (t) { if (movil()) t.tabIndex = si ? 0 : -1; else t.removeAttribute('tabindex'); });
    }
    btn.addEventListener('click', function () { abrir(!nav.classList.contains('pfm-open')); });
    tabs.forEach(function (t) { t.addEventListener('click', function () { if (movil()) abrir(false); }); });
    document.addEventListener('click', function (e) { if (nav.classList.contains('pfm-open') && !nav.contains(e.target)) abrir(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('pfm-open')) { abrir(false); btn.focus(); } });
    var _dT = 0; window.addEventListener('resize', function () { cancelAnimationFrame(_dT); _dT = requestAnimationFrame(decidir); });
    nav.pfmDecidir = decidir;
    decidir(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(decidir);
    new MutationObserver(function (ms) { if (ms.some(function (m) { return !btn.contains(m.target); })) pintar(); }).observe(nav, { subtree: true, attributes: true, childList: true, characterData: true, attributeFilter: ['class', 'aria-current', 'hidden'] });
    abrir(false); pintar();

    // velo bajo el menú al desplazarse: llega hasta 64 px por debajo de la píldora fija
    var velo = document.createElement('div'); velo.className = 'pfm-veil'; velo.setAttribute('aria-hidden', 'true');
    nav.parentNode.insertBefore(velo, nav);
    var top0 = 8;
    function medir() {
      var cs = getComputedStyle(nav); top0 = parseFloat(cs.top) || 8;
      document.documentElement.style.setProperty('--pfm-veil-h', Math.round(top0 + nav.offsetHeight + 64) + 'px');
    }
    function alDesplazar() { document.documentElement.classList.toggle('pfm-scrolled', window.scrollY > 4); }
    medir(); alDesplazar();
    window.addEventListener('scroll', alDesplazar, { passive: true });
    window.addEventListener('resize', medir);
    if (window.ResizeObserver) new ResizeObserver(medir).observe(nav);
  }
  window.pfMenu = iniciar;   // otras apps (pf-skin.js) lo aplican a su propio menú
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { iniciar(); }); else iniciar();
})();
