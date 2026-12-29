/* Kharcha: remembering everything on the phone first, then keeping the Google Sheet the same.
   Adding an expense never waits for the internet. Changes queue up in "ops" until the Sheet has them. */
(function () {
'use strict';
const C = window.Core, NAME = 'kharcha', API = (window.KHARCHA && window.KHARCHA.API_URL) || '', NEEDS = 3; // the version of the Google script this app needs
const blank = () => ({ entries: [], ops: [], rev: 0, set: { up: 0, pocket: 0, learn: {} }, key: '', seen: '', look: 'light', addLight: false, mochaDark: false, sort: 'new', push: '', script: 0, say: '' });
let S; try { S = { ...blank(), ...JSON.parse(localStorage.getItem(NAME) || '{}') }; } catch (_) { S = blank(); }
// Money a friend owes you that was never an expense. It is kept on the Sheet's hidden tab, which no total ever counts, and its id says which page it belongs to.
const lent = (e) => /^lent-/.test(e.id);
const tidy = (e) => (e.cat === 'Other' ? { ...e, cat: 'Entertainment' } : e); // the old name of a category
S.entries = S.entries.map(tidy); S.ops = S.ops.map(tidy);
let tell = () => {}, busy = null, status = S.key ? 'ok' : 'local', full = false, second = false, seenList = null;
const save = () => { seenList = null; try { localStorage.setItem(NAME, JSON.stringify(S)); full = false; } catch (_) { full = true; } };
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
  const fail = (r) => { status = r.error; if (r.error === 'key') { S.key = ''; save(); } tell(); };
  if (S.script < NEEDS) { // an older script would lose who owes you, so nothing is sent until it has been updated
    const key = S.key, r = await call({ a: 'sync', key, ops: [], since: 1e15 }); if (key !== S.key) return; if (r.error) return fail(r);
    if ((r.v || 0) < NEEDS) { status = 'script'; tell(); return; } S.script = r.v; S.rev = 0; save();
  }
  for (let round = 0; round < 12; round++) {
    const ops = S.ops.slice(0, 400), since = S.rev, key = S.key, r = await call({ a: 'sync', key, ops, since, set: S.set });
    if (key !== S.key) return; if (r.error) return fail(r);
    const sent = new Map(ops.map((o) => [o.id, o.up])); S.ops = S.ops.filter((o) => sent.get(o.id) !== o.up);
    const waiting = new Set(S.ops.map((o) => o.id)), had = new Map(S.entries.map((e) => [e.id, e])), mine = new Map(had);
    if (!since) for (const id of [...mine.keys()]) if (!waiting.has(id)) mine.delete(id); // a fresh copy of everything
    for (const e of r.rows) if (!waiting.has(e.id)) { const o = had.get(e.id); mine.set(e.id, o && o.at ? { ...e, at: o.at } : e); }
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
  S.key = r.key; S.rev = 0; S.script = 0; status = 'ok'; save(); tell(); sync(); return '';
}
function logout() { const { look, addLight, mochaDark, sort } = S; S = { ...blank(), look, addLight, mochaDark, sort }; status = 'local'; save(); tell(); }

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

async function makeKey() { const key = S.key, r = await call({ a: 'sayKey', key }); if (r.error) return r.error; if (key !== S.key) return 'key'; S.say = r.sayKey; save(); return ''; } // for the Action button: it can only add, and undo what it just added

window.Data = {
  get today() { return C.of(new Date()); },
  get list() { return seenList || (seenList = S.entries.filter((e) => !lent(e) && !!e.sec === second)); }, // only ever one page at a time
  get lent() { return S.entries.filter((e) => lent(e) && /^lent-s/.test(e.id) === second); },
  lend: (who, amt, name, cur = 'INR') => put({ id: (second ? 'lent-s' : 'lent-n') + uid(), d: C.of(new Date()), name, cat: 'Entertainment', amt, cur, pay: cur === 'USD' ? 'Apple Card' : 'UPI', owed: [{ who, amt, paid: false }], sec: true, at: Date.now() }),
  get second() { return second; }, set second(on) { second = !!on; seenList = null; },
  listen: (f) => { tell = f; },
  add: (e) => put({ ...e, sec: second, at: Date.now() }),
  restore: (e) => put({ ...e, id: (/^lent-[sn]/.test(e.id) ? e.id.slice(0, 6) : '') + uid(), up: 0, at: e.at || Date.now() }), // a deleted id stays deleted, so it comes back under a new one
  change: (id, with_) => { const e = S.entries.find((o) => o.id === id); if (e) put({ ...e, ...with_ }); }, drop,
  get look() { return S.look; }, set look(v) { S.look = v; save(); }, get pocket() { return S.set.pocket; }, set pocket(n) { settings({ pocket: n }); },
  get prints() { return !!S.set.prints; }, set prints(v) { settings({ prints: !!v }); }, get repeats() { return S.set.repeats || []; }, set repeats(l) { settings({ repeats: l }); },
  get addLight() { return !!S.addLight; }, set addLight(v) { S.addLight = !!v; save(); }, get mochaDark() { return !!S.mochaDark; }, set mochaDark(v) { S.mochaDark = !!v; save(); }, get sort() { return S.sort || 'new'; }, set sort(v) { S.sort = v; save(); },
  get seen() { return S.seen; }, set seen(d) { S.seen = d; save(); },
  get online() { return !!API; }, get signedIn() { return !!S.key; }, get status() { return status; }, get full() { return full; }, get waiting() { return S.ops.length; }, get pushed() { return !!S.push; },
  get link() { return API; }, get sayKey() { return S.say || ''; }, makeKey,
  sync, login, logout, canPush, pushOn, pushOff
};
})();
