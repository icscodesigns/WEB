// ============================================================
//  Supabase Edge Function:  aviso-seguimiento
//  Web de seguimiento (silab3d.com/pedidos/): cuando un cliente consulta su código.
//
//  1. Lee el pedido de 3DTracker en Firestore (orders/{código}) con la cuenta de servicio.
//  2. Calcula su categoría igual que 3DCalc/3DTracker (calc_status; sin él, activo salvo que
//     todas sus etapas estén hechas).
//  3. Si el pedido está ACTIVO, envía un email a SILAB3D (Resend) avisando de que el cliente ha
//     consultado el seguimiento. Para no repetir avisos, como mucho uno cada AVISO_HORAS horas por
//     pedido (se guarda la hora del último en orders/{código}.aviso_seguimiento_at).
//  4. Responde { estado: 'activo' | 'pendiente' | 'finalizado' | 'rechazado' | null, avisado }.
//
//  Secretos (ya existen): RESEND_API_KEY, FIREBASE_SERVICE_ACCOUNT.
//  Opcionales: DEST_EMAIL (silab3d@gmail.com), FROM_EMAIL, AVISO_HORAS (6).
// ============================================================

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const DEST_EMAIL = Deno.env.get("DEST_EMAIL") ?? "silab3d@gmail.com";
const FROM_EMAIL = Deno.env.get("FROM_EMAIL") ?? "SILAB 3D <onboarding@resend.dev>";
const AVISO_HORAS = Number(Deno.env.get("AVISO_HORAS") ?? "6") || 6;
let CUENTA: { project_id: string; client_email: string; private_key: string } | null = null;
try { CUENTA = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT") ?? "null"); } catch (_) { CUENTA = null; }

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/* ---------- Firestore con la cuenta de servicio ---------- */
let tokenFb: { v: string; exp: number } | null = null;
const b64url = (b: ArrayBuffer | string) => btoa(typeof b === "string" ? b : String.fromCharCode(...new Uint8Array(b))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
async function tokenFirebase(): Promise<string> {
  if (!CUENTA) throw new Error("Falta el secreto FIREBASE_SERVICE_ACCOUNT");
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
const raizFs = () => `projects/${CUENTA?.project_id}/databases/(default)/documents`;
async function fs(ruta: string, init: RequestInit = {}) {
  const r = await fetch("https://firestore.googleapis.com/v1/" + ruta, {
    ...init, headers: { Authorization: "Bearer " + await tokenFirebase(), "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Firestore " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}
// deno-lint-ignore no-explicit-any
const str = (f: any, k: string) => f?.[k]?.stringValue ?? "";
// deno-lint-ignore no-explicit-any
const numv = (f: any, k: string) => Number(f?.[k]?.integerValue ?? f?.[k]?.doubleValue ?? 0) || 0;

/* Misma regla que 3dproject/firebase/order-states.js (keyOf). */
async function categoria(codigo: string, f: Record<string, unknown>): Promise<string> {
  const s = str(f, "calc_status");
  if (s === "archivado") return "finalizado";
  if (["activo", "pendiente", "finalizado", "rechazado"].includes(s)) return s;
  const pasos = await fs(raizFs() + "/orders/" + encodeURIComponent(codigo) + "/steps?pageSize=100");
  // deno-lint-ignore no-explicit-any
  const docs: any[] = pasos?.documents ?? [];
  const hechos = docs.length > 0 && docs.every((d) => str(d.fields, "status") === "done");
  return hechos ? "finalizado" : "activo";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  let codigo = "";
  try { codigo = String((await req.json())?.code ?? "").trim().toUpperCase().replace(/^#/, ""); } catch (_) { codigo = ""; }
  if (!/^(S3D|3DP)-[A-Z0-9]{6,20}$/.test(codigo)) return json({ error: "Código no válido" }, 400);

  try {
    const doc = await fs(raizFs() + "/orders/" + encodeURIComponent(codigo));
    if (!doc) return json({ estado: null, avisado: false });
    const f = doc.fields ?? {};
    const estado = await categoria(codigo, f);
    if (estado !== "activo") return json({ estado, avisado: false });

    const ultimo = numv(f, "aviso_seguimiento_at");
    if (ultimo && Date.now() - ultimo < AVISO_HORAS * 3600_000) return json({ estado, avisado: false, motivo: "reciente" });
    if (!RESEND_API_KEY) return json({ estado, avisado: false, motivo: "sin RESEND_API_KEY" });

    const cliente = str(f, "customer_name") || "Cliente";
    const desc = str(f, "description");
    const html = `
      <h2>Consulta de seguimiento</h2>
      <p>El cliente con número de seguimiento <strong>#${esc(codigo)}</strong> ha solicitado un seguimiento del pedido.</p>
      <table cellpadding="6" style="border-collapse:collapse">
        <tr><td><strong>Cliente</strong></td><td>${esc(cliente)}</td></tr>
        ${desc ? `<tr><td><strong>Pedido</strong></td><td>${esc(desc)}</td></tr>` : ""}
        <tr><td><strong>Estado</strong></td><td>Activo</td></tr>
        <tr><td><strong>Fecha</strong></td><td>${esc(new Date().toLocaleString("es-ES", { timeZone: "Europe/Madrid" }))}</td></tr>
      </table>
      <p><a href="https://silab3d.com/pedidos/?code=${encodeURIComponent(codigo)}">Ver el seguimiento</a></p>`;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM_EMAIL, to: [DEST_EMAIL], subject: `Seguimiento solicitado · #${codigo} · ${cliente}`, html }),
    });
    if (!r.ok) return json({ estado, avisado: false, motivo: "resend " + r.status }, 200);

    // Hora del último aviso (solo ese campo: no toca el resto del pedido)
    await fs(raizFs() + "/orders/" + encodeURIComponent(codigo) + "?updateMask.fieldPaths=aviso_seguimiento_at", {
      method: "PATCH", body: JSON.stringify({ fields: { aviso_seguimiento_at: { integerValue: String(Date.now()) } } }),
    }).catch(() => null);
    return json({ estado, avisado: true });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e).slice(0, 200) }, 500);
  }
});
