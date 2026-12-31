/**
 * Kharcha: the Google Sheet behind the app.
 * Your expenses live in this Sheet, in your own Google account. Nothing can be read or saved without your passcode.
 *
 * First time: reload the Sheet, then use the menu Kharcha > Set passcode.
 * Updating from an earlier version: paste this over the old script, save, then Deploy > Manage deployments > pencil > New version > Deploy.
 * You can edit the Expenses tab by hand. The app picks your changes up the next time it opens.
 */
var APP_URL = 'https://adityat27.github.io/Kharcha/';
var VERSION = 5;
var CATS = ['Swiggy', 'Food', 'Fuel', 'Travel', 'Stationery', 'Prints', 'Entertainment', 'Others'];
var HEAD = ['Date', 'What', 'Category', 'Amount', 'Currency', 'Paid with', 'Id', 'Updated', 'Rev', 'Check', 'Owed'];
var TABS = ['Expenses', 'Page 2']; // the second one is hidden, and is never part of the totals or the notifications

/* ---------- menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Kharcha').addItem('Set passcode', 'setPasscode').addItem('Refresh totals', 'refreshTotals').addSeparator().addItem('Set view-only code', 'setViewCode').addItem('Turn off view-only', 'stopViewing').addToUi();
}

function setPasscode() {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt('Set your Kharcha passcode', 'At least 6 letters or numbers. You type it once on your phone.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var pass = r.getResponseText().trim();
  if (pass.length < 6) { ui.alert('That is too short. Please use at least 6 letters or numbers.'); return; }
  var salt = Utilities.getUuid(), props = PropertiesService.getScriptProperties();
  props.setProperties({ sheet: SpreadsheetApp.getActive().getId(), salt: salt, pass: hash_(salt + pass), keys: '[]' }); // every phone has to sign in again
  book_ = null; rows_(); totals_(rows_().list); timers_();
  ui.alert('Passcode saved. Next: Deploy > New deployment, in the script editor.');
}

/** A second code, for someone who may only look. It opens the view-only app and nothing else. */
function setViewCode() {
  var ui = SpreadsheetApp.getUi(), props = PropertiesService.getScriptProperties(), r = ui.prompt('Set a view-only code', 'At least 6 letters or numbers, and not your own passcode. A new code signs out every view-only phone.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var code = r.getResponseText().trim();
  if (!props.getProperty('pass')) { ui.alert('Please set your own passcode first.'); return; }
  if (code.length < 6) { ui.alert('That is too short. Please use at least 6 letters or numbers.'); return; }
  if (hash_(props.getProperty('salt') + code) === props.getProperty('pass')) { ui.alert('That is your own passcode, which opens everything. Please choose a different code.'); return; }
  var salt = Utilities.getUuid(); props.setProperties({ viewSalt: salt, viewPass: hash_(salt + code), viewKeys: '[]' }); CacheService.getScriptCache().remove('viewTries');
  ui.alert('View-only code saved. It works on ' + APP_URL + 'view/');
}

function stopViewing() {
  var props = PropertiesService.getScriptProperties(); ['viewSalt', 'viewPass', 'viewKeys'].forEach(function (k) { props.deleteProperty(k); });
  SpreadsheetApp.getUi().alert('View-only is off. Those phones can no longer see anything new, and sign out the next time they open it.');
}

function refreshTotals() { totals_(rows_().list); }

/* ---------- talking to the app ---------- */

function doGet() { return ContentService.createTextOutput('Kharcha is running. Version ' + VERSION + '.'); }

function doPost(e) {
  var out, q = null;
  try { q = JSON.parse(e.postData.contents); if (q && q.a === 'say') return ContentService.createTextOutput(say_(q)); out = answer_(q); } catch (err) { console.error(err); if (q && q.a === 'say') return ContentService.createTextOutput('Something went wrong. Open Kharcha to see if it was saved.'); out = { error: 'server' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function answer_(q) {
  if (!q || typeof q !== 'object') return { error: 'bad_request' };
  if (q.a === 'login') return login_(q);
  if (q.a === 'viewLogin') return viewLogin_(q);
  if (q.a === 'view') return view_(q); // its keys are kept apart, so they are never accepted below this line
  if (!known_(q.key)) return { error: 'key' };
  if (q.a === 'push') return subscribe_(q);
  if (q.a === 'sayKey') { var k = Utilities.getUuid().replace(/-/g, ''); PropertiesService.getScriptProperties().setProperty('sayKey', hash_(k)); return { ok: true, sayKey: k }; } // a new one replaces the old
  if (q.a !== 'sync') return { error: 'bad_request' };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return { error: 'busy' };
  try { return sync_(q); } finally { lock.releaseLock(); }
}

function hash_(t) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8)); }

function login_(q) {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return { error: 'busy' };
  try {
    var props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache(), tries = Number(cache.get('tries') || 0);
    if (!props.getProperty('pass')) return { error: 'no_passcode' };
    if (tries >= 5) return { error: 'wait' };
    if (typeof q.pass !== 'string' || hash_(props.getProperty('salt') + q.pass.trim()) !== props.getProperty('pass')) { cache.put('tries', String(tries + 1), 900); return { error: 'passcode' }; }
    cache.remove('tries');
    var key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), keys = JSON.parse(props.getProperty('keys') || '[]');
    keys.push(hash_(key)); props.setProperty('keys', JSON.stringify(keys.slice(-6)));
    return { ok: true, key: key, v: VERSION };
  } finally { lock.releaseLock(); }
}

/** Signing in to only look. Wrong tries here never lock the owner out. */
function viewLogin_(q) {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return { error: 'busy' };
  try {
    var props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache(), tries = Number(cache.get('viewTries') || 0);
    if (!props.getProperty('viewPass')) return { error: 'no_passcode' };
    if (tries >= 5) return { error: 'wait' };
    if (typeof q.pass !== 'string' || hash_(props.getProperty('viewSalt') + q.pass.trim()) !== props.getProperty('viewPass')) { cache.put('viewTries', String(tries + 1), 900); return { error: 'passcode' }; }
    cache.remove('viewTries');
    var key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), keys = JSON.parse(props.getProperty('viewKeys') || '[]');
    keys.push(hash_(key)); props.setProperty('viewKeys', JSON.stringify(keys.slice(-3)));
    return { ok: true, key: key };
  } finally { lock.releaseLock(); }
}

/** What a view-only phone gets: the first tab, and only what it has to show. Nothing it sends is ever saved. */
function view_(q) {
  var props = PropertiesService.getScriptProperties();
  if (typeof q.key !== 'string' || q.key.length !== 64 || JSON.parse(props.getProperty('viewKeys') || '[]').indexOf(hash_(q.key)) < 0) return { error: 'key' };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return { error: 'busy' };
  try {
    var out = { rows: rows_().list.filter(function (r) { return r.page === 0; }).map(function (r) { return [r.d, r.name, r.cat, r.amt, r.cur, r.pay]; }), prints: !!JSON.parse(props.getProperty('settings') || '{}').prints }, mark = hash_(JSON.stringify(out));
    if (q.mark === mark) return { ok: true, mark: mark, same: true };
    out.ok = true; out.mark = mark; return out;
  } finally { lock.releaseLock(); }
}

function known_(key) {
  return typeof key === 'string' && key.length === 64 && JSON.parse(PropertiesService.getScriptProperties().getProperty('keys') || '[]').indexOf(hash_(key)) >= 0;
}

/* ---------- keeping the phone and the Sheet the same ---------- */

function sync_(q) {
  var props = PropertiesService.getScriptProperties(), all = rows_(), gone = gone_(), changed = all.edited, force = {}, add = [], drops = [], ops = Array.isArray(q.ops) ? q.ops.slice(0, 500) : [];
  ops.forEach(function (o) {
    if (!okOp_(o)) return;
    var was = all.byId[o.id], dead = gone.byId[o.id];
    if ((was && was.up > o.up) || (dead && dead.up >= o.up)) { force[o.id] = true; return; } // something newer is already here
    changed = true; var rev = next_(), page = was ? was.page : o.sec === true ? 1 : 0;
    if (o.del) {
      if (was) { if (was.fresh) add = add.filter(function (r) { return r !== was; }); else drops.push([was.page, was.row]); delete all.byId[o.id]; all.list = all.list.filter(function (r) { return r !== was; }); }
      if (dead) gone.sheet.getRange(dead.row, 2, 1, 2).setValues([[o.up, rev]]); else { gone.sheet.appendRow([o.id, o.up, rev]); dead = { row: gone.sheet.getLastRow() }; }
      dead.up = o.up; dead.rev = rev; gone.byId[o.id] = dead; return;
    }
    var r = { id: o.id, d: o.d, name: String(o.name).slice(0, 60), cat: cat_(o.cat), amt: o.amt, cur: o.cur, pay: o.pay, owed: owed_(o.owed, o.amt), page: page, up: o.up, rev: rev };
    if (was) { r.row = was.row; r.fresh = was.fresh; if (was.fresh) add[add.indexOf(was)] = r; else tab_(TABS[page]).getRange(r.row, 1, 1, HEAD.length).setValues([line_(r)]); all.list[all.list.indexOf(was)] = r; }
    else { r.fresh = true; add.push(r); all.list.push(r); }
    all.byId[o.id] = r;
  });
  TABS.forEach(function (name, page) {
    var mine = add.filter(function (r) { return r.page === page; }), s = tab_(name); if (mine.length) s.getRange(s.getLastRow() + 1, 1, mine.length, HEAD.length).setValues(mine.map(line_));
  });
  drops.sort(function (a, b) { return b[1] - a[1]; }).forEach(function (d) { tab_(TABS[d[0]]).deleteRow(d[1]); });
  save_(); if (changed) totals_(all.list);

  var set = JSON.parse(props.getProperty('settings') || '{"up":0}'), mine = q.set;
  if (mine && typeof mine.up === 'number' && mine.up > set.up) {
    var learn = {}; Object.keys(mine.learn || {}).slice(-120).forEach(function (k) { if (k.length <= 40 && CATS.indexOf(cat_(mine.learn[k])) >= 0) learn[k] = cat_(mine.learn[k]); });
    set = { up: mine.up, pocket: Math.max(0, Math.floor(Number(mine.pocket) || 0)), prints: mine.prints === undefined ? !!set.prints : !!mine.prints, learn: learn, tz: /^[\w+\-\/]{1,40}$/.test(mine.tz || '') ? mine.tz : 'Asia/Kolkata' };
    var text = JSON.stringify(set); if (text.length < 8500) props.setProperty('settings', text);
    if (Array.isArray(mine.repeats)) { var reps = JSON.stringify(mine.repeats.map(repeat_).filter(Boolean).slice(0, 40)); if (text_(reps).length < 9000) props.setProperty('repeats', reps); }
  }
  set.prints = !!set.prints; set.repeats = JSON.parse(props.getProperty('repeats') || '[]');
  var since = Math.max(0, Number(q.since) || 0);
  return {
    ok: true, v: VERSION, rev: Number(props.getProperty('rev') || 0), count: all.list.length, set: set,
    rows: all.list.filter(function (r) { return r.rev > since || force[r.id]; }).map(function (r) { return { id: r.id, d: r.d, name: r.name, cat: r.cat, amt: r.amt, cur: r.cur, pay: r.pay, owed: r.owed, sec: r.page === 1, up: r.up }; }),
    gone: Object.keys(gone.byId).filter(function (id) { return since && gone.byId[id].rev > since || force[id]; })
  };
}

function okOp_(o) {
  return o && typeof o.id === 'string' && /^[\w-]{6,40}$/.test(o.id) && typeof o.up === 'number' && o.up > 0 && (o.del === true || (
    /^20\d\d-\d\d-\d\d$/.test(o.d) && typeof o.name === 'string' && CATS.indexOf(cat_(o.cat)) >= 0 && Math.floor(o.amt) === o.amt && o.amt > 0 && o.amt <= 1e10 &&
    (o.cur === 'INR' || o.cur === 'USD') && ['UPI', 'Cash', 'Apple Card'].indexOf(o.pay) >= 0));
}

/** Something that adds itself every month: its day, and the last month it was added in. */
function repeat_(r) {
  if (!r || !/^[\w-]{1,20}$/.test(r.id) || !(Math.floor(r.amt) === r.amt && r.amt > 0 && r.amt <= 1e10) || !(r.day >= 1 && r.day <= 31) || !/^20\d\d-\d\d$/.test(r.last)) return null;
  var out = { id: String(r.id), name: String(r.name || '').slice(0, 40), cat: CATS.indexOf(r.cat) >= 0 ? r.cat : 'Others', amt: r.amt, cur: r.cur === 'USD' ? 'USD' : 'INR', pay: r.cur === 'USD' ? 'Apple Card' : r.pay === 'Cash' ? 'Cash' : 'UPI', day: Math.floor(r.day), last: r.last };
  if (/^20\d\d-\d\d$/.test(r.from || '')) out.from = r.from; return out;
}

/** Other became Entertainment in version 2. */
function cat_(c) { return c === 'Other' ? 'Entertainment' : c; }

/** Who owes you: up to ten lines (a friend who paid a part has two), each with an amount and whether they have paid. Together never more than the expense. */
function owed_(list, most) {
  var left = most; return (Array.isArray(list) ? list.slice(0, 10) : []).map(function (o) { return { who: String(o && o.who || '').replace(/[,()\d|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 16), amt: Math.floor(Number(o && o.amt)) || 0, paid: !!(o && o.paid) }; })
    .filter(function (o) { if (!o.who || o.amt <= 0 || o.amt > left) return false; left -= o.amt; return true; });
}
/** In the Sheet it reads: Rohan 133, Sara 133 (paid) */
function owedText_(list) { return list.map(function (o) { return o.who + ' ' + o.amt / 100 + (o.paid ? ' (paid)' : ''); }).join(', '); }
function owedRead_(t, most) {
  return owed_(String(t).split(',').map(function (x) { var m = x.trim().match(/^(.+?)\s+₹?\$?(\d+(?:\.\d+)?)\s*(\(?paid\)?)?$/i); return m ? { who: m[1], amt: Math.round(Number(m[2]) * 100), paid: !!m[3] } : null; }), most);
}

/* ---------- the Action button ---------- */

/** The iPhone's Action button sends what you said here. Its key can only add, and undo what it just added. It can never read anything. */
function say_(q) {
  var props = PropertiesService.getScriptProperties(); if (!props.getProperty('sayKey') || typeof q.key !== 'string' || hash_(q.key.trim()) !== props.getProperty('sayKey')) return 'This shortcut needs a new key. Nothing was saved.';
  var lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return 'Busy right now. Try again in a moment. Nothing was saved.';
  try {
    var text = String(q.text || '').slice(0, 60000), set = JSON.parse(props.getProperty('settings') || '{}'), today = Utilities.formatDate(new Date(), set.tz || 'Asia/Kolkata', 'yyyy-MM-dd'), up = Date.now();
    // The shortcut keeps every line, with its time, until it gets an answer that starts with "Kharcha:". So the same line can come twice, and many can come at once.
    var stamp = /^\s*((20\d\d-\d\d-\d\d)T[\d:.]+(?:Z|[+-][\d:]+)?)\s*\|(.*)$/, kept = false, lines = [];
    text.split(/\r?\n/).forEach(function (t) {
      var m = t.match(stamp), last = lines[lines.length - 1];
      if (m) { kept = true; lines.push({ id: 'say-' + m[1].replace(/\D/g, '').slice(0, 20), at: Date.parse(m[1]) || up, day: m[2], words: m[3].trim() }); } else if (last && t.trim()) last.words += ' ' + t.trim(); // you said "new line"
      else if (/[^\s\W]|[^\x00-\x7f]/.test(t)) lines.push({ id: 'say-' + Utilities.getUuid().slice(0, 18), at: up, day: today, words: t.trim() });
    });
    if (!lines.length) return kept ? 'Kharcha: nothing new.' : Reader_.read('', today, set.learn).ask;
    var many = lines.length > 1, ops = [], out = [], asks = [], all = rows_(), gone = gone_(), was = JSON.parse(props.getProperty('said') || 'null');
    lines.forEach(function (l) {
      if (/^\W*undo\b/i.test(l.words)) { // takes back the last thing said before it
        if (!was || was.at > l.at || l.at - was.at > 864e5) { out.push('Nothing to undo.'); return; }
        was.ids.forEach(function (id) { var n = ops.length; ops = ops.filter(function (o) { return o.id !== id; }); if (ops.length === n) ops.push({ id: id, up: up, del: true }); });
        out.push('Removed ' + was.what + '.'); was = null; return;
      }
      var r = Reader_.read(l.words, l.day, set.learn), ids = [], names = [], when = l.day === today ? '' : ', ' + near_(l.day, today);
      if (r.ask) { asks.push(many || when || up - l.at > 3e5 ? 'Not saved: “' + l.words.slice(0, 80) + '”' + when + '. ' + r.ask.replace(/ Nothing was saved\.$/, '') : r.ask); return; }
      r.items.forEach(function (e, i) {
        var one = l.id + '-' + i, what = e.name + ' ' + (e.cur === 'USD' ? '$' + (e.amt / 100).toFixed(2) : e.amt % 100 ? '₹' + (e.amt / 100).toFixed(2) : rs_(e.amt));
        if (gone.byId[one]) return; ids.push(one); names.push(what); if (all.byId[one] || ops.some(function (o) { return o.id === one; })) return; // sent twice
        ops.push({ id: one, d: e.d, name: e.name, cat: e.cat, amt: e.amt, cur: e.cur, pay: e.pay, owed: [], up: up });
        out.push(what + (many ? ', ' : '\n') + [e.cat === e.name ? '' : e.cat, e.pay, near_(e.d, today)].filter(Boolean).join(', '));
      });
      was = ids.length ? { at: l.at, ids: ids, what: names.join(' and ') } : null; // the same even when it is sent twice
    });
    for (var n = 0; n < ops.length; n += 500) sync_({ ops: ops.slice(n, n + 500), since: 1e15 });
    if (was) props.setProperty('said', JSON.stringify(was)); else props.deleteProperty('said');
    return (kept ? 'Kharcha: ' : '') + (asks.concat(out).join('\n') || (kept ? 'already saved.' : 'Already saved.'));
  } finally { lock.releaseLock(); }
}

function near_(d, today) { return d === today ? '' : d === plus_(today, -1) ? 'yesterday' : Number(d.slice(8)) + ' ' + MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3); }

/* READER: made from app/core.js, so the app and the button read words the same way */
var Reader_ = (function () {
const CATS = ['Swiggy', 'Food', 'Fuel', 'Travel', 'Stationery', 'Prints', 'Entertainment', 'Others'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const words = (s) => new RegExp('\\b(?:' + s.trim().split(/\s+/).join('|').replace(/_/g, '\\s*') + ')(?:s|es)?\\b', 'i');
const WORDS = [
  ['Swiggy', words('swiggy zomato eatsure')],
  ['Prints', words('print printout print_out printing xerox photocopy photocopie binding spiral lamination')],
  ['Stationery', words('birthday_card greeting_card stationery stationary pen pencil notebook note_book book register sheet file folder eraser rubber marker highlighter stapler ruler calculator journal textbook graph paper glue sketch_pen')],
  ['Fuel', words('petrol diesel fuel cng gas')],
  ['Travel', words('metro_card auto bus metro uber ola cab taxi train rapido rickshaw flight parking toll fastag irctc travel local lift')],
  ['Food', words('food canteen mess tiffin lunch dinner breakfast brunch chai tea coffee snack maggi dosa idli vada vadapav vada_pav samosa pizza burger biryani juice cafe restaurant mcdonald mcd domino kfc starbucks subway momo paneer thali sandwich ice_cream icecream water chips cake pasta noodle fries shake milk egg fruit bread butter apple banana mango grocery grocerie blinkit zepto instamart bigbasket dmart frankie paratha roti chinese')],
  ['Entertainment', words('movie film cinema pvr inox netflix spotify hotstar prime youtube concert gig show game gaming bowling party club event ticket')]
];

/* ---------- dates ---------- */
const p2 = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => y + '-' + p2(m) + '-' + p2(d);
const of = (d) => iso(d.getFullYear(), d.getMonth() + 1, d.getDate());          // the phone's own date
const utc = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const from = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (s, n) => from(utc(s) + n * 864e5);
const weekday = (s) => new Date(utc(s)).getUTCDay();
const monday = (s) => addDays(s, -((weekday(s) + 6) % 7));
const monthOf = (s) => s.slice(0, 7);
const dayOf = (s) => +s.slice(8, 10);
const daysIn = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
const addMonths = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1); };
const monthName = (m) => MONTHS[+m.slice(5, 7) - 1];
const dayName = (s) => DAYS[weekday(s)] + ' ' + dayOf(s);
const shortDate = (s) => dayOf(s) + ' ' + monthName(s).slice(0, 3);
const okDate = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(utc(s)) && from(utc(s)) === s;

/* ---------- money ---------- */
const group = (n) => n.toLocaleString('en-IN');
const rs = (paise) => (paise < 0 ? '−' : '') + '₹' + group(Math.round(Math.abs(paise) / 100));
const rsFull = (paise) => (paise % 100 ? (paise < 0 ? '−' : '') + '₹' + (Math.abs(paise) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : rs(paise));
const usd = (cents) => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (e) => (e.cur === 'USD' ? usd(e.amt) : rsFull(e.amt));

/* ---------- reading "petrol 500 cash yesterday" ---------- */
function calc(text) { // 450+120*2, left to right with × and ÷ first
  const t = text.replace(/\s+/g, '').replace(/[x×]/gi, '*').replace(/÷/g, '/').match(/\d+(?:\.\d+)?|[-+*/]/g); if (!t) return NaN;
  const sums = [[1, +t[0]]];
  for (let i = 1; i < t.length; i += 2) {
    const n = +t[i + 1], last = sums[sums.length - 1];
    if (t[i] === '*') last[1] *= n; else if (t[i] === '/') last[1] /= n; else sums.push([t[i] === '-' ? -1 : 1, n]);
  }
  return sums.reduce((a, s) => a + s[0] * s[1], 0);
}
const MON = MONTHS.map((m) => m.slice(0, 3).toLowerCase());
function readDate(s, today) { // finds a date in the words, and gives back the rest
  let d = null, m;
  const take = (re, fn) => { if (d) return; m = s.match(re); if (!m) return; const v = fn(m); if (v) { d = v; s = s.replace(m[0], ' '); } };
  const past = (month, day) => { // the most recent 12 January, never a future one
    let y = +today.slice(0, 4); if (day < 1 || day > 31) return null;
    if (iso(y, month, day) > today) y--;
    const v = iso(y, month, day); return okDate(v) ? v : null;
  };
  take(/\bday before yesterday\b/i, () => addDays(today, -2));
  take(/\b(?:yesterday|yday|kal)\b/i, () => addDays(today, -1));
  take(/\btoday\b/i, () => today);
  take(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i, (x) => past(MON.indexOf(x[2].toLowerCase()) + 1, +x[1]));
  take(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*[-+*/x×÷]?\s*\d)/i, (x) => past(MON.indexOf(x[1].toLowerCase()) + 1, +x[2]));
  take(/\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)\b/i, (x) => { let mo = monthOf(today); if (iso(+mo.slice(0, 4), +mo.slice(5), +x[1]) > today) mo = addMonths(mo, -1); const v = mo + '-' + p2(+x[1]); return okDate(v) ? v : null; });
  take(/\b(?:on\s+|last\s+)?(sun|mon|tues|wednes|thurs|fri|satur)day\b/i, (x) => { const w = DAYS.findIndex((n) => n.toLowerCase() === x[1].toLowerCase() + 'day'); return addDays(today, -(((weekday(today) - w + 7) % 7) || 7)); });
  return { d: d || today, rest: s, said: !!d };
}
function guess(name, learned) {
  const key = name.toLowerCase().trim(); if (learned && learned[key] && CATS.includes(learned[key])) return learned[key];
  const hit = WORDS.find((w) => w[1].test(name)); return hit ? hit[0] : 'Others';
}
function parse(raw, today, learned) {
  let s = ' ' + String(raw).slice(0, 200) + ' ';
  s = s.replace(/\/-/g, ' ').replace(/(\d),(?=\d)/g, '$1').replace(/(\d+(?:\.\d+)?)\s*k\b/gi, (_, n) => String(Math.round(n * 1000)));
  const when = readDate(s, today); s = when.rest;
  s = s.replace(/(\d+(?:\.\d+)?)\s*(?:dollars?|\$)\s*(?:and\s+)?(\d{1,2})\s*cents?\b/gi, (_, a, b) => a + '.' + p2(b) + ' dollars').replace(/(?<![\d.])(\d{1,2})\s*cents?\b/gi, (_, a) => '0.' + p2(a) + ' dollars').replace(/\bbucks?\b/gi, ' ');
  // "card" is the Apple Card after a price, or after on, by or with. A metro card or a birthday card is something you bought
  s = s.replace(/\b(?:(?:on|by|with|via|using)\s+)?(?:my\s+|the\s+)?apple\s*(?:card|pay)\b|\b(?:on|by|with|via|using)\s+(?:my\s+|the\s+)?card\b/gi, ' applecard ').replace(/((?:^|\s)(?:₹|\$)?\d+(?:\.\d+)?\s*(?:dollars?|usd|rs\.?|rupees?)?)\s+card\b/gi, '$1 applecard ');
  const dollars = /\$|\busd\b|\bdollars?\b|\bapplecard\b/i.test(s), cash = /\bcash\b/i.test(s), torn = /\bapplecard\b/i.test(s) && /₹|\brs\b|\brupees?\b/i.test(s);
  s = s.replace(/\bapplecard\b|\busd\b|\bdollars?\b|\b(?:in |by |paid )?(?:cash|upi|gpay|phonepe|paytm)\b/gi, ' ');
  // numbers standing on their own, with any sum joined to them. If there are several, the biggest is the amount: "2 coffee 80"
  const re = /(?:₹|\$|\brs\.?|\binr)?\s*(?<![\w.])(\d+(?:\.\d+)?(?:\s*[-+*/x×÷]\s*\d+(?:\.\d+)?)*)(?:\s*(?:₹|\$|rs\b\.?|rupees?\b|inr\b))?(?![\w])/gi;
  let best = null, m;
  while ((m = re.exec(s))) { const v = calc(m[1]), marked = /₹|\$|rs|inr|rupee/i.test(m[0]); if (isFinite(v) && v > 0 && (!best || marked > best.marked || (marked === best.marked && v > best.v))) best = { v, marked, at: m.index, len: m[0].length }; }
  if (!best) { const j = s.match(/(?:₹|\$|\brs\.?)\s*(\d+(?:\.\d+)?)/i); if (j) best = { v: +j[1], at: j.index, len: j[0].length }; }
  if (!best) return null;
  const amt = Math.round(best.v * 100); if (!(amt > 0) || amt > 1e10) return null;
  let name = (s.slice(0, best.at) + ' ' + s.slice(best.at + best.len)).replace(/₹|\$/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,.:;=-]+|[\s,.:;=-]+$/g, '').replace(/^(?:spent|paid|bought|gave)\s+/i, '').replace(/^(?:for|on|at)\s+|\s+(?:for|on|at)$/gi, '').trim().slice(0, 60);
  const cat = name ? guess(name, learned) : 'Others';
  name = name ? name[0].toUpperCase() + name.slice(1) : 'Expense';
  return { d: when.d, said: when.said, name, cat, amt, cur: dollars ? 'USD' : 'INR', pay: dollars ? 'Apple Card' : cash ? 'Cash' : 'UPI', ...(torn ? { torn: true } : {}) };
}

/* ---------- reading what you say: "uh chai thirty no wait twenty and auto 60" ---------- */
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' '), HINDI = { das: 10, bees: 20, tees: 30, chalis: 40, pachas: 50 };
function digits(text) { // number words become numbers: "two hundred and fifty" is 250
  const val = (w) => (w in HINDI ? HINDI[w] : ONES.includes(w) ? ONES.indexOf(w) : TENS.includes(w) ? 20 + 10 * TENS.indexOf(w) : w === 'fourty' ? 40 : null), big = { hundred: 100, sau: 100, thousand: 1000, hazar: 1000, hazaar: 1000 }, out = []; let sum = 0, part = 0, on = false; const flush = () => { if (on) out.push(String(sum + part)); sum = part = 0; on = false; };
  const w = text.replace(/\b([a-z]+)-([a-z]+)\b/gi, (m, a, b) => (TENS.includes(a.toLowerCase()) && ONES.includes(b.toLowerCase()) ? a + ' ' + b : m)).split(/(\s+|(?=[,.!?](?!\d))|(?<=[,.!?])(?!\d))/).filter((x) => x && x.trim());
  w.forEach((x, i) => { const l = x.toLowerCase(), v = val(l); if (v !== null) { if (on && (part % 100 !== 0 || (part === 0 && !sum)) && !(TENS.includes(ONES.includes(l) && i ? w[i - 1].toLowerCase() : ''))) flush(); part += v; on = true; } else if (l in big && (on || /^\d+$/.test(out[out.length - 1] || ''))) { if (!on) { part = +out.pop(); on = true; } if (big[l] === 100) part = (part || 1) * 100; else { sum += (part || 1) * 1000; part = 0; } } else if (l === 'a' && w[i + 1] && w[i + 1].toLowerCase() in big) { part = 1; on = true; } else if (on && l === 'and' && w[i + 1] && val(w[i + 1].toLowerCase()) !== null && (part % 100 === 0) && (part || sum)) { /* two hundred and fifty */ } else { flush(); out.push(x); } });
  flush(); return out.join(' ').replace(/ ([,.!?])/g, '$1');
}
const FILLER = /\b(?:u+h+|u+m+|h+m+|e+r+m*|a+h+|okay|ok|like|please|pls|yaar|bhai|arre|matlab|basically|so|you know|just now|add|save|note down|put down)\b/gi;
const REDO = /[\s,.;-]*\b(?:(?:no|nope|nahi+n?|nai|wait|sorry|oops|actually|i mean|i meant|make it|make that|i said)\b[\s,.;-]*)+/gi; // what you say after one of these takes the place of what came before it
const NUMBER = /\d+(?:\.\d+)?/, bare = (t) => t.replace(/\d+(?:\.\d+)?/g, ' ').replace(/\b(?:cash|upi|gpay|phonepe|paytm|apple|card|yesterday|today|rupees?|rs|dollars?|bucks?|cents?|for|on|at|in|by|with|the|a|an|and|i|had|paid|spent|bought)\b/gi, ' ').replace(/[^a-z]+/gi, '');
function redo(a, b) { // "chai 30" then "20", "coffee" or "coffee 40"
  a = a.trim(); b = b.trim(); if (!a || !b) return a || b; const n = b.match(NUMBER), w = bare(b), last = a.match(/^(.*?)(\d+(?:\.\d+)?)(\D*)$/); if (n && w) return b;
  if (n) return last ? last[1] + b + last[3] : a + ' ' + b; if (w) return last ? b + ' ' + last[2] + last[3] : b; return a + ' ' + b;
}
// what is said at the very end covers everything, unless one of them has its own: "juice 20 and samosa 30 cash". A day said first does too: "yesterday chai 20 and auto 60"
const CARDS = /\b(?:on|by|with|via|using)\s+(?:my\s+|the\s+)?card\b|\bapple\s*(?:card|pay)\b|\d\s*card\b/i, ownPay = (t) => (CARDS.test(t) || /\$|\busd\b|\bdollars?\b/i.test(t) ? 'card' : /\bcash\b/i.test(t) ? 'cash' : /\b(?:upi|gpay|phonepe|paytm)\b/i.test(t) ? 'upi' : '');
function cover(out, today) {
  const flat = (t) => t.replace(/\s+/g, ' ').trim(), first = flat(out[0].t), last = flat(out[out.length - 1].t), a = readDate(' ' + first + ' ', today), z = readDate(' ' + last + ' ', today), rest = flat(z.rest), nums = [...rest.matchAll(/\d+(?:\.\d+)?/g)], cut = nums.length ? nums[nums.length - 1].index + nums[nums.length - 1][0].length : rest.length, after = rest.slice(cut);
  const pay = CARDS.test(rest.slice(Math.max(0, cut - 1))) ? 'card' : /\bcash\b/i.test(after) ? 'cash' : '', day = z.said && last.startsWith(rest.slice(0, cut)) ? z.d : a.said && !first.startsWith(flat(a.rest).slice(0, 3)) ? a.d : '';
  for (const { e, t } of out) { const own = ownPay(t); if (!own && pay === 'cash') e.pay = 'Cash'; if (!own && pay === 'card' && !/₹|\brs\b|\brupees?\b/i.test(t)) { e.pay = 'Apple Card'; e.cur = 'USD'; } if (day && !readDate(' ' + t + ' ', today).said) e.d = day; }
}
/** Gives back the expenses it heard, or a question when it can't be sure. */
function read(raw, today, learned) {
  let s = ' ' + String(raw).slice(0, 300).replace(/[\n;]+/g, ', ').replace(/(\d),(?=\d{2,3}(?:\D|$))/g, '$1').replace(/\/-/g, ' ') + ' '; s = digits(s); s = ' ' + s.replace(FILLER, ' ').replace(/\s+/g, ' ') + ' ';
  s = s.replace(/(\d)\s*(?:dollars?|\$)\s*and\s+(\d{1,2}\s*cents?)/gi, '$1 dollars $2').replace(/,?\s*\bnot\s+(?:₹|rs\.?)?\s*\d+(?:\.\d+)?\b/gi, (m, i) => (NUMBER.test(s.slice(0, i) + s.slice(i + m.length)) ? ' ' : m)).replace(REDO, ' § ');
  const cut = s.split(/\s*(?:[,&]|\.(?=\s)|\band\b|\bthen\b|\baur\b|\balso\b|\bplus\b)\s*/i), join = s.match(/\s*(?:[,&]|\.(?=\s)|\band\b|\bthen\b|\baur\b|\balso\b|\bplus\b)\s*/gi) || [], parts = [];
  cut.forEach((c, i) => { const p = parts[parts.length - 1]; if (p !== undefined && (!NUMBER.test(p) || /§\s*$/.test(p) || !bare(p) || !NUMBER.test(c) || !bare(c))) parts[parts.length - 1] = p + (join[i - 1] || ' ').replace(/[,.]/, ' ') + c; else parts.push(c); });
  const out = [], lost = 'I didn’t catch an amount. Try “chai 20”.';
  for (const piece of parts) {
    if (!piece.trim()) continue; const t = piece.split('§').reduce(redo), e = parse(t, today, learned); if (!e) return { ask: lost, items: [] };
    if (e.torn) return { ask: 'Rupees or Apple Card? Apple Card is always in dollars. Nothing was saved.', items: [] };
    const plain = readDate(' ' + t + ' ', today).rest.replace(/\d+(?:\.\d+)?(?:\s*[-+*/x×÷]\s*\d+(?:\.\d+)?)+/gi, (m) => String(calc(m))).replace(/^\s*(?:[1-9]|1[0-2])\s+(?=[a-z])/i, ' ').replace(/(\d+)\s*dollars?\s*\d{1,2}\s*cents?/gi, '$1'), nums = plain.match(/\d+(?:\.\d+)?/g) || [];
    if (nums.length > 1) { // "chai 20 samosa 30" is two things. "chai 30 20" is a question
      const each = [...plain.matchAll(/([a-z][a-z\s]*?)\s+(\d+(?:\.\d+)?)(?=\s|$)/gi)].map((m) => m[0].trim()), known = each.length === nums.length && each.every((x) => guess(x.replace(/[\d.]+/g, '').trim()) !== 'Others'); if (!known) return { ask: '₹' + nums[0] + ' or ₹' + nums[nums.length - 1] + '? Say it again with one amount. Nothing was saved.', items: [] };
      each.forEach((x, i) => { const own = i === each.length - 1 ? t.slice(t.lastIndexOf(x.split(' ')[0])) : x; out.push({ e: parse(own, today, learned) || parse(x, today, learned), t: own }); }); continue;
    }
    out.push({ e, t });
  }
  if (out.length > 1) cover(out, today);
  out.forEach(({ e }) => { delete e.said; const n = e.name.replace(/^(?:i|we)\s+/i, '').replace(/^(?:had|got|took|ate|drank|spent|paid|bought|have)\s+/i, '').replace(/^(?:a|an|the|some|my|for|on|at)\s+/i, '').replace(/(?:\s+(?:and|for|on|at|my|the|paid))+$/gi, '').trim(); e.name = n ? n[0].toUpperCase() + n.slice(1) : e.cat; if (e.name === 'Expense') e.name = e.cat; });
  return out.length ? { items: out.map((x) => x.e) } : { ask: lost, items: [] };
}
return { read: read };
})();
/* END READER */

/* ---------- the Sheet itself ---------- */

var book_ = null;
function open_() { if (!book_) { var id = PropertiesService.getScriptProperties().getProperty('sheet'); book_ = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActive(); } return book_; }

function tab_(name) {
  var ss = open_(), s = ss.getSheetByName(name); if (s) return s;
  s = ss.insertSheet(name);
  if (TABS.indexOf(name) >= 0) {
    s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold'); s.setFrozenRows(1);
    s.getRange('A2:C').setNumberFormat('@'); s.getRange('D2:D').setNumberFormat('#,##0.00'); s.getRange('E2:G').setNumberFormat('@'); s.getRange('K2:K').setNumberFormat('@'); s.setColumnWidth(2, 220); s.hideColumns(7, 4); if (name !== 'Expenses') s.hideSheet();
  }
  if (name === 'Deleted') { s.getRange(1, 1, 1, 3).setValues([['Id', 'Updated', 'Rev']]); s.getRange('A2:A').setNumberFormat('@'); s.hideSheet(); }
  return s;
}

var rev_ = null; // counts every change, so a phone can ask for only what is new
function next_() { if (rev_ === null) rev_ = Number(PropertiesService.getScriptProperties().getProperty('rev') || 0); return ++rev_; }
function save_() { if (rev_ !== null) PropertiesService.getScriptProperties().setProperty('rev', String(rev_)); }

/** Words that start like a formula are kept as plain words. */
function plain_(t) { return /^[=+\-@']/.test(t) ? "'" + t : t; }
function check_(r) { return [r.d, r.name, r.cat, r.amt, r.cur, r.pay].concat(r.owed.length ? [owedText_(r.owed)] : []).join('|'); }
function line_(r) { return [r.d, plain_(r.name), r.cat, r.amt / 100, r.cur, r.pay, r.id, r.up, r.rev, plain_(check_(r)), owedText_(r.owed)]; }

/** Reads every expense. A row typed or changed by hand gets an id and counts as new. */
function rows_() {
  var out = { list: [], byId: {}, edited: false }; TABS.forEach(function (name, page) { read_(tab_(name), page, out); });
  if (out.edited) save_();
  return out;
}
function read_(s, page, out) {
  var n = s.getLastRow() - 1; if (s.getRange(1, HEAD.length).getValues()[0][0] !== 'Owed') { s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold'); s.getRange('K2:K').setNumberFormat('@'); } // a Sheet from version 1
  if (n < 1) return;
  var tz = open_().getSpreadsheetTimeZone(), vals = s.getRange(2, 1, n, HEAD.length).getValues();
  vals.forEach(function (v, i) {
    var d = Object.prototype.toString.call(v[0]) === '[object Date]' ? Utilities.formatDate(v[0], tz, 'yyyy-MM-dd') : day_(String(v[0]).trim()), amt = Math.round((typeof v[3] === 'number' ? v[3] : parseFloat(String(v[3]).replace(/[^\d.]/g, ''))) * 100);
    if (!d || !(amt > 0)) return; // not finished yet
    var cur = /usd|\$|dollar/i.test(String(v[4])) ? 'USD' : 'INR', cat = CATS.filter(function (c) { return c.toLowerCase() === String(v[2]).trim().toLowerCase(); })[0] || (String(v[2]) === 'Other' && v[6] ? 'Entertainment' : 'Others');
    var r = { row: i + 2, page: page, d: d, name: String(v[1]).trim().slice(0, 60) || 'Expense', cat: cat, amt: amt, cur: cur, pay: cur === 'USD' ? 'Apple Card' : /cash/i.test(String(v[5])) ? 'Cash' : 'UPI', owed: owedRead_(v[10], amt), id: String(v[6]), up: Number(v[7]) || 0, rev: Number(v[8]) || 0 };
    if (!r.id || out.byId[r.id] || String(v[9]) !== check_(r)) { // written by hand, copied, or changed by hand
      var renamed = r.id && !out.byId[r.id] && String(v[2]) === 'Other' && String(v[9]) === [r.d, r.name, 'Other', r.amt, r.cur, r.pay].join('|'); // only its category got a new name
      if (!r.id || out.byId[r.id]) r.id = 'sheet-' + Utilities.getUuid().slice(0, 18);
      if (!renamed) r.up = Date.now(); r.rev = next_(); s.getRange(r.row, 1, 1, HEAD.length).setValues([line_(r)]); out.edited = true;
    }
    out.byId[r.id] = r; out.list.push(r);
  });
}

/** 2027-01-15, 15/1/2027 and 15-1-27 all work when typing by hand. */
function day_(t) {
  var m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), y, mo, d; if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else { m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/); if (!m) return ''; d = +m[1]; mo = +m[2]; y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; }
  var x = new Date(Date.UTC(y, mo - 1, d)); return x.getUTCMonth() === mo - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : '';
}

function gone_() {
  var s = tab_('Deleted'), n = s.getLastRow() - 1, out = { sheet: s, byId: {} };
  if (n > 0) s.getRange(2, 1, n, 3).getValues().forEach(function (v, i) { out.byId[String(v[0])] = { row: i + 2, up: Number(v[1]), rev: Number(v[2]) }; });
  return out;
}

/* ---------- the Totals and Weeks tabs ---------- */

function monday_(d) { var x = new Date(d + 'T00:00:00Z'); return new Date(x.getTime() - ((x.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); }
function plus_(d, n) { return new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10); }

function totals_(list) {
  var months = {}, weeks = {};
  list.forEach(function (r) {
    if (r.page) return;
    r = mine_(r); var k = r.d.slice(0, 7), m = months[k] = months[k] || { a: 0, b: 0, cash: 0, usd: 0, cat: {} };
    if (r.cur === 'USD') { m.usd += r.amt; return; }
    m[Number(r.d.slice(8)) <= 15 ? 'a' : 'b'] += r.amt; m.cat[r.cat] = (m.cat[r.cat] || 0) + r.amt; if (r.pay === 'Cash') m.cash += r.amt;
    var w = monday_(r.d), x = weeks[w] = weeks[w] || { all: 0, cash: 0 }; x.all += r.amt; if (r.pay === 'Cash') x.cash += r.amt;
  });
  table_('Totals', ['Month', '1 to 15', '16 to end', 'Full month', 'UPI', 'Cash'].concat(CATS, ['Apple Card ($)']), Object.keys(months).sort().reverse().map(function (k) {
    var m = months[k], t = m.a + m.b; return [k, m.a, m.b, t, t - m.cash, m.cash].concat(CATS.map(function (c) { return m.cat[c] || 0; }), [m.usd]).map(function (n, i) { return i ? n / 100 : n; });
  }));
  table_('Weeks', ['Monday', 'Sunday', 'Total', 'UPI', 'Cash'], Object.keys(weeks).sort().reverse().map(function (k) { var w = weeks[k]; return [k, plus_(k, 6), w.all / 100, (w.all - w.cash) / 100, w.cash / 100]; }));
}

/** What an expense really cost: the amount, less what friends have paid back. */
function mine_(r) { var back = 0; r.owed.forEach(function (o) { if (o.paid) back += o.amt; }); return { d: r.d, cat: r.cat, cur: r.cur, pay: r.pay, amt: r.amt - back }; }

function table_(name, head, rows) {
  var s = open_().getSheetByName(name) || open_().insertSheet(name); s.clearContents(); s.getRange('A2:B').setNumberFormat('@'); if (name === 'Totals') s.getRange('B2:B').setNumberFormat('#,##0.00');
  s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold'); s.setFrozenRows(1);
  if (rows.length) s.getRange(2, 1, rows.length, head.length).setValues(rows);
}

/* ---------- notifications ---------- */

function subs_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('subs') || '[]'); }

/** Turns notifications on or off for one phone. */
function subscribe_(q) {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return { error: 'busy' };
  try {
    keys_(); if (q.want === 'key') return { ok: true, pushKey: pushKey_() };
    var props = PropertiesService.getScriptProperties(), s = q.sub, all = subs_().filter(function (x) { return x.e !== q.end && (!s || x.e !== s.endpoint); });
    if (s) {
      if (typeof s.endpoint !== 'string' || !/^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//.test(s.endpoint) || s.endpoint.length > 1200 || !/^[\w-]{80,100}$/.test(s.p256dh) || !/^[\w-]{16,30}$/.test(s.auth)) return { error: 'bad_request' };
      all.push({ e: s.endpoint, p: s.p256dh, a: s.auth }); all = all.slice(-3);
    }
    props.setProperty('subs', JSON.stringify(all)); timers_();
    if (s && q.hello) tell_('Notifications are on', 'You’ll get a nudge at 9 pm if you forget, and your totals when they’re ready.', 'hello', s.endpoint);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function tell_(title, body, tag, only) {
  var all = subs_(), keep = all.filter(function (s) {
    if (only && s.e !== only) return true;
    try { var code = send_(s, JSON.stringify({ title: title, body: body, tag: tag })); return code !== 404 && code !== 410; } catch (err) { console.error(err); return true; }
  });
  if (keep.length !== all.length) PropertiesService.getScriptProperties().setProperty('subs', JSON.stringify(keep));
}

function rs_(paise) { // ₹1,20,500
  var t = String(Math.round(paise / 100)), end = t.slice(-3), front = t.slice(0, -3); return '₹' + (front ? front.replace(/\B(?=(\d\d)+$)/g, ',') + ',' : '') + end;
}
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Runs by itself once an hour. At 9 in the evening it checks for a forgotten day, and at 9 in the morning it sends finished totals. */
function everyHour() {
  var props = PropertiesService.getScriptProperties(); if (!subs_().length) return;
  var tz = JSON.parse(props.getProperty('settings') || '{}').tz || 'Asia/Kolkata', now = new Date(), hour = Number(Utilities.formatDate(now, tz, 'H')), today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  if (hour !== 9 && hour !== 21) return;
  var stamp = today + ' ' + hour; if (props.getProperty('told') === stamp) return; props.setProperty('told', stamp);
  var list = rows_().list.filter(function (r) { return !r.page; }).map(mine_);
  if (hour === 21) {
    if (list.some(function (r) { return r.d === today; })) return;
    var say = [['Spent anything today?', 'Nothing is written down yet. It takes ten seconds.'], ['Today is still empty', 'Even a ₹10 chai counts. Add it before you forget.'], ['Quick one before bed', 'What did you spend today? Two taps and an amount.']][Number(today.slice(8)) % 3];
    tell_(say[0], say[1], 'night'); return;
  }
  var last = plus_(today, -1), first = today.slice(8) === '01', name = MONTHS[Number(last.slice(5, 7)) - 1], jobs = [];
  if (first) jobs.push([name, last.slice(0, 7) + '-01']); else if (today.slice(8) === '16') jobs.push(['1 to 15 ' + name, last.slice(0, 7) + '-01']);
  if (monday_(today) === today) jobs.push(['Last week', plus_(today, -7)]);
  jobs.forEach(function (j, i) {
    var in_ = list.filter(function (r) { return r.cur === 'INR' && r.d >= j[1] && r.d <= last; }), total = 0, cat = {}; if (!in_.length) return;
    in_.forEach(function (r) { total += r.amt; cat[r.cat] = (cat[r.cat] || 0) + r.amt; });
    var top = Object.keys(cat).sort(function (a, b) { return cat[b] - cat[a]; })[0]; tell_(j[0] + ': ' + rs_(total), top + ' took the most, ' + rs_(cat[top]) + '.', 'total' + i);
  });
}

function timers_() {
  if (ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'everyHour'; })) return;
  ScriptApp.newTrigger('everyHour').timeBased().everyHours(1).create();
}

/* ---------- sending a notification the way Apple and Google ask for it (RFC 8291, 8188 and 8292) ---------- */

var EC = null;
function ec_() { // the P-256 curve
  if (EC) return EC; var B = function (h) { return BigInt('0x' + h); };
  EC = { p: B('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), n: B('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'), g: [B('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), B('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')], b: B('5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b'), o: BigInt(0), i: BigInt(1), t: BigInt(2), h: BigInt(3) };
  return EC;
}
function mod_(a, m) { var r = a % m; return r < ec_().o ? r + m : r; }
function inv_(a, m) { var c = ec_(), x = mod_(a, m), y = m, u = c.i, v = c.o; while (x > c.i) { var q = y / x, t = y - q * x; y = x; x = t; t = v - q * u; v = u; u = t; } return mod_(u, m); }
/* points are kept as [X, Y, Z] so that only one slow division is needed at the end */
function dbl_(P) { var c = ec_(), p = c.p, X = P[0], Y = P[1], Z = P[2]; if (Z === c.o) return P; var d = Z * Z % p, g = Y * Y % p, b = X * g % p, a = c.h * mod_((X - d) * (X + d), p) % p, x = mod_(a * a - BigInt(8) * b, p), z = mod_((Y + Z) * (Y + Z) - g - d, p); return [x, mod_(a * (BigInt(4) * b - x) - BigInt(8) * g * g, p), z]; }
function add2_(P, Q) { var c = ec_(), p = c.p; if (P[2] === c.o) return Q; if (Q[2] === c.o) return P; var a = P[2] * P[2] % p, b = Q[2] * Q[2] % p, u = P[0] * b % p, v = Q[0] * a % p, s = P[1] * Q[2] % p * b % p, t = Q[1] * P[2] % p * a % p; if (u === v) return s === t ? dbl_(P) : [c.i, c.i, c.o]; var h = mod_(v - u, p), i = c.t * h * (c.t * h) % p, j = h * i % p, r = mod_(c.t * (t - s), p), w = u * i % p, x = mod_(r * r - j - c.t * w, p); return [x, mod_(r * (w - x) - c.t * s * j, p), mod_((P[2] + Q[2]) * (P[2] + Q[2]) - a - b, p) * h % p]; }
function mul_(k, P) { var c = ec_(), R = [c.i, c.i, c.o], bits = k.toString(2), Q = [P[0], P[1], c.i]; for (var i = 0; i < bits.length; i++) { R = dbl_(R); if (bits[i] === '1') R = add2_(R, Q); } var z = inv_(R[2], c.p), zz = z * z % c.p; return [R[0] * zz % c.p, R[1] * zz % c.p * z % c.p]; }

function u8_(bytes) { return bytes.map(function (b) { return b & 255; }); }
function s8_(bytes) { return bytes.map(function (b) { b &= 255; return b > 127 ? b - 256 : b; }); }
function big_(bytes) { return BigInt('0x' + u8_(bytes).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('')); }
function b32_(n) { var h = ('0'.repeat(64) + n.toString(16)).slice(-64), out = []; for (var i = 0; i < 64; i += 2) out.push(parseInt(h.substr(i, 2), 16)); return out; }
function text_(t) { return u8_(Utilities.newBlob(t).getBytes()); }
function un64_(t) { while (t.length % 4) t += '='; return u8_(Utilities.base64DecodeWebSafe(t)); }
function to64_(bytes) { return Utilities.base64EncodeWebSafe(s8_(bytes)).replace(/=+$/, ''); }
function sha_(bytes) { return u8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s8_(bytes))); }
function mac_(key, bytes) { return u8_(Utilities.computeHmacSha256Signature(s8_(bytes), s8_(key))); }
function random_() { return sha_(text_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())); }
function secret_() { var c = ec_(); return mod_(big_(random_()), c.n - c.i) + c.i; }
function point_(k) { var P = mul_(k, ec_().g); return [4].concat(b32_(P[0]), b32_(P[1])); }

function keys_() {
  var props = PropertiesService.getScriptProperties(); if (props.getProperty('push_public')) return;
  var k = secret_(); props.setProperties({ push_secret: k.toString(16), push_public: to64_(point_(k)) });
}
function pushKey_() { return PropertiesService.getScriptProperties().getProperty('push_public') || ''; }

function sign_(text) { // ES256
  var c = ec_(), d = BigInt('0x' + PropertiesService.getScriptProperties().getProperty('push_secret')), z = big_(sha_(text_(text)));
  for (;;) { var k = secret_(), r = mod_(mul_(k, c.g)[0], c.n), s = mod_(inv_(k, c.n) * (z + r * d), c.n); if (r !== c.o && s !== c.o) return b32_(r).concat(b32_(s)); }
}

/* AES-128 in counter mode with a GCM tag */
var SBOX = null;
function sbox_() { if (SBOX) return SBOX; SBOX = []; var p = 1, q = 1; do { p = (p ^ (p << 1) ^ (p & 128 ? 27 : 0)) & 255; q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; var x = q ^ (q << 1 | q >> 7) ^ (q << 2 | q >> 6) ^ (q << 3 | q >> 5) ^ (q << 4 | q >> 4); SBOX[p] = (x ^ 99) & 255; } while (p !== 1); SBOX[0] = 99; return SBOX; }
function aes_(key) {
  var S = sbox_(), w = key.slice(), rc = 1; for (var i = 16; i < 176; i += 4) { var t = w.slice(i - 4, i); if (i % 16 === 0) { t = [S[t[1]] ^ rc, S[t[2]], S[t[3]], S[t[0]]]; rc = (rc << 1) ^ (rc & 128 ? 283 : 0); } for (var j = 0; j < 4; j++) w[i + j] = w[i + j - 16] ^ t[j]; }
  var x2 = function (a) { return ((a << 1) ^ (a & 128 ? 27 : 0)) & 255; };
  return function (block) { var s = block.map(function (b, i) { return b ^ w[i]; }); for (var r = 1; r <= 10; r++) { var o = []; for (var c = 0; c < 4; c++) { var a = [0, 1, 2, 3].map(function (n) { return S[s[((c + n) % 4) * 4 + n]]; }); if (r < 10) { var e = a[0] ^ a[1] ^ a[2] ^ a[3]; a = a.map(function (v, n) { return v ^ e ^ x2(v ^ a[(n + 1) % 4]); }); } for (var n = 0; n < 4; n++) o[c * 4 + n] = a[n] ^ w[r * 16 + c * 4 + n]; } s = o; } return s; };
}
function gcm_(key, iv, data) {
  var E = aes_(key), H = big_(E([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), c = ec_(), R = BigInt('0xe1000000000000000000000000000000'), out = [], ctr = function (n) { return iv.concat([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]); };
  for (var i = 0; i < data.length; i += 16) { var ks = E(ctr(i / 16 + 2)); for (var j = 0; j < 16 && i + j < data.length; j++) out.push(data[i + j] ^ ks[j]); }
  var times = function (X) { var Z = c.o, V = H, bits = ('0'.repeat(128) + X.toString(2)).slice(-128); for (var i = 0; i < 128; i++) { if (bits[i] === '1') Z ^= V; V = (V & c.i) === c.i ? (V >> c.i) ^ R : V >> c.i; } return Z; };
  var padded = out.slice(); while (padded.length % 16) padded.push(0); var bits = out.length * 8; padded = padded.concat([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, bits >>> 24 & 255, bits >>> 16 & 255, bits >>> 8 & 255, bits & 255]);
  var Y = c.o; for (var k = 0; k < padded.length; k += 16) Y = times(Y ^ big_(padded.slice(k, k + 16)));
  var tag = b32_(Y).slice(16), e0 = E(ctr(1)); return out.concat(tag.map(function (b, i) { return b ^ e0[i]; }));
}

function seal_(sub, message) {
  var c = ec_(), them = un64_(sub.p), auth = un64_(sub.a), k = secret_(), mine = point_(k), P = [big_(them.slice(1, 33)), big_(them.slice(33, 65))];
  if (them.length !== 65 || mod_(P[1] * P[1] - (P[0] * P[0] * P[0] - c.h * P[0] + c.b), c.p) !== c.o) throw new Error('This phone sent a key that is not valid.');
  var shared = b32_(mul_(k, P)[0]), salt = random_().slice(0, 16), ikm = mac_(mac_(auth, shared), text_('WebPush: info').concat([0], them, mine, [1])), prk = mac_(salt, ikm);
  var key = mac_(prk, text_('Content-Encoding: aes128gcm').concat([0, 1])).slice(0, 16), iv = mac_(prk, text_('Content-Encoding: nonce').concat([0, 1])).slice(0, 12);
  return salt.concat([0, 0, 16, 0, 65], mine, gcm_(key, iv, text_(message).concat([2])));
}
function send_(sub, message) {
  keys_(); var head = to64_(text_(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), body = to64_(text_(JSON.stringify({ aud: sub.e.match(/^https:\/\/[^\/]+/)[0], exp: Math.floor(Date.now() / 1000) + 43200, sub: APP_URL }))), jwt = head + '.' + body + '.' + to64_(sign_(head + '.' + body));
  var r = UrlFetchApp.fetch(sub.e, { method: 'post', contentType: 'application/octet-stream', payload: s8_(seal_(sub, message)), headers: { 'Content-Encoding': 'aes128gcm', TTL: '43200', Urgency: 'normal', Authorization: 'vapid t=' + jwt + ', k=' + pushKey_() }, muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) console.error('Notification not accepted', r.getResponseCode(), r.getContentText()); return r.getResponseCode();
}
