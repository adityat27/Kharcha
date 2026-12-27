/* Kharcha: remembering everything on the phone first, then keeping the Google Sheet the same.
   Adding an expense never waits for the internet. Changes queue up in "ops" until the Sheet has them. */
(function () {
'use strict';
const NAME = 'kharcha', API = (window.KHARCHA && window.KHARCHA.API_URL) || '';
const blank = () => ({ entries: [], ops: [], rev: 0, set: { up: 0, pocket: 0, learn: {} }, key: '', seen: '', theme: 'dark', push: '' });
let S; try { S = { ...blank(), ...JSON.parse(localStorage.getItem(NAME) || '{}') }; } catch (_) { S = blank(); }
let tell = () => {}, busy = null, status = S.key ? 'ok' : 'local', full = false;
const save = () => { try { localStorage.setItem(NAME, JSON.stringify(S)); full = false; } catch (_) { full = true; } };
const uid = () => { const b = crypto.getRandomValues(new Uint8Array(12)); return 'k' + [...b].map((x) => (x % 36).toString(36)).join('') + Date.now().toString(36); };

async function call(body) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 30000);
  try {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(body), signal: stop.signal, credentials: 'omit' });
    if (!r.ok) return { error: 'server' };
    const text = await r.text(); try { return JSON.parse(text); } catch (_) { return { error: 'setup' }; } // a Google page instead of an answer
  } catch (_) { return { error: 'offline' }; } finally { clearTimeout(t); }
}

function put(e) { // add or change one expense
  const up = Math.max(Date.now(), (e.up || 0) + 1), x = { ...e, id: e.id || uid(), up }, i = S.entries.findIndex((o) => o.id === x.id);
  if (i < 0) S.entries.push(x); else S.entries[i] = x;
  S.ops = S.ops.filter((o) => o.id !== x.id).concat(x); save(); tell(); soon(); return x;
}
function drop(id) {
  const e = S.entries.find((o) => o.id === id); if (!e) return;
  S.entries = S.entries.filter((o) => o.id !== id); S.ops = S.ops.filter((o) => o.id !== id).concat({ id, up: Math.max(Date.now(), (e.up || 0) + 1), del: true }); save(); tell(); soon();
}
function settings(change) {
  let tz = 'Asia/Kolkata'; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (_) {}
  S.set = { ...S.set, ...change, tz, up: Math.max(Date.now(), S.set.up + 1) }; save(); tell(); soon();
}

let timer = 0; const soon = () => { clearTimeout(timer); timer = setTimeout(sync, 900); };
function sync() { if (!busy) busy = run().finally(() => { busy = null; }); return busy; }
async function run() {
  if (!API || !S.key) return;
  for (let round = 0; round < 12; round++) {
    const ops = S.ops.slice(0, 400), since = S.rev, key = S.key, r = await call({ a: 'sync', key, ops, since, set: S.set });
    if (key !== S.key) return;
    if (r.error) { status = r.error; if (r.error === 'key') { S.key = ''; save(); } tell(); return; }
    const sent = new Map(ops.map((o) => [o.id, o.up])); S.ops = S.ops.filter((o) => sent.get(o.id) !== o.up);
    const waiting = new Set(S.ops.map((o) => o.id)), mine = new Map(S.entries.map((e) => [e.id, e]));
    if (!since) for (const id of [...mine.keys()]) if (!waiting.has(id)) mine.delete(id); // a fresh copy of everything
    for (const e of r.rows) if (!waiting.has(e.id)) mine.set(e.id, e);
    for (const id of r.gone) if (!waiting.has(id)) mine.delete(id);
    S.entries = [...mine.values()]; S.rev = r.rev;
    if (r.set && r.set.up > S.set.up) S.set = { ...S.set, ...r.set };
    status = 'ok'; let again = S.ops.length > 0;
    if (!S.ops.length && S.entries.length !== r.count) { if (since) { S.rev = 0; again = true; } } // a row was removed by hand in the Sheet
    save(); tell(); if (!again) return;
  }
}
async function login(pass) {
  const r = await call({ a: 'login', pass }); if (r.error) return r.error;
  S.key = r.key; S.rev = 0; status = 'ok'; save(); tell(); sync(); return '';
}
function logout() { const theme = S.theme; S = { ...blank(), theme }; status = 'local'; save(); tell(); }

/* ---------- notifications ---------- */
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!API;
const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
async function pushOn() {
  if ((await Notification.requestPermission()) !== 'granted') return 'blocked';
  const k = await call({ a: 'push', key: S.key, want: 'key' }); if (k.error) return k.error;
  const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription();
  if (s && s.options.applicationServerKey && String(new Uint8Array(s.options.applicationServerKey)) !== String(bytes(k.pushKey))) { await s.unsubscribe(); s = null; }
  s = s || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(k.pushKey) });
  const j = s.toJSON(), r = await call({ a: 'push', key: S.key, end: S.push, hello: true, sub: { endpoint: s.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth } });
  if (r.error) return r.error; S.push = s.endpoint; save(); tell(); return '';
}
async function pushOff() {
  const end = S.push; S.push = ''; save(); tell();
  try { await call({ a: 'push', key: S.key, end }); const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (_) {}
}

window.Store = {
  get s() { return S; }, get status() { return status; }, get full() { return full; }, get online() { return !!API; }, listen: (f) => { tell = f; },
  put, drop, settings, sync, login, logout, canPush, pushOn, pushOff, keep: (o) => { Object.assign(S, o); save(); tell(); }
};
})();
