/* 3DProject como app instalada y avisos del móvil. Solo lo carga la portada (index.html). */
(function () {
  var FUNCION = 'https://yyezkumbjqnushwgqkzf.supabase.co/functions/v1/push-3dproject';
  var soportado = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var instalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var registro = null;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function (r) { registro = r; pintar(); })
      .catch(function (e) { console.warn('[pwa] sin service worker', e); });
    navigator.serviceWorker.addEventListener('message', function (e) {
      var d = e.data;
      if (d && d.__dp3 && d.type === 'aviso') abrir(d.app);
    });
  }

  /* Al pulsar un aviso se abre la app a la que pertenece. */
  function abrir(app) {
    if (app && typeof window.launchApp === 'function' && document.body.classList.contains('dp-authed')) window.launchApp(app);
  }
  var pedida = new URLSearchParams(location.search).get('app');
  if (pedida) {
    history.replaceState(null, '', location.pathname);
    var n = 0, iv = setInterval(function () {
      if (document.body.classList.contains('dp-authed') && document.body.classList.contains('dp-ready')) { clearInterval(iv); abrir(pedida); }
      else if (++n > 100) clearInterval(iv);
    }, 200);
  }

  /* ── Botón «Activar avisos» ── */
  function activos() {
    var v = null; try { v = localStorage.getItem('dp3-push'); } catch (e) {}
    return soportado && Notification.permission === 'granted' && v === '1';
  }
  function pintar() {
    var b = document.getElementById('dpPush'); if (!b) return;
    var on = activos();
    b.classList.toggle('on', on);
    var t = on ? 'Avisos activados' : 'Activar avisos';
    b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    var s = b.querySelector('.dpp-txt'); if (s) s.textContent = t;
  }
  function decir(msg) {
    var el = document.getElementById('dpToast'); if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('show'); }, 6000);
  }
  function bytes(b64) {
    var s = atob((b64 + '===='.slice(b64.length % 4 || 4)).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, function (c) { return c.charCodeAt(0); });
  }
  async function idDe(endpoint) {
    var h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
    return Array.from(new Uint8Array(h)).slice(0, 16).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }
  async function suscripcion() {
    var r = await navigator.serviceWorker.ready;
    return r.pushManager.getSubscription();
  }
  async function guardar(sub) {
    var j = sub.toJSON();
    await window.DPCloud.savePush(await idDe(sub.endpoint), { endpoint: sub.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, equipo: navigator.userAgent.slice(0, 160) });
  }
  async function activar() {
    var permiso = await Notification.requestPermission();
    if (permiso !== 'granted') { decir('Sin permiso de notificaciones. Puedes darlo en los ajustes del navegador o del móvil.'); return; }
    var r = await navigator.serviceWorker.ready;
    var sub = await r.pushManager.getSubscription();
    if (!sub) {
      var k = await (await fetch(FUNCION)).json();
      if (!k.publicKey) throw new Error('sin clave');
      sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(k.publicKey) });
    }
    await guardar(sub);
    localStorage.setItem('dp3-push', '1');
    pintar();
    var res = await fetch(FUNCION, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'probar', idToken: await window.DPCloud.idToken() }) })
      .then(function (x) { return x.json(); }).catch(function () { return {}; });
    decir(res.enviados ? 'Avisos activados. Te llegará uno de prueba.' : 'Avisos activados en este dispositivo. No se ha podido enviar el de prueba.');
  }
  async function desactivar() {
    var sub = soportado ? await suscripcion() : null;
    if (sub) {
      try { await window.DPCloud.deletePush(await idDe(sub.endpoint)); } catch (e) {}
      await sub.unsubscribe();
    }
    localStorage.removeItem('dp3-push');
    pintar();
  }
  window.dpPushToggle = async function () {
    var b = document.getElementById('dpPush');
    if (!soportado) {
      decir(ios && !instalada ? 'En iPhone: pulsa Compartir y «Añadir a pantalla de inicio», y activa los avisos desde la app instalada (iOS 16.4 o posterior).'
        : 'Este navegador no admite notificaciones.');
      return;
    }
    if (b) b.disabled = true;
    try {
      if (activos()) { await desactivar(); decir('Avisos desactivados en este dispositivo.'); }
      else await activar();
    } catch (e) {
      console.warn('[pwa] avisos', e);
      decir('No se han podido activar los avisos. Comprueba la conexión e inténtalo de nuevo.');
    } finally { if (b) b.disabled = false; }
  };

  /* Con la app abierta o en segundo plano, cada aviso NUEVO de la campana sale como notificación. */
  var TITULO = { web: 'Nuevo presupuesto web', printflow: 'Facturación', tracker: '3DTracker', stock: '3DStock' };
  var APP = { web: 'pflow', printflow: 'flow', tracker: 'tracker', stock: 'stock' };
  function clave(k, it) { return k === 'web' ? 'web:' + it.vid : k === 'printflow' ? 'printflow:' + it.sid + ':' + it.stepId : k === 'tracker' ? 'tracker:' + it.code : 'stock:' + it.vid; }
  function cuerpo(k, it) {
    if (k === 'web') return [it.variant, it.desc, it.importe].filter(Boolean).join(' · ');
    if (k === 'printflow') return (it.step || 'Paso') + ' · ' + (it.proj || '') + ' · ' + (it.code || '');
    if (k === 'tracker') return (it.code || '') + ' · ' + (it.meta || '');
    return 'Repuesto: ' + (it.variant || '');
  }
  var cargado = {};
  window.dpAvisarNuevos = function (k, items) {
    if (!TITULO[k]) return;
    var todas = {}; try { todas = JSON.parse(localStorage.getItem('dp3-notif-avisadas') || '{}') || {}; } catch (e) {}
    var antes = todas[k];
    var ahora = (items || []).map(function (it) { return clave(k, it); });
    // Una lista vacía antes de que lleguen los datos no borra lo ya avisado.
    if (!ahora.length && !cargado[k]) return;
    cargado[k] = true;
    todas[k] = ahora;
    try { localStorage.setItem('dp3-notif-avisadas', JSON.stringify(todas)); } catch (e) {}
    // La primera vez solo se toma nota; y con la app a la vista basta la campana.
    if (!antes || !activos() || !registro || !document.hidden) return;
    var nuevos = items.filter(function (it) { return antes.indexOf(clave(k, it)) < 0; });
    nuevos.slice(0, 3).forEach(function (it) {
      registro.showNotification(TITULO[k], { body: cuerpo(k, it), tag: clave(k, it), data: { app: APP[k] }, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png' });
    });
  };

  function iniciar() {
    pintar();
    var w = 0;
    (function c() {
      if (window.DPCloud && window.DPCloud.onAuth) {
        window.DPCloud.beforeLogout(desactivar);
        /* La suscripción puede caducar o cambiar: se vuelve a guardar en cada entrada. */
        window.DPCloud.onAuth(function (u) {
          if (u && u.email && activos()) suscripcion().then(function (s) { return s ? guardar(s) : localStorage.removeItem('dp3-push'); }).then(pintar).catch(function () {});
        });
      } else if (w < 12000) { w += 200; setTimeout(c, 200); }
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
