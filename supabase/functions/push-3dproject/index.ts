// @ts-nocheck
// ============================================================
//  Supabase Edge Function:  push-3dproject
//  Avisos del móvil de 3DProject (Web Push), también con la app cerrada.
//
//  GET                      → { publicKey }  (crea las claves VAPID la primera vez)
//  GET ?autotest=1          → comprueba que el cifrado y el envío funcionan
//  POST {accion:"revisar"}  → mira las reposiciones nuevas de 3DStock y avisa a cada cuenta
//                             de SUS filamentos favoritos. La llama el workflow sunlu-watch.
//  POST {accion:"probar", idToken} → aviso de prueba a los dispositivos de quien lo pide
//  POST ?accion=bizum       → una notificación de Revolut reenviada desde el móvil (MacroDroid).
//                             Cabecera x-clave: la clave personal de la app «Cobros»; cuerpo: el texto
//                             de la notificación. Solo se guardan los «X te ha enviado Y €».
//  POST {accion:"migrar"}   → pone "owner" (la cuenta del negocio) a pedidos, plantillas y
//                             feedback anteriores a la separación por cuentas. Repetible.
//
//  No acepta contenido de quien la llama: los textos salen de los datos publicados, así que
//  no necesita contraseña. Las claves VAPID se guardan en Firestore (_servidor/vapid), que las
//  reglas no dejan leer ni escribir a ningún navegador.
//
//  Secretos (ya existen): FIREBASE_SERVICE_ACCOUNT, FIREBASE_UID.
// ============================================================
import webpush from "npm:web-push@3.6.7";

const FIREBASE_UID = Deno.env.get("FIREBASE_UID") ?? "";
const API_KEY_WEB = "AIzaSyDBbAPi0QSDcIy_TZ9TkxMcVdo7Ji4x8Ac"; // la misma que usa la web (es pública)
const CAMBIOS_URL = Deno.env.get("CAMBIOS_URL") ?? "https://silab3d.com/3dproject/data/sunlu/changes.json";
const CAMBIOS_REPO = Deno.env.get("CAMBIOS_REPO") ?? "https://raw.githubusercontent.com/icsdesigns/WEB/main/3dproject/data/sunlu/changes.json";
const CONTACTO ="https://silab3d.com";
let CUENTA = null;
try { CUENTA = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT") ?? "null"); } catch (_) { CUENTA = null; }

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

/* ---------- Firestore por REST con la cuenta de servicio ---------- */
let tokenFb = null;
const b64url = (b) => btoa(typeof b === "string" ? b : String.fromCharCode(...new Uint8Array(b))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
async function tokenFirebase() {
  if (!CUENTA) throw new Error("Falta FIREBASE_SERVICE_ACCOUNT");
  if (tokenFb && tokenFb.exp > Date.now() + 60_000) return tokenFb.v;
  const ahora = Math.floor(Date.now() / 1000);
  const cab = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const cuerpo = b64url(JSON.stringify({ iss: CUENTA.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: "https://oauth2.googleapis.com/token", iat: ahora, exp: ahora + 3600 }));
  const pem = CUENTA.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const clave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", clave, new TextEncoder().encode(cab + "." + cuerpo));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + cab + "." + cuerpo + "." + b64url(firma),
  });
  const d = await r.json();
  if (!d.access_token) throw new Error("Token de Firebase: " + (d.error_description ?? d.error ?? r.status));
  tokenFb = { v: d.access_token, exp: Date.now() + (d.expires_in ?? 3600) * 1000 };
  return tokenFb.v;
}
const raiz = () => `projects/${CUENTA?.project_id}/databases/(default)/documents`;
async function fs(ruta, init = {}) {
  const r = await fetch("https://firestore.googleapis.com/v1/" + ruta, {
    ...init, headers: { Authorization: "Bearer " + await tokenFirebase(), "Content-Type": "application/json" },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Firestore " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}
function deFs(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("arrayValue" in v) return (v.arrayValue.values ?? []).map(deFs);
  if ("mapValue" in v) return campos(v.mapValue.fields);
  return null;
}
const campos = (f) => Object.fromEntries(Object.entries(f ?? {}).map(([k, x]) => [k, deFs(x)]));
const texto = (s) => ({ stringValue: String(s) });

/* ---------- Claves VAPID y cuenta del negocio ---------- */
let vapid = null;
async function claves() {
  if (vapid) return vapid;
  const ruta = raiz() + "/_servidor/vapid";
  let d = await fs(ruta);
  if (!d) {
    const k = webpush.generateVAPIDKeys();
    // currentDocument.exists=false: si dos llamadas coinciden, solo una crea las claves.
    await fs(ruta + "?currentDocument.exists=false", { method: "PATCH", body: JSON.stringify({ fields: { publica: texto(k.publicKey), privada: texto(k.privateKey) } }) }).catch(() => null);
    d = await fs(ruta);
  }
  vapid = campos(d.fields);
  return vapid;
}
async function fijarPrincipal() {
  if (!FIREBASE_UID) throw new Error("Falta FIREBASE_UID");
  await fs(raiz() + "/_servidor/principal", { method: "PATCH", body: JSON.stringify({ fields: { uid: texto(FIREBASE_UID) } }) });
}

/* ---------- Envío ---------- */
// Solo se envía a servicios de push conocidos: el destino lo guarda el navegador de cada usuario.
function destinoValido(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname);
  } catch (_) { return false; }
}
async function dispositivos() {
  const filas = await fs(raiz() + ":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "push", allDescendants: true }], limit: 500 } }) });
  const todos = (filas ?? []).filter((f) => f.document).map((f) => {
    const nombre = f.document.name;
    const m = nombre.match(/\/users\/([^/]+)\/push\//);
    return m ? { nombre, uid: m[1], ...campos(f.document.fields) } : null;
  }).filter((d) => d && destinoValido(d.endpoint) && d.p256dh && d.auth);
  // Un mismo dispositivo solo pertenece a la última cuenta que lo registró: si otra cuenta entró
  // después en él sin cerrar sesión la anterior, la anterior deja de recibir avisos ahí.
  const ultimo = new Map();
  for (const d of todos) {
    const previo = ultimo.get(d.endpoint);
    if (!previo || (Number(d.at) || 0) > (Number(previo.at) || 0)) ultimo.set(d.endpoint, d);
  }
  for (const d of todos) if (ultimo.get(d.endpoint) !== d) await fs(d.nombre, { method: "DELETE" }).catch(() => null);
  return [...ultimo.values()];
}
async function enviar(d, aviso) {
  const v = await claves();
  try {
    await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(aviso), {
      vapidDetails: { subject: CONTACTO, publicKey: v.publica, privateKey: v.privada }, TTL: 86400, urgency: "high",
    });
    return true;
  } catch (e) {
    // 404/410: el dispositivo ya no existe (app desinstalada o permiso retirado).
    if (e.statusCode === 404 || e.statusCode === 410) await fs(d.nombre, { method: "DELETE" }).catch(() => null);
    else console.warn("push", e.statusCode ?? e.message);
    return false;
  }
}

/* ---------- Reposiciones de 3DStock ---------- */
async function revisar() {
  // Los commits del vigilante llevan [skip ci] y GitHub Pages puede tardar en publicarlos: se mira
  // también la copia del repositorio y se usa la más reciente de las dos.
  const leer = (u) => fetch(u + "?t=" + Date.now(), { cache: "no-store" })
    .then((r) => r.ok ? r.json() : null).then((j) => Array.isArray(j) ? j : null).catch(() => null);
  const tope = (l) => l ? Math.max(0, ...l.map((c) => c.ts || 0)) : -1;
  const copias = await Promise.all([leer(CAMBIOS_URL), leer(CAMBIOS_REPO)]);
  const cambios = tope(copias[1]) > tope(copias[0]) ? copias[1] : copias[0];
  if (!cambios) throw new Error("changes.json no disponible");
  if (!Array.isArray(cambios) || !cambios.length) return { nuevas: 0, enviados: 0 };
  const maximo = Math.max(...cambios.map((c) => c.ts || 0));
  const rutaEstado = raiz() + "/_servidor/push_estado";
  const estado = await fs(rutaEstado);
  const desde = estado ? Number(campos(estado.fields).ultimo) || 0 : null;
  const marcar = () => fs(rutaEstado, { method: "PATCH", body: JSON.stringify({ fields: { ultimo: { integerValue: String(maximo) } } }) });
  // La primera vez solo se apunta el punto de partida: nada de avisar del historial.
  if (desde === null) { await marcar(); return { nuevas: 0, enviados: 0, inicio: true }; }
  const nuevas = cambios.filter((c) => c.type === "repuesto" && (c.ts || 0) > desde);
  if (maximo > desde) await marcar();
  if (!nuevas.length) return { nuevas: 0, enviados: 0 };

  const porCuenta = new Map();
  for (const d of await dispositivos()) porCuenta.set(d.uid, [...(porCuenta.get(d.uid) ?? []), d]);
  let enviados = 0;
  for (const [uid, lista] of porCuenta) {
    const doc = await fs(raiz() + "/users/" + uid + "/appState/3dstock");
    let data = deFs(doc?.fields?.data);
    if (typeof data === "string") { try { data = JSON.parse(data); } catch (_) { data = null; } }
    const vigilados = data?.watch ?? {};
    const suyas = [...new Map(nuevas.filter((c) => vigilados[String(c.vid)]).map((c) => [String(c.vid), c])).values()];
    if (!suyas.length) continue;
    const avisos = suyas.length <= 3
      ? suyas.map((c) => ({ title: "Filamento repuesto", body: c.variant || c.product || "", tag: "stock:" + c.vid, app: "stock" }))
      : [{ title: suyas.length + " filamentos repuestos", body: suyas.map((c) => c.variant).slice(0, 4).join(" · "), tag: "stock:varios", app: "stock" }];
    for (const d of lista) for (const a of avisos) if (await enviar(d, a)) enviados++;
  }
  return { nuevas: nuevas.length, enviados };
}

/* ---------- Cobros por Bizum (notificación de Revolut reenviada desde el móvil) ---------- */
export function leerBizum(cuerpo) {
  const lineas = String(cuerpo ?? "").slice(0, 600).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const re = /^[^\p{L}\p{N}]*(.{1,80}?)\s+te\s+ha\s+enviado\s+(€\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:[,.](\d{1,2}))?(?!\d)\s*(€|eur)?/iu;
  // Primero cada línea suelta y después todo junto (nombre en el título y el resto en el texto).
  for (const linea of [...lineas, lineas.join(" ")]) {
    const m = linea.match(re);
    if (!m || !(m[2] || m[5])) continue;
    // «Revolut» delante (título de la notificación unido al texto) no es quien envía.
    const de = m[1].replace(/^revolut(?:[\s:·-]+|$)/i, "").trim();
    const importe = Number(m[3].replace(/\./g, "") + "." + (m[4] ?? "0"));
    if (de && importe > 0) return { de, importe };
  }
  return null;
}
async function sha(t) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))), (x) => x.toString(16).padStart(2, "0")).join("");
}
async function bizum(clave, cuerpo) {
  // La clave es «uid.secreto»: dice de quién es sin tener que buscar entre todas las cuentas.
  const [uid, secreto] = String(clave ?? "").trim().split(".");
  if (!/^[A-Za-z0-9]{6,128}$/.test(uid ?? "") || !/^[a-f0-9]{32,64}$/.test(secreto ?? "")) return json({ error: "Clave no válida" }, 401);
  const doc = await fs(raiz() + "/users/" + uid + "/integraciones/cobros");
  const guardada = doc?.fields?.clave?.stringValue ?? "";
  if (!guardada || await sha(guardada) !== await sha(String(clave).trim())) return json({ error: "Clave no válida" }, 401);
  const cobro = leerBizum(cuerpo);
  if (!cobro) return json({ guardado: false, motivo: "no es un «te ha enviado»" });
  // El móvil puede repetir la misma notificación: mismo nombre e importe en 2 minutos cuenta una vez.
  const ahora = Date.now();
  const huella = cobro.de.toLowerCase() + "|" + cobro.importe + "|";
  const id = (await sha(huella + Math.floor(ahora / 120_000))).slice(0, 32);
  const base = raiz() + "/users/" + uid + "/cobros/";
  if (await fs(base + (await sha(huella + (Math.floor(ahora / 120_000) - 1))).slice(0, 32))) return json({ guardado: false, motivo: "repetido" });
  try {
    await fs(base + id + "?currentDocument.exists=false", { method: "PATCH", body: JSON.stringify({ fields: { de: texto(cobro.de), importe: { doubleValue: cobro.importe }, at: { integerValue: String(ahora) } } }) });
  } catch (e) {
    if (/Firestore (400|409)/.test(e.message)) return json({ guardado: false, motivo: "repetido" });
    throw e;
  }
  const aviso = { title: "Bizum recibido", body: cobro.de + " · " + cobro.importe.toFixed(2).replace(".", ",") + " €", tag: "cobro:" + id, app: "cobros" };
  let enviados = 0;
  for (const d of (await dispositivos()).filter((x) => x.uid === uid)) if (await enviar(d, aviso)) enviados++;
  return json({ guardado: true, enviados });
}

/* ---------- Datos anteriores a la separación por cuentas ---------- */
async function migrar() {
  await fijarPrincipal();
  const hecho = {};
  for (const col of ["orders", "presets", "feedback"]) {
    let token = "", n = 0, total = 0;
    do {
      const pagina = await fs(raiz() + "/" + col + "?pageSize=300&mask.fieldPaths=owner" + (token ? "&pageToken=" + encodeURIComponent(token) : ""));
      for (const d of pagina?.documents ?? []) {
        total++;
        if (d.fields?.owner) continue;
        await fs(d.name + "?updateMask.fieldPaths=owner&currentDocument.exists=true", { method: "PATCH", body: JSON.stringify({ fields: { owner: texto(FIREBASE_UID) } }) });
        n++;
      }
      token = pagina?.nextPageToken ?? "";
    } while (token);
    hecho[col] = { total, marcados: n };
  }
  return hecho;
}

/* ---------- Aviso de prueba ---------- */
async function probar(idToken) {
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + API_KEY_WEB, {
    method: "POST", headers: { "Content-Type": "application/json", Referer: "https://silab3d.com/" }, body: JSON.stringify({ idToken }),
  });
  const uid = r.ok ? (await r.json()).users?.[0]?.localId : null;
  if (!uid) return json({ error: "Sesión no válida" }, 401);
  let enviados = 0;
  for (const d of (await dispositivos()).filter((x) => x.uid === uid))
    if (await enviar(d, { title: "3DProject", body: "Los avisos funcionan en este dispositivo.", tag: "prueba" })) enviados++;
  return json({ enviados });
}

async function autotest() {
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const p256dh = b64url(await crypto.subtle.exportKey("raw", par.publicKey));
  const auth = b64url(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const v = await claves();
  try {
    const r = await webpush.sendNotification({ endpoint: "https://fcm.googleapis.com/fcm/send/autotest", keys: { p256dh, auth } }, "{}",
      { vapidDetails: { subject: CONTACTO, publicKey: v.publica, privateKey: v.privada }, TTL: 0 });
    return { estado: r.statusCode };
  } catch (e) {
    return { estado: e.statusCode ?? null, detalle: String(e.body ?? e.message).slice(0, 200) };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method === "GET") {
      if (new URL(req.url).searchParams.has("autotest")) return json(await autotest());
      return json({ publicKey: (await claves()).publica });
    }
    if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
    if (new URL(req.url).searchParams.get("accion") === "bizum") return await bizum(req.headers.get("x-clave"), await req.text());
    const b = await req.json().catch(() => ({}));
    if (b.accion === "revisar") return json(await revisar());
    if (b.accion === "migrar") return json(await migrar());
    if (b.accion === "probar") return await probar(String(b.idToken ?? ""));
    return json({ error: "Acción desconocida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String(e?.message ?? e).slice(0, 200) }, 500);
  }
});
