/**
 * Kharcha: the Google Sheet behind the app.
 * Your expenses live in this Sheet, in your own Google account. Nothing can be read or saved without your passcode.
 *
 * First time: reload the Sheet, then use the menu Kharcha > Set passcode.
 * Updating from an earlier version: paste this over the old script, save, then Deploy > Manage deployments > pencil > New version > Deploy.
 * You can edit the Expenses tab by hand. The app picks your changes up the next time it opens.
 */
var APP_URL = 'https://adityat27.github.io/Kharcha/';
var VERSION = 2;
var CATS = ['Swiggy', 'Food', 'Fuel', 'Travel', 'Stationery', 'Prints', 'Entertainment'];
var HEAD = ['Date', 'What', 'Category', 'Amount', 'Currency', 'Paid with', 'Id', 'Updated', 'Rev', 'Check', 'Owed'];
var TABS = ['Expenses', 'Page 2']; // the second one is hidden, and is never part of the totals or the notifications

/* ---------- menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Kharcha').addItem('Set passcode', 'setPasscode').addItem('Refresh totals', 'refreshTotals').addToUi();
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

function refreshTotals() { totals_(rows_().list); }

/* ---------- talking to the app ---------- */

function doGet() { return ContentService.createTextOutput('Kharcha is running.'); }

function doPost(e) {
  var out;
  try { out = answer_(JSON.parse(e.postData.contents)); } catch (err) { console.error(err); out = { error: 'server' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function answer_(q) {
  if (!q || typeof q !== 'object') return { error: 'bad_request' };
  if (q.a === 'login') return login_(q);
  if (!known_(q.key)) return { error: 'key' };
  if (q.a === 'push') return subscribe_(q);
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
    var learn = {}; Object.keys(mine.learn || {}).slice(-150).forEach(function (k) { if (k.length <= 40 && CATS.indexOf(cat_(mine.learn[k])) >= 0) learn[k] = cat_(mine.learn[k]); });
    set = { up: mine.up, pocket: Math.max(0, Math.floor(Number(mine.pocket) || 0)), learn: learn, tz: /^[\w+\-\/]{1,40}$/.test(mine.tz || '') ? mine.tz : 'Asia/Kolkata' };
    var text = JSON.stringify(set); if (text.length < 8500) props.setProperty('settings', text);
  }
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

/** Other became Entertainment in version 2. */
function cat_(c) { return c === 'Other' ? 'Entertainment' : c; }

/** Who owes you: up to five friends, each with an amount and whether they have paid. Together never more than the expense. */
function owed_(list, most) {
  var left = most; return (Array.isArray(list) ? list.slice(0, 5) : []).map(function (o) { return { who: String(o && o.who || '').replace(/[,()\d|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 16), amt: Math.floor(Number(o && o.amt)) || 0, paid: !!(o && o.paid) }; })
    .filter(function (o) { if (!o.who || o.amt <= 0 || o.amt > left) return false; left -= o.amt; return true; });
}
/** In the Sheet it reads: Rohan 133, Sara 133 (paid) */
function owedText_(list) { return list.map(function (o) { return o.who + ' ' + o.amt / 100 + (o.paid ? ' (paid)' : ''); }).join(', '); }
function owedRead_(t, most) {
  return owed_(String(t).split(',').map(function (x) { var m = x.trim().match(/^(.+?)\s+₹?\$?(\d+(?:\.\d+)?)\s*(\(?paid\)?)?$/i); return m ? { who: m[1], amt: Math.round(Number(m[2]) * 100), paid: !!m[3] } : null; }), most);
}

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
    var cur = /usd|\$|dollar/i.test(String(v[4])) ? 'USD' : 'INR', cat = CATS.filter(function (c) { return c.toLowerCase() === String(v[2]).trim().toLowerCase(); })[0] || 'Entertainment';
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
