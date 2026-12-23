/* Accesibilidad compartida (PrintFlow y Contabilidad).
   Los formularios se pintan como «etiqueta visible + campo» sin enlazarlos; este módulo da a cada campo
   sin nombre accesible el texto de su etiqueta (o su título / marcador) para que los lectores de pantalla
   lo anuncien. Se aplica al cargar y cada vez que cambia una vista. */
(function () {
  function textoEtiqueta(el) {
    var cont = el.closest('.fg, .ut-main, .ut-row, .ct-f, .pf-field, .param-row, label');
    if (cont) {
      if (cont.tagName === 'LABEL') return '';
      var l = cont.querySelector('label, .lbl');
      if (l && !l.contains(el)) {
        var t = '';
        l.childNodes.forEach(function (n) { if (n.nodeType === 3) t += n.textContent; else if (n.nodeType === 1 && !/^(EM|SMALL|SPAN)$/.test(n.tagName)) t += n.textContent; });
        t = t.replace(/\s+/g, ' ').trim() || l.textContent.replace(/\s+/g, ' ').trim();
        if (t) return t;
      }
    }
    // etiqueta suelta justo antes del campo (3DPlanner)
    var pl = el.parentNode && el.parentNode.querySelector(':scope > label');
    if (!pl && el.parentNode && el.parentNode.parentNode) pl = el.parentNode.parentNode.querySelector(':scope > label');
    if (pl && pl.textContent.trim()) return pl.textContent.replace(/\s+/g, ' ').trim();
    return el.getAttribute('title') || el.getAttribute('placeholder') || '';
  }
  function tieneNombre(el) {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return true;
    if (el.closest('label')) return true;
    if (el.id) { try { if (document.querySelector('label[for="' + CSS.escape(el.id) + '"]')) return true; } catch (e) {} }
    return false;
  }
  var pendiente = 0;
  function repasar() {
    pendiente = 0;
    document.querySelectorAll('input:not([type=hidden]):not([type=file]), select, textarea').forEach(function (el) {
      if (tieneNombre(el)) return;
      var t = textoEtiqueta(el);
      if (t) el.setAttribute('aria-label', t);
    });
  }
  function programar() { if (!pendiente) pendiente = requestAnimationFrame(repasar); }
  function iniciar() {
    repasar();
    new MutationObserver(programar).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
