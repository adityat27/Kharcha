/* Kharcha, view only: what this phone was last sent. It can ask to see, and has no way to add, change or remove. */
(function () {
'use strict';
const C = window.Core, NAME = 'kharcha-view', API = (window.KHARCHA && window.KHARCHA.API_URL) || '';
const blank = () => ({ rows: [], mark: '', prints: false, key: '', seen: '', look: 'light', sort: 'new', when: 0 });
let S; try { S = { ...blank(), ...JSON.parse(localStorage.getItem(NAME) || '{}') }; } catch (_) { S = blank(); }
let tell = () => {}, busy = null, status = S.key ? 'ok' : 'local', asked = 0, list = null;
const save = () => { list = null; try { localStorage.setItem(NAME, JSON.stringify(S)); } catch (_) {} };

async function call(body) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 30000);
  try {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(body), signal: stop.signal, credentials: 'omit' }); if (!r.ok) return { error: 'server' };
    const text = await r.text(); try { return JSON.parse(text); } catch (_) { return { error: 'setup' }; }
  } catch (_) { return { error: 'offline' }; } finally { clearTimeout(t); }
}
function sync() { if (!busy) busy = run().finally(() => { busy = null; }); return busy; }
async function run() {
  if (!API || !S.key) return; asked = Date.now(); const key = S.key, r = await call({ a: 'view', key, mark: S.mark }); if (key !== S.key) return;
  if (r.error) { status = r.error; if (r.error === 'key') { const { look, sort } = S; S = { ...blank(), look, sort }; save(); } tell(); return; } // access was turned off: what was here goes too
  status = 'ok'; S.when = Date.now(); if (!r.same) { S.rows = r.rows; S.prints = !!r.prints; S.mark = r.mark; } save(); tell();
}
async function login(pass) { // the numbers come before the first screen does
  const r = await call({ a: 'viewLogin', pass }); if (r.error) return r.error; const v = await call({ a: 'view', key: r.key }); if (v.error) return v.error;
  S = { ...S, key: r.key, rows: v.rows, prints: !!v.prints, mark: v.mark, when: Date.now() }; status = 'ok'; asked = Date.now(); save(); tell(); return '';
}

window.Data = {
  viewer: true, get today() { return C.of(new Date()); },
  get list() { return list || (list = S.rows.map(([d, name, cat, amt, cur, pay], i) => ({ id: 'r' + i, d, name, cat, amt, cur, pay, at: i, owed: [] }))); },
  lent: [], repeats: [], second: false, mochaDark: false, addLight: false, pocket: 0, full: false, pushed: false,
  listen: (f) => { tell = f; }, get prints() { return S.prints; },
  get look() { return S.look; }, set look(v) { S.look = v; save(); }, get sort() { return S.sort; }, set sort(v) { S.sort = v; save(); }, get seen() { return S.seen; }, set seen(d) { S.seen = d; save(); },
  get online() { return !!API; }, get signedIn() { return !!S.key; }, get status() { return status; }, get when() { return S.when; }, get waiting() { return Date.now() - asked > 120000 ? 1 : 0; }, // while it is open, it looks again every two minutes
  sync, login, canPush: () => false
};
})();
