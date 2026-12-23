// ============================================================
//  DPCloud  —  Capa de nube compartida de 3DProject (Firebase)
// ------------------------------------------------------------
//  Inicializa Firebase (Authentication + Firestore) y expone
//  una API sencilla en  window.DPCloud  para que TODAS las apps
//  del ecosistema la usen sin saber nada de Firebase.
//
//  No necesitas editar este archivo. Solo rellena
//  firebase-config.js siguiendo la guía.
// ============================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, setPersistence, browserLocalPersistence,
  signInWithEmailAndPassword, signInAnonymously, signOut, onAuthStateChanged,
  reauthenticateWithCredential, EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, doc,
  getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc,
  query, orderBy, where, limit, serverTimestamp, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, FIREBASE_LISTO } from "./firebase-config.js";

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db   = getFirestore(app);

// "ready" se resuelve cuando Firebase ha restaurado la sesión
// (así currentUser() ya es fiable antes de pedir datos).
const ready = new Promise((resolve) => {
  setPersistence(auth, browserLocalPersistence).catch(() => {}).then(() => {
    const unsub = onAuthStateChanged(auth, () => { unsub(); resolve(); });
  });
});
// Avisa a la portada de 3DProject (si la app va dentro de su visor) de que Firebase ya ha
// cargado: la animación de carga dura como mínimo 1 s y termina con este aviso.
ready.then(() => {
  window.__dpFirebaseListo = true;
  if (window.self !== window.top) { try { window.parent.postMessage({ __dp3: true, type: "appReady" }, "*"); } catch (e) {} }
});

// ── utilidades ──
function genCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)];
  return "S3D-" + s;
}
function ts(v) {
  try { return v && v.toDate ? v.toDate().toISOString() : (v || null); }
  catch (e) { return null; }
}
async function _steps(code) {
  const snap = await getDocs(query(collection(db, "orders", code, "steps"), orderBy("order_index", "asc")));
  return snap.docs.map(d => ({ id: d.id, order_id: code, ...d.data(), updated_at: ts(d.data().updated_at) }));
}

// ── SEPARACIÓN POR CUENTA ──
// Cada credencial tiene su propio 3DProject. Los datos por usuario ya cuelgan de users/{uid};
// las colecciones comunes (orders, presets, feedback) llevan el campo `owner` y se consultan
// SIEMPRE filtradas por él (las reglas de Firestore lo exigen).
const uid = () => (auth.currentUser && !auth.currentUser.isAnonymous) ? auth.currentUser.uid : null;
const mine = (nombre) => query(collection(db, nombre), where("owner", "==", uid()));
const millis = (v) => !v ? Date.now() : (v.toMillis ? v.toMillis() : (+new Date(v) || 0));

// Lo que las apps guardan en el navegador (no en la nube) también es de cada cuenta: al entrar
// otra distinta en el mismo dispositivo se aparta lo de la anterior y se recupera lo de la nueva.
const CLAVES_CUENTA = ["dp3-feedback", "dp3-notif-seen", "dp3-notif-avisadas", "dp3-launcher", "lab-recent",
  "dp3-linea-presets", "rb-resimgs", "dp3_billing", "dp3_billing_ts", "dp3_3dcalc", "dp3_3dcalc_ts",
  "bioflow6", "printflow_ts", "3dp_ev", "3dp_params", "planner_ts", "dp3-push"];
// Se usa Storage.prototype porque algunas apps sustituyen localStorage.getItem/setItem.
const LS = {
  get: (k) => Storage.prototype.getItem.call(localStorage, k),
  set: (k, v) => Storage.prototype.setItem.call(localStorage, k, v),
  del: (k) => Storage.prototype.removeItem.call(localStorage, k)
};
function cambiarCuentaLocal(nueva) {
  try {
    const anterior = LS.get("dp3-cuenta");
    if (anterior === nueva) return false;
    // La primera cuenta que entra en un dispositivo se queda con lo que ya había.
    if (!anterior) { LS.set("dp3-cuenta", nueva); LS.set("dp3-cuenta-inicial", nueva); return false; }
    CLAVES_CUENTA.forEach((k) => {
      const actual = LS.get(k);
      if (actual !== null) { LS.del(k); LS.set("dp3@" + anterior + ":" + k, actual); }
      const suyo = LS.get("dp3@" + nueva + ":" + k);
      if (suyo !== null) { LS.del("dp3@" + nueva + ":" + k); LS.set(k, suyo); }
    });
    try { sessionStorage.removeItem("dp3-admin-shared"); sessionStorage.removeItem("dp3-billing-import"); } catch (e) {}
    LS.set("dp3-cuenta", nueva);
    return true;
  } catch (e) { console.warn("[DPCloud] no se pudo separar los datos locales", e); return false; }
}
// Si cambia la cuenta, se recarga: nada de la anterior puede quedar en memoria ni escuchando.
// Mientras tanto, esta página (y las apps abiertas en ella) ya no puede escribir en la nube: lo que
// tenga en memoria es de la cuenta anterior y acabaría guardado en la nueva (p. ej. al descargarse).
let cuentaVista = null, cuentaPagina = null, recargando = false;
function cuentaDeLaPagina() {
  const u = auth.currentUser;
  if (!u || u.isAnonymous) return !!u;
  if (!cuentaPagina) cuentaPagina = u.uid;
  return !recargando && u.uid === cuentaPagina;
}
function exigirCuenta() { if (!cuentaDeLaPagina()) throw new Error("La sesión ha cambiado de cuenta: recargando."); }
// El dispositivo deja de recibir los avisos de la cuenta anterior (su suscripción caduca y el
// servidor la borra al primer envío fallido): la nueva cuenta los activa de nuevo si quiere.
async function soltarAvisos() {
  try {
    const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(new URL("../", import.meta.url).href);
    const s = r && r.pushManager && await r.pushManager.getSubscription();
    if (s) await s.unsubscribe();
  } catch (e) {}
}
onAuthStateChanged(auth, (u) => {
  if (!u || u.isAnonymous) return;
  if (!cuentaPagina) cuentaPagina = u.uid;
  const cambiada = cambiarCuentaLocal(u.uid);
  const otra = (cuentaVista && cuentaVista !== u.uid) || cuentaPagina !== u.uid;
  cuentaVista = u.uid;
  if (!(cambiada || otra) || recargando) return;
  recargando = true;
  // Se recarga la suite entera, también si quien lo detecta es una app dentro del visor.
  let destino = location;
  try { if (window.top !== window && window.top.location.origin === location.origin) destino = window.top.location; } catch (e) {}
  Promise.race([cambiada ? soltarAvisos() : Promise.resolve(), new Promise((r) => setTimeout(r, 1500))])
    .then(() => destino.reload());
});

// ── AVISOS DEL MÓVIL: dispositivos suscritos de ESTA cuenta ──
async function savePush(id, datos) {
  if (!uid()) throw new Error("sin sesión");
  exigirCuenta();
  await setDoc(doc(db, "users", uid(), "push", id), { ...datos, at: Date.now() });
}
async function deletePush(id) { if (uid()) await deleteDoc(doc(db, "users", uid(), "push", id)); }
async function idToken() { return uid() ? auth.currentUser.getIdToken() : null; }
// Antes de cerrar sesión, este dispositivo deja de recibir los avisos de la cuenta.
const antesDeSalir = [];
async function logout() {
  await Promise.race([
    Promise.all(antesDeSalir.map((f) => Promise.resolve().then(f).catch(() => {}))),
    new Promise((r) => setTimeout(r, 4000))
  ]);
  return signOut(auth);
}

// ── PEDIDOS (colección "orders"; el ID del documento ES el código) ──
async function listOrders() {
  if (!uid()) return [];
  // Se ordena aquí (no en la consulta) para no necesitar un índice compuesto en Firestore.
  const snap = await getDocs(mine("orders"));
  const orders = snap.docs.map(d => ({ id: d.id, ...d.data(), created_at: ts(d.data().created_at) }))
    .sort((a, b) => millis(b.created_at) - millis(a.created_at));
  // Adjuntar etapas para que el panel muestre el estado real.
  await Promise.all(orders.map(async o => { try { o.order_steps = await _steps(o.id); } catch (e) { o.order_steps = []; } }));
  return orders;
}
async function createOrder({ customer_email, customer_name, description, order_code }) {
  exigirCuenta();
  const code = order_code || genCode();
  await setDoc(doc(db, "orders", code), {
    order_code: code,
    owner: uid(),
    customer_email: customer_email || "",
    customer_name:  customer_name  || "",
    description:    description     || "",
    created_at: serverTimestamp()
  });
  return { id: code, order_code: code, customer_email, customer_name, description };
}
// Actualiza campos sueltos del pedido (lo usa 3DCalc para sincronizar su estado).
async function updateOrder(code, fields) {
  if (!code) return;
  await updateDoc(doc(db, "orders", code), { ...fields, updated_at: serverTimestamp() });
}
async function getOrderById(code) { return getOrderByCode(code); }
async function getOrderByCode(code) {
  const d = await getDoc(doc(db, "orders", code));
  if (!d.exists()) return null;
  return { id: d.id, ...d.data(), created_at: ts(d.data().created_at), order_steps: await _steps(code) };
}
async function addStep(code, { step_name, order_index }) {
  await addDoc(collection(db, "orders", code, "steps"), {
    step_name, order_index: Number.isFinite(order_index) ? order_index : 0,
    status: "pending", created_at: serverTimestamp(), updated_at: serverTimestamp()
  });
}
async function setStepStatus(code, stepId, status) {
  await updateDoc(doc(db, "orders", code, "steps", stepId), { status, updated_at: serverTimestamp() });
}
async function updateStep(code, stepId, fields) {
  await updateDoc(doc(db, "orders", code, "steps", stepId), { ...fields, updated_at: serverTimestamp() });
}
async function deleteStep(code, stepId) {
  await deleteDoc(doc(db, "orders", code, "steps", stepId));
}
async function deleteOrder(code) {
  try { const snap = await getDocs(collection(db, "orders", code, "steps")); await Promise.all(snap.docs.map(d => deleteDoc(d.ref))); } catch (e) {}
  await deleteDoc(doc(db, "orders", code));
}

// ── FEEDBACK ──
async function listFeedback() {
  if (!uid()) return [];
  const snap = await getDocs(mine("feedback"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.created || 0) - (a.created || 0));
}
async function addFeedback(d) {
  exigirCuenta();
  const ref = await addDoc(collection(db, "feedback"), {
    app: d.app, type: d.type, title: d.title, detail: d.detail || "",
    status: "active", created: Date.now(), owner: uid()
  });
  return ref.id;
}
async function updateFeedback(id, d) { await updateDoc(doc(db, "feedback", id), d); }
async function deleteFeedback(id)    { await deleteDoc(doc(db, "feedback", id)); }

// ── REAUTENTICACIÓN ──
// Comprueba la contraseña del usuario que tiene la sesión abierta SIN cambiar de sesión
// (se usa para confirmar cambios delicados, p. ej. la Configuración de 3DCalc).
// Resuelve {ok:true} si es correcta; si no, {ok:false, code, message}. Los invitados
// (sesión anónima, sin email) no pueden reautenticarse: devuelve code 'no-email'.
async function reauth(password) {
  const u = auth.currentUser;
  if (!u) return { ok: false, code: "no-user", message: "No hay ninguna sesión abierta." };
  if (!u.email) return { ok: false, code: "no-email", message: "Esta sesión no tiene correo (invitado): no se puede confirmar con contraseña." };
  if (!password) return { ok: false, code: "empty", message: "Escribe la contraseña." };
  try {
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, String(password)));
    return { ok: true };
  } catch (e) {
    const c = (e && e.code) || "error";
    const wrong = (c === "auth/wrong-password" || c === "auth/invalid-credential" || c === "auth/invalid-login-credentials");
    return { ok: false, code: c, message: wrong ? "Contraseña incorrecta." : (c === "auth/too-many-requests" ? "Demasiados intentos: espera un momento y vuelve a probar." : "No se pudo comprobar la contraseña (" + c + ").") };
  }
}

// ── ESTADO DE APPS (PrintFlow, 3DPlanner…) por usuario ──
async function loadState(appKey) {
  const u = auth.currentUser; if (!u) return null;
  const d = await getDoc(doc(db, "users", u.uid, "appState", appKey));
  return d.exists() ? d.data().data : null;
}
async function saveState(appKey, data, updated) {
  const u = auth.currentUser; if (!u) { console.warn("[DPCloud] saveState sin sesión:", appKey); return; }
  exigirCuenta();
  let clean; try { clean = JSON.parse(JSON.stringify(data)); } catch (e) { clean = data; }
  await setDoc(doc(db, "users", u.uid, "appState", appKey), { data: clean, updated: updated || Date.now() });
}
// Escucha en vivo del estado de una app (sincroniza entre dispositivos al instante)
function watchState(appKey, cb) {
  const u = auth.currentUser; if (!u) return function(){};
  try {
    return onSnapshot(doc(db, "users", u.uid, "appState", appKey),
      (snap) => { cb(snap.exists() ? snap.data() : null); },
      (err) => { console.warn("watchState " + appKey, err && err.message); });
  } catch (e) { return function(){}; }
}

// ── PLANTILLAS de etapas (colección "presets") ──
async function listPresets() {
  if (!uid()) return [];
  const snap = await getDocs(mine("presets"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.created || 0) - (b.created || 0));
}
async function createPreset({ name, steps }) {
  exigirCuenta();
  const ref = await addDoc(collection(db, "presets"), { name: name, steps: steps || [], created: Date.now(), owner: uid() });
  return ref.id;
}
async function deletePreset(id) { await deleteDoc(doc(db, "presets", id)); }

// ── Escuchas en vivo de colecciones (sincronización instantánea) ──
function watchOrders(cb) {
  if (!uid()) return function(){};
  try { return onSnapshot(mine("orders"),
    () => cb(), (err) => console.warn("watchOrders", err && err.message)); }
  catch (e) { return function(){}; }
}
// Como watchOrders, pero entrega los documentos (sin etapas): 3DCalc los usa para aplicar los cambios de estado hechos en 3DTracker.
function watchOrderDocs(cb) {
  if (!uid()) return function(){};
  try { return onSnapshot(mine("orders"),
    (snap) => { cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))); },
    (err) => console.warn("watchOrderDocs", err && err.message)); }
  catch (e) { return function(){}; }
}
function watchFeedback(cb) {
  if (!uid()) return function(){};
  try { return onSnapshot(mine("feedback"),
    () => cb(), (err) => console.warn("watchFeedback", err && err.message)); }
  catch (e) { return function(){}; }
}
function watchOrderByCode(code, cb) {
  try {
    const u1 = onSnapshot(doc(db, "orders", code), () => cb(), () => {});
    const u2 = onSnapshot(collection(db, "orders", code, "steps"), () => cb(), () => {});
    return function(){ try{u1();}catch(e){} try{u2();}catch(e){} };
  } catch (e) { return function(){}; }
}

// ── SOLICITUDES WEB (colección "pedidos_web") ──
// «Solicitar presupuesto» de la web crea un documento por solicitud (id = localizador sin «#»).
// 3DCalc los escucha mientras importado == false y, tras guardarlos como pedido, los marca importados.
// Solo con sesión de verdad: un invitado (anónimo) no escucha (las reglas exigen sesión).
function watchWebOrders(cb, onErr) {
  const u = auth.currentUser; if (!u || u.isAnonymous) return function(){};
  try {
    return onSnapshot(query(collection(db, "pedidos_web"), where("importado", "==", false)),
      (snap) => { cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))); },
      (err) => {
        // Las solicitudes de la web son del negocio: las demás cuentas no tienen acceso (no es un error).
        if (err && err.code === "permission-denied") return;
        console.warn("watchWebOrders", err && err.message); if (onErr) { try { onErr(err); } catch (e) {} } });
  } catch (e) { return function(){}; }
}
async function markWebOrderImported(id) {
  if (!id) return;
  await updateDoc(doc(db, "pedidos_web", id), { importado: true, importado_en: serverTimestamp() });
}

// Presupuestos de la web de los últimos 7 días (importados o no), para el aviso de la portada.
function watchWebRecientes(cb) {
  const u = auth.currentUser; if (!u || u.isAnonymous) return function(){};
  try {
    const desde = new Date(Date.now() - 7 * 864e5).toISOString();
    return onSnapshot(query(collection(db, "pedidos_web"), where("creado", ">=", desde), orderBy("creado", "desc"), limit(30)),
      (snap) => { cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))); },
      (err) => { if (!err || err.code !== "permission-denied") console.warn("watchWebRecientes", err && err.message); });
  } catch (e) { return function(){}; }
}

// ── COBROS (Bizum recibidos; los escribe el servidor) ──
// La clave personal la usa el móvil para reenviar las notificaciones: «uid.secreto».
async function claveCobros(nueva) {
  if (!uid()) throw new Error("sin sesión");
  exigirCuenta();
  const ref = doc(db, "users", uid(), "integraciones", "cobros");
  if (!nueva) { const d = await getDoc(ref); if (d.exists() && d.data().clave) return d.data().clave; }
  const azar = Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, "0")).join("");
  const clave = uid() + "." + azar;
  await setDoc(ref, { clave, creada: Date.now() });
  return clave;
}
function watchCobros(cb, onErr) {
  if (!uid()) return function(){};
  try {
    return onSnapshot(query(collection(db, "users", uid(), "cobros"), orderBy("at", "desc"), limit(200)),
      (snap) => { cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))); },
      (err) => { console.warn("watchCobros", err && err.message); if (onErr) onErr(err); });
  } catch (e) { return function(){}; }
}
async function deleteCobro(id) { exigirCuenta(); await deleteDoc(doc(db, "users", uid(), "cobros", id)); }
// Contabilidad: marca un Bizum como visto / pasado a contabilidad (campos visto, visto_en, asiento).
async function updateCobro(id, campos) { exigirCuenta(); await updateDoc(doc(db, "users", uid(), "cobros", id), campos || {}); }

window.DPCloud = {
  claveCobros, watchCobros, deleteCobro, updateCobro,
  ready, configured: FIREBASE_LISTO,
  login:  (email, pwd) => signInWithEmailAndPassword(auth, email, pwd),
  loginGuest: () => signInAnonymously(auth),
  logout,
  beforeLogout: (f) => antesDeSalir.push(f),
  savePush, deletePush, idToken,
  onAuth: (cb) => onAuthStateChanged(auth, cb),
  currentUser: () => auth.currentUser,
  reauth,
  listOrders, createOrder, updateOrder, getOrderById, getOrderByCode,
  addStep, setStepStatus, updateStep, deleteStep, deleteOrder,
  listFeedback, addFeedback, updateFeedback, deleteFeedback,
  loadState, saveState, watchState, watchOrders, watchOrderDocs, watchFeedback, watchOrderByCode,
  listPresets, createPreset, deletePreset,
  watchWebOrders, markWebOrderImported, watchWebRecientes
};
window.dispatchEvent(new Event("dpcloud-ready"));
