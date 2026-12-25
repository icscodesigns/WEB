// @ts-nocheck
// ============================================================
//  Supabase Edge Function:  aviso-presupuesto
//  Notificación al móvil/PC de cada presupuesto que entra por la web (Web Push), también con 3DProject cerrado.
//
//  POST {localizador}  → la llama «Configura tu proyecto» justo después de enviar la solicitud. Espera a que la
//                        solicitud esté en Firestore (pedidos_web) y avisa de todas las de las últimas 24 h que
//                        aún no se hayan avisado.
//  GET ?estado=1       → comprobación: claves de avisos y nº de dispositivos con avisos activados.
//
//  No acepta textos de quien la llama (salen de la solicitud guardada) y cada solicitud se avisa una sola vez,
//  así que no necesita contraseña. Usa las claves VAPID que crea push-3dproject (_servidor/vapid) y los
//  dispositivos de la cuenta del negocio (users/{FIREBASE_UID}/push).
//  Secretos (ya existen): FIREBASE_SERVICE_ACCOUNT, FIREBASE_UID.
// ============================================================
import webpush from "npm:web-push@3.6.7";

const FIREBASE_UID = Deno.env.get("FIREBASE_UID") ?? "";
const CONTACTO = "https://silab3d.com";
let CUENTA = null;
try { CUENTA = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT") ?? "null"); } catch (_) { CUENTA = null; }

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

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
const val = (v) => !v ? null : "stringValue" in v ? v.stringValue : "integerValue" in v ? Number(v.integerValue) : "doubleValue" in v ? v.doubleValue : "booleanValue" in v ? v.booleanValue : null;
const campos = (f) => Object.fromEntries(Object.entries(f ?? {}).map(([k, x]) => [k, val(x)]));

// Solo se envía a servicios de push conocidos: el destino lo guarda el navegador.
function destinoValido(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname);
  } catch (_) { return false; }
}
async function dispositivos() {
  if (!FIREBASE_UID) throw new Error("Falta FIREBASE_UID");
  const r = await fs(raiz() + "/users/" + FIREBASE_UID + "/push?pageSize=100");
  return (r?.documents ?? []).map((d) => ({ nombre: d.name, ...campos(d.fields) })).filter((d) => destinoValido(d.endpoint) && d.p256dh && d.auth);
}
async function claves() {
  const d = await fs(raiz() + "/_servidor/vapid");
  if (!d) throw new Error("Faltan las claves de avisos: actívalos una vez desde 3DProject");
  return campos(d.fields);
}
// Para el registro de la función (no se devuelve a quien llama): qué dispositivo es y por qué servicio de avisos va.
const equipoDe = (d) => {
  const ua = String(d.equipo ?? "");
  const so = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : "otro";
  const nav = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung" : /Firefox/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "?";
  return so + "/" + nav + " (" + new URL(d.endpoint).hostname + ", alta " + new Date(Number(d.at) || 0).toISOString().slice(0, 16) + ")";
};
async function enviar(d, v, aviso) {
  try {
    const r = await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(aviso), {
      vapidDetails: { subject: CONTACTO, publicKey: v.publica, privateKey: v.privada }, TTL: 86400, urgency: "high",
    });
    console.log("aviso entregado al servicio", r.statusCode, equipoDe(d), aviso.tag);
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) await fs(d.nombre, { method: "DELETE" }).catch(() => null);
    else console.warn("push", e.statusCode ?? e.message);
    return false;
  }
}

export function textoAviso(id, p) {
  const eur = typeof p.precio_web === "number" ? p.precio_web.toFixed(2).replace(".", ",") + " €" : "pendiente de revisión";
  return {
    title: "Nuevo presupuesto web",
    body: [p.cliente, p.descripcion, eur].map((x) => String(x ?? "").trim()).filter(Boolean).join(" · ").slice(0, 180),
    tag: "web:" + id, app: "pflow",
  };
}

async function recientes() {
  const desde = new Date(Date.now() - 24 * 3600_000).toISOString();
  const filas = await fs(raiz() + ":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: "pedidos_web" }],
    where: { fieldFilter: { field: { fieldPath: "creado" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: desde } } },
    orderBy: [{ field: { fieldPath: "creado" }, direction: "ASCENDING" }], limit: 50,
  } }) });
  return (filas ?? []).filter((f) => f.document).map((f) => ({ nombre: f.document.name, id: f.document.name.split("/").pop(), at: f.document.updateTime, ...campos(f.document.fields) }));
}

/* Marca la solicitud como avisada solo si nadie la ha tocado desde que se leyó: dos llamadas a la vez no repiten el aviso. */
async function reservar(p) {
  try {
    await fs(p.nombre + "?updateMask.fieldPaths=avisado_push_at&currentDocument.updateTime=" + encodeURIComponent(p.at),
      { method: "PATCH", body: JSON.stringify({ fields: { avisado_push_at: { integerValue: String(Date.now()) } } }) });
    return true;
  } catch (_) { return false; }
}

async function avisar(loc) {
  // La solicitud se guarda en Firestore justo después de responder a la web: se espera hasta que aparezca.
  if (loc) {
    for (let i = 0; i < 10; i++) {
      if (await fs(raiz() + "/pedidos_web/" + encodeURIComponent(loc))) break;
      await new Promise((ok) => setTimeout(ok, 1500));
    }
  }
  const pendientes = (await recientes()).filter((p) => !p.avisado_push_at);
  if (!pendientes.length) return { avisadas: 0, enviados: 0 };
  const lista = await dispositivos();
  if (!lista.length) return { avisadas: 0, enviados: 0, motivo: "sin dispositivos" };
  const v = await claves();
  let avisadas = 0, enviados = 0;
  for (const p of pendientes) {
    if (!await reservar(p)) continue;
    avisadas++;
    const aviso = textoAviso(p.id, p);
    for (const d of lista) if (await enviar(d, v, aviso)) enviados++;
  }
  return { avisadas, enviados };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method === "GET") {
      await claves();
      const lista = await dispositivos();
      for (const d of lista) console.log("dispositivo", equipoDe(d));
      return json({ ok: true, dispositivos: lista.length, recientes: (await recientes()).length });
    }
    if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
    const b = await req.json().catch(() => ({}));
    const loc = String(b.localizador ?? "").trim().toUpperCase().replace(/^#/, "");
    return json(await avisar(/^S3D-[A-Z0-9]{6}$/.test(loc) ? loc : ""));
  } catch (e) {
    console.error(e);
    return json({ error: "No se pudo avisar" }, 500);
  }
});
