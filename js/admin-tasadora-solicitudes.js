/* ============================================================
   SILAB 3D · Panel admin › Tasadora › Proyectos de clientes
   Abre en la tasadora del panel el proyecto que un cliente envió desde
   «Configura tu proyecto»: descarga sus archivos de diseño (STL, STEP o 3MF)
   del bucket «solicitudes» y repite lo que eligió el cliente (tipo de
   proyecto, camas, modo, definición, refuerzo, densidad, color y medidas),
   para revisar el presupuesto con sus mismos datos.

   No cambia la tasadora ni el motor: los parámetros se marcan en los mismos
   controles que pulsaría el cliente, así el cálculo es exactamente el suyo.

   También se abre con un enlace directo: /admin/?solicitud=S3D-XXXXXX
   (con o sin «#»), que lleva a la pestaña Tasadora y carga esa solicitud.

   Lectura: tabla solicitudes_presupuesto (política «solicitudes: admin lee»).
   Archivos: con la política de supabase/solicitudes-admin.sql se descargan con
   la sesión del panel (sirve también con el bucket privado); si no, por su URL
   pública mientras el bucket sea público.
   ============================================================ */
import { OPCIONES } from './presupuesto-motor.js?v=20261002g';

const BUCKET = 'solicitudes';
const DIAS_ARCHIVOS = 180;               // limpiar-solicitudes borra los adjuntos a los 6 meses
const EXT_3D = ['stl', '3mf', 'step', 'stp'];
const svg = (d) => `<svg class="s3d-icon" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONO = {
  abrir: svg('<path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>'),
  recargar: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  enlace: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  cerrar: svg('<path d="M6 6l12 12M18 6 6 18"/>')
};
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (v) => Number(v).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const fmt = (v, d = 1) => Number(v).toLocaleString('es-ES', { maximumFractionDigits: d });
const fecha = (s) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const extDe = (n) => (String(n).split('.').pop() || '').toLowerCase();
const normLoc = (t) => { const m = String(t || '').toUpperCase().match(/S3D-[A-Z0-9]{6}/); return m ? m[0] : ''; };

// Mismo nombre que da la web al subir (configura-tu-proyecto.js › slugFileName y autorizar-subida › slug)
function slug(nombre) {
  const i = nombre.lastIndexOf('.'), ext = i > 0 ? nombre.slice(i + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) : '';
  const base = (i > 0 ? nombre.slice(0, i) : nombre).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'archivo';
  return base + (ext ? '.' + ext : '');
}
// «1797198248894-zg70y2-modulo-izquierdo.stl» → «modulo-izquierdo.stl»
const sinPrefijo = (ruta) => String(ruta).replace(/^\d{13}-[a-z0-9]{1,8}-/, '');

// Archivos de diseño de una solicitud, en el orden en que el cliente los subió a la tasadora
function archivosDe(s) {
  const rutas = ((s.archivos && s.archivos.rutas) || []).map(String).filter((r) => EXT_3D.includes(extDe(r)));
  const originales = (s.tasadora && s.tasadora.archivos) || [];
  const libres = [...rutas], lista = [];
  for (const nombre of originales) {
    const k = libres.findIndex((r) => sinPrefijo(r) === slug(nombre));
    if (k >= 0) lista.push({ ruta: libres.splice(k, 1)[0], nombre });
  }
  for (const r of libres) lista.push({ ruta: r, nombre: sinPrefijo(r) });
  return lista;
}

export const solicitudesClientes = {
  id: 'solicitudes-clientes',
  lugar: 'prueba',
  titulo: 'Abrir el proyecto de un cliente',
  montar(cuerpo, { sb, tasadora }) {
    cuerpo.className = 'adm-sol';
    cuerpo.innerHTML = `
      <div class="adm-sol__busca">
        <input type="search" data-buscar placeholder="Buscar por localizador, proyecto o cliente" aria-label="Buscar solicitudes">
        <button type="button" class="adm-sol__icono-btn" data-recargar title="Volver a leer las solicitudes" aria-label="Volver a leer las solicitudes">${ICONO.recargar}</button>
      </div>
      <ul class="adm-sol__lista" data-lista aria-live="polite"><li class="adm-sol__vacio pista">Cargando solicitudes…</li></ul>
      <div class="adm-sol__cargada" data-cargada hidden></div>
      <p class="pista adm-extra__estado" data-estado aria-live="polite"></p>`;
    const lista = cuerpo.querySelector('[data-lista]'), buscar = cuerpo.querySelector('[data-buscar]');
    const cargada = cuerpo.querySelector('[data-cargada]'), estadoEl = cuerpo.querySelector('[data-estado]');
    const estado = (t) => { estadoEl.textContent = t || ''; };
    let filas = [], abierta = null, ocupado = false;

    async function leer() {
      lista.innerHTML = '<li class="adm-sol__vacio pista">Cargando solicitudes…</li>';
      const { data, error } = await sb.from('solicitudes_presupuesto')
        .select('localizador, creado, cliente_nombre, proyecto_nombre, tipo, revision, precio, archivos:datos->archivos, tasadora:datos->tasadora, motivo:datos->>motivo')
        .eq('datos->archivos->>opcion', 'diseno')
        .order('creado', { ascending: false })
        .limit(80);
      if (error) { lista.innerHTML = `<li class="adm-sol__vacio pista">No se pudieron leer las solicitudes: ${esc(error.message)}</li>`; return; }
      filas = (data || []).map((s) => ({ ...s, ficheros: archivosDe(s) })).filter((s) => s.ficheros.length);
      pintar();
    }

    function pintar() {
      const q = buscar.value.trim().toLowerCase();
      const vis = filas.filter((s) => !q || [s.localizador, s.proyecto_nombre, s.cliente_nombre].some((t) => String(t || '').toLowerCase().includes(q)));
      if (!vis.length) {
        lista.innerHTML = `<li class="adm-sol__vacio pista">${filas.length ? 'Ninguna solicitud coincide con la búsqueda.' : 'Todavía no hay solicitudes con archivos de diseño.'}</li>`;
        return;
      }
      lista.innerHTML = vis.map((s) => {
        const caducada = Date.now() - new Date(s.creado).getTime() > DIAS_ARCHIVOS * 86400000;
        const n = s.ficheros.length, precio = s.precio != null ? eur(s.precio) : 'En revisión';
        return `<li class="adm-sol__fila${s.localizador === abierta ? ' activa' : ''}">
          <div class="adm-sol__info">
            <p class="adm-sol__titulo"><span class="adm-sol__loc">${esc(s.localizador)}</span> ${esc(s.proyecto_nombre || 'Sin nombre')}</p>
            <p class="adm-sol__meta">${esc(s.cliente_nombre || '')} · ${fecha(s.creado)} · ${n} ${n === 1 ? 'archivo' : 'archivos'} · <span class="${s.precio != null ? 'adm-sol__ok' : 'adm-sol__rev'}">${precio}</span></p>
          </div>
          <button type="button" class="btn adm-sol__abrir" data-abrir="${esc(s.localizador)}" ${caducada ? 'disabled title="Los archivos se borraron a los 6 meses"' : ''}>${ICONO.abrir}<span>${caducada ? 'Archivos borrados' : 'Abrir en tasadora'}</span></button>
        </li>`;
      }).join('');
    }

    async function descargar({ ruta, nombre }) {
      let blob = null;
      const r = await sb.storage.from(BUCKET).download(ruta);
      if (!r.error && r.data) blob = r.data;
      else {
        const url = sb.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) blob = await res.blob();
      }
      if (!blob) throw new Error('No se pudo descargar «' + nombre + '»');
      return new File([blob], nombre, { type: blob.type || 'application/octet-stream' });
    }

    // Marca un control de la tasadora como si lo pulsara el cliente
    const caja = () => document.getElementById('refTasadora');
    function marcarRadio(nombre, valor) {
      const i = (nombre === 'projectPieceType' ? document : caja()).querySelector(`input[name="${nombre}"][value="${valor}"]`);
      if (!i) return false;
      if (!i.checked) { i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); }
      return true;
    }
    function irACama(k) {
      const sig = document.getElementById('piSig');
      for (let n = 0; n < 60 && tasadora.actual() !== k; n++) sig.click();
    }
    async function esperarRecalculo() {
      await espera(450);   // la tasadora espera 350 ms antes de recalcular con medidas independientes
      const est = document.getElementById('piEstado');
      for (let n = 0; n < 200 && est && !est.hidden; n++) await espera(100);
    }
    const dimsInputs = () => ['piDimX', 'piDimY', 'piDimZ'].map((id) => document.getElementById(id));
    function escribirDim(inp, v) { inp.value = String(Math.round(v * 10) / 10); inp.dispatchEvent(new Event('input', { bubbles: true })); }

    async function abrir(loc) {
      if (ocupado) return;
      const sinAlm = (t) => String(t || '').replace(/^#/, '');
      const s = filas.find((x) => sinAlm(x.localizador) === sinAlm(loc));
      if (!s) { estado('No se encuentra la solicitud ' + loc + ' (o no tiene archivos de diseño).'); return; }
      ocupado = true;
      cuerpo.querySelectorAll('[data-abrir]').forEach((b) => { b.disabled = true; });
      const avisos = [];
      try {
        // 1. Tipo de proyecto (decide reajuste o revisión) antes de cargar
        if (s.tipo) marcarRadio('projectPieceType', s.tipo);
        // 2. Archivos, en el orden del cliente
        estado('Descargando ' + (s.ficheros.length === 1 ? 'el archivo' : 'los ' + s.ficheros.length + ' archivos') + ' de ' + s.localizador + '…');
        const files = [];
        for (const f of s.ficheros) {
          try { files.push(await descargar(f)); } catch (e) { avisos.push(e.message); }
        }
        if (!files.length) throw new Error(avisos.join('. ') || 'No hay archivos que abrir');
        estado('Abriendo en la tasadora…');
        await tasadora.cargar(files, false);
        const t = s.tasadora || {}, calc = t.calculo || null;
        // 3. Camas: se quitan las que el cliente quitó (mismo orden, por nombre)
        const deseadas = (t.detalle || []).map((d) => d.nombre);
        if (deseadas.length) {
          const camas = tasadora.camas(), quitar = [];
          let j = 0;
          camas.forEach((n, i) => { if (j < deseadas.length && n === deseadas[j]) j++; else quitar.push(i); });
          if (j === deseadas.length) for (const i of quitar.reverse()) tasadora.quitarCama(i);
          else avisos.push('Las camas no coinciden con las del cliente; se han dejado todas');
        }
        // 4. Parámetros del cliente
        const conf = (calc && calc.conf) || (t.laminado ? { ...t.laminado, colores: t.colores } : null);
        if (conf) {
          const actual = tasadora.resumen && tasadora.resumen();
          const lam = actual && actual.laminado;
          const distinto = !lam || ['definicion', 'pared', 'densidad', 'color'].some((g) => lam[g] !== conf[g]);
          if (t.modo === 'personalizado' || distinto) {
            marcarRadio('pi-modo', 'personalizado');
            for (const g of ['definicion', 'pared', 'densidad', 'color']) {
              if (conf[g] && !marcarRadio('pi-' + g, conf[g])) avisos.push('La opción «' + g + ': ' + conf[g] + '» ya no está disponible');
            }
            const sc = document.getElementById('piColores');
            if (conf.color === 'multi' && sc && conf.colores > 1) { sc.value = String(conf.colores); sc.dispatchEvent(new Event('change', { bubbles: true })); }
          }
        }
        // 5. Medidas finales de cada cama (incluido el posible reajuste que aceptó el cliente)
        const meds = calc && calc.camas ? calc.camas.map((c) => c.med) : (t.detalle || []).map((d) => d.medidas);
        if (meds.length === tasadora.camas().length && meds.every((m) => Array.isArray(m) && m.length === 3)) {
          const inps = dimsInputs();
          // Medidas a escala 1: las que muestra «Tamaño» personalizado antes de tocar nada
          const leerBase = (k) => { irACama(k); return inps.map((i) => parseFloat(i.value)); };
          let base = null;
          const cambia = meds.some((m, k) => {
            if (!base) { marcarRadio('pi-altura', 'personalizada'); base = []; }
            base[k] = leerBase(k);
            return m.some((v, i) => Math.abs(v / base[k][i] - 1) > 0.006);
          });
          if (!cambia) { if (base) marcarRadio('pi-altura', 'predeterminada'); }
          else {
            marcarRadio('pi-modo', 'personalizado');
            for (let k = 0; k < meds.length; k++) if (!base[k]) base[k] = leerBase(k);
            const razon = (k) => meds[k].map((v, i) => v / base[k][i]);
            const uniformes = [], libres = [];
            meds.forEach((m, k) => { const r = razon(k); (Math.max(...r) / Math.min(...r) - 1 < 0.01 ? uniformes : libres).push(k); });
            marcarRadio('pi-prop', 'si');
            for (const k of uniformes) { irACama(k); if (Math.abs(razon(k)[0] - 1) > 0.006) escribirDim(inps[0], meds[k][0]); }
            if (libres.length) {
              marcarRadio('pi-prop', 'no');
              for (const k of libres) { irACama(k); inps.forEach((inp, i) => escribirDim(inp, meds[k][i])); await esperarRecalculo(); }
            }
          }
          irACama(0);
        } else if (meds.length) avisos.push('No se han podido repetir las medidas del cliente');
        abierta = s.localizador;
        pintar();
        mostrarCargada(s, avisos);
        estado('');
        document.getElementById('refTasadora')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (e) {
        console.error(e);
        estado('No se pudo abrir ' + s.localizador + ': ' + (e.message || e));
      } finally {
        ocupado = false;
        pintar();
      }
    }

    // Cartel con lo que vio el cliente y lo que da ahora la tasadora (se actualiza al tocar parámetros)
    let observador = null;
    function mostrarCargada(s, avisos) {
      const t = s.tasadora || {}, c = (t.calculo && t.calculo.conf) || t.laminado || {};
      const rot = (g, v) => (OPCIONES[g] && OPCIONES[g][v] && OPCIONES[g][v].rotulo) || v || '—';
      const params = ['definicion', 'pared', 'densidad'].map((g) => rot(g, c[g])).join(' · ') + ' · ' + (c.color === 'multi' ? (c.colores || t.colores || 2) + ' colores' : 'Monocolor');
      const cliente = s.precio != null
        ? `${t.gramos != null ? fmt(t.gramos, 0) + ' g' : '—'} · ${t.tiempo || '—'} · <b>${eur(s.precio)}</b>`
        : `<span class="adm-sol__rev">En revisión</span>${s.motivo ? ' · ' + esc(s.motivo) : ''}`;
      const enlace = location.origin + '/admin/?solicitud=' + encodeURIComponent(s.localizador.replace('#', ''));
      cargada.hidden = false;
      cargada.innerHTML = `
        <div class="adm-sol__cab">
          <p><span class="adm-sol__loc">${esc(s.localizador)}</span> ${esc(s.proyecto_nombre || '')}</p>
          <button type="button" class="adm-sol__icono-btn" data-copiar title="Copiar el enlace directo a esta solicitud" aria-label="Copiar el enlace directo">${ICONO.enlace}</button>
          <button type="button" class="adm-sol__icono-btn" data-cerrar title="Ocultar" aria-label="Ocultar">${ICONO.cerrar}</button>
        </div>
        <dl class="adm-sol__datos">
          <div><dt>Cliente</dt><dd>${esc(s.cliente_nombre || '—')} · ${s.tipo === 'resistentes' ? 'Resistentes' : 'Artísticas'} · ${fecha(s.creado)}</dd></div>
          <div><dt>Eligió</dt><dd>${t.modo === 'personalizado' ? 'Personalizado' : 'Normal'} · ${esc(params)}</dd></div>
          <div><dt>Vio</dt><dd>${cliente}</dd></div>
          <div><dt>Ahora</dt><dd data-ahora>—</dd></div>
        </dl>
        ${avisos.length ? `<p class="adm-sol__aviso">${esc(avisos.join('. '))}.</p>` : ''}`;
      cargada.querySelector('[data-cerrar]').addEventListener('click', () => { cargada.hidden = true; });
      cargada.querySelector('[data-copiar]').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(enlace); estado('Enlace copiado: ' + enlace); } catch (_) { estado(enlace); }
      });
      const ahora = cargada.querySelector('[data-ahora]');
      const refrescar = () => {
        const r = tasadora.resumen && tasadora.resumen();
        ahora.innerHTML = !r ? '—' : r.revision ? '<span class="adm-sol__rev">Revisión manual</span>' + (r.motivoRevision ? ' · ' + esc(r.motivoRevision) : '')
          : `${fmt(r.gramos, 0)} g · ${esc(r.tiempo)}`;
      };
      refrescar();
      if (observador) observador.disconnect();
      const cifras = document.getElementById('piResultado') || document.getElementById('refTasadora');
      observador = new MutationObserver(() => requestAnimationFrame(refrescar));
      observador.observe(cifras, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    }

    lista.addEventListener('click', (e) => { const b = e.target.closest('[data-abrir]'); if (b) abrir(b.dataset.abrir); });
    buscar.addEventListener('input', pintar);
    cuerpo.querySelector('[data-recargar]').addEventListener('click', leer);

    // Enlace directo: /admin/?solicitud=S3D-XXXXXX
    const pedida = normLoc(new URLSearchParams(location.search).get('solicitud'));
    leer().then(() => {
      if (!pedida) return;
      buscar.value = pedida;
      pintar();
      abrir(pedida);
    });
  }
};
