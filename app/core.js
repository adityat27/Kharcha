/* Kharcha: reading what you type, and all the sums. No screen code here, so it can be tested on its own.
   Amounts are whole paise (or cents), so 0.1 + 0.2 can never go wrong. Dates are text like 2027-01-15. */
(function (root) {
'use strict';
const CATS = ['Swiggy', 'Food', 'Fuel', 'Travel', 'Stationery', 'Prints', 'Entertainment'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const words = (s) => new RegExp('\\b(?:' + s.trim().split(/\s+/).join('|').replace(/_/g, '\\s*') + ')(?:s|es)?\\b', 'i');
const WORDS = [
  ['Entertainment', words('movie film cinema pvr inox netflix spotify hotstar prime youtube concert gig show game gaming bowling party club event ticket')],
  ['Swiggy', words('swiggy zomato eatsure')],
  ['Prints', words('print printout print_out printing xerox photocopy photocopie binding spiral lamination')],
  ['Stationery', words('stationery stationary pen pencil notebook note_book book register sheet file folder eraser rubber marker highlighter stapler ruler calculator journal textbook graph paper glue sketch_pen')],
  ['Fuel', words('petrol diesel fuel cng gas')],
  ['Travel', words('auto bus metro uber ola cab taxi train rapido rickshaw flight parking toll fastag irctc travel local lift')],
  ['Food', words('food canteen mess tiffin lunch dinner breakfast brunch chai tea coffee snack maggi dosa idli vada vadapav vada_pav samosa pizza burger biryani juice cafe restaurant mcdonald mcd domino kfc starbucks subway momo paneer thali sandwich ice_cream icecream water chips cake pasta noodle fries shake milk egg fruit grocery grocerie blinkit zepto instamart bigbasket dmart frankie paratha roti chinese')]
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
  const hit = WORDS.find((w) => w[1].test(name)); return hit ? hit[0] : 'Entertainment';
}
function parse(raw, today, learned) {
  let s = ' ' + String(raw).slice(0, 200) + ' ';
  s = s.replace(/\/-/g, ' ').replace(/(\d),(?=\d)/g, '$1').replace(/(\d+(?:\.\d+)?)\s*k\b/gi, (_, n) => String(Math.round(n * 1000)));
  const when = readDate(s, today); s = when.rest;
  const dollars = /\$|\busd\b|\bdollars?\b|\bapple\s*card\b/i.test(s), cash = /\bcash\b/i.test(s);
  s = s.replace(/\bapple\s*card\b|\busd\b|\bdollars?\b|\b(?:in |by |paid )?(?:cash|upi|gpay|phonepe|paytm)\b/gi, ' ');
  // numbers standing on their own, with any sum joined to them. If there are several, the biggest is the amount: "2 coffee 80"
  const re = /(?:₹|\$|\brs\.?|\binr)?\s*(?<![\w.])(\d+(?:\.\d+)?(?:\s*[-+*/x×÷]\s*\d+(?:\.\d+)?)*)(?:\s*(?:₹|\$|rs\b\.?|rupees?\b|inr\b))?(?![\w])/gi;
  let best = null, m;
  while ((m = re.exec(s))) { const v = calc(m[1]), marked = /₹|\$|rs|inr|rupee/i.test(m[0]); if (isFinite(v) && v > 0 && (!best || marked > best.marked || (marked === best.marked && v > best.v))) best = { v, marked, at: m.index, len: m[0].length }; }
  if (!best) { const j = s.match(/(?:₹|\$|\brs\.?)\s*(\d+(?:\.\d+)?)/i); if (j) best = { v: +j[1], at: j.index, len: j[0].length }; }
  if (!best) return null;
  const amt = Math.round(best.v * 100); if (!(amt > 0) || amt > 1e10) return null;
  let name = (s.slice(0, best.at) + ' ' + s.slice(best.at + best.len)).replace(/₹|\$/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,.:;=-]+|[\s,.:;=-]+$/g, '').replace(/^(?:spent|paid|bought|gave)\s+/i, '').replace(/^(?:for|on|at)\s+|\s+(?:for|on|at)$/gi, '').trim().slice(0, 60);
  const cat = name ? guess(name, learned) : 'Entertainment';
  name = name ? name[0].toUpperCase() + name.slice(1) : 'Expense';
  return { d: when.d, said: when.said, name, cat, amt, cur: dollars ? 'USD' : 'INR', pay: dollars ? 'Apple Card' : cash ? 'Cash' : 'UPI' };
}

/* ---------- totals ---------- */
const sum = (list) => list.reduce((t, e) => t + e.amt, 0);
const live = (list) => list.filter((e) => !e.del);
const rupees = (list) => list.filter((e) => !e.del && e.cur === 'INR');
const dollars = (list) => list.filter((e) => !e.del && e.cur === 'USD');
const between = (list, a, b) => list.filter((e) => e.d >= a && e.d <= b);
function range(kind, on) { // on: any date inside the period
  const m = monthOf(on);
  if (kind === 'week') { const a = monday(on); return [a, addDays(a, 6)]; }
  if (kind === 'half') return [m + '-01', m + '-15'];
  if (kind === 'rest') return [m + '-16', m + '-' + p2(daysIn(m))];
  return [m + '-01', m + '-' + p2(daysIn(m))];
}
function split(list) { const cash = sum(list.filter((e) => e.pay === 'Cash')); return { all: sum(list), cash, upi: sum(list) - cash }; }
function byCat(list) { return CATS.map((name) => { const l = list.filter((e) => e.cat === name); return { name, amt: sum(l), n: l.length }; }).sort((a, b) => b.amt - a.amt || CATS.indexOf(a.name) - CATS.indexOf(b.name)); }

/** Periods that have finished, newest first: last week, the 1st to 15th, last month. */
function finished(today) {
  const w = addDays(monday(today), -7), m = monthOf(today), out = [{ kind: 'week', on: w }];
  out.push(dayOf(today) > 15 ? { kind: 'half', on: m + '-01' } : { kind: 'half', on: addMonths(m, -1) + '-01' });
  out.push({ kind: 'month', on: addMonths(m, -1) + '-01' });
  return out.map((p) => { const r = range(p.kind, p.on); return { ...p, a: r[0], b: r[1], id: p.kind + ' ' + r[1] }; }).sort((x, y) => (x.b < y.b ? 1 : x.b > y.b ? -1 : ['month', 'half', 'week'].indexOf(x.kind) - ['month', 'half', 'week'].indexOf(y.kind)));
}
function title(p) {
  const m = monthName(p.a);
  if (p.kind === 'month') return m;
  if (p.kind === 'half') return '1 to 15 ' + m;
  return monthOf(p.a) === monthOf(p.b) ? dayOf(p.a) + ' to ' + dayOf(p.b) + ' ' + m : shortDate(p.a) + ' to ' + shortDate(p.b);
}

/* ---------- the analyst ---------- */
const NOUN = { Swiggy: 'Swiggy order', Food: 'food stop', Fuel: 'fill-up', Travel: 'paid ride', Stationery: 'stationery buy', Prints: 'print run', Entertainment: 'outing' };
function analyse(entries, today, pocket) {
  const all = rupees(entries), m = monthOf(today), day = dayOf(today), now = between(all, m + '-01', today), total = sum(now), prev = addMonths(m, -1), pd = Math.min(day, daysIn(prev));
  const first = all.reduce((a, e) => (e.d < a ? e.d : a), '9999'), compare = first <= prev + '-03' && now.length > 0; // only when last month was really tracked
  const old = compare ? between(all, prev + '-01', prev + '-' + p2(pd)) : [], was = byCat(old), cats = byCat(now).filter((c) => c.amt || (compare && was.find((w) => w.name === c.name).amt));
  const rows = cats.map((c) => ({ ...c, was: compare ? was.find((w) => w.name === c.name).amt : null }));
  const diff = compare ? total - sum(old) : null, up = compare ? rows.slice().sort((a, b) => (b.amt - b.was) - (a.amt - a.was))[0] : null;
  let headline, reason;
  if (!now.length) { headline = 'Nothing to analyse yet'; reason = 'Add an expense and this fills up by itself.'; }
  else if (compare) {
    headline = Math.abs(diff) < 100 ? 'About the same as ' + monthName(prev) + ' by this day' : rs(Math.abs(diff)) + (diff < 0 ? ' less' : ' more') + ' than ' + monthName(prev) + ' by this day';
    const rise = up.amt - up.was, rest = diff - rise;
    if (rise >= 100) reason = up.name + ' is up ' + rs(rise) + '.' + (Math.abs(rest) >= 100 ? ' The rest is ' + (rest < 0 ? 'down ' : 'up ') + rs(Math.abs(rest)) + '.' : '');
    else reason = 'Nothing went up. Nice.';
  } else { headline = rs(total) + ' spent so far in ' + monthName(m); reason = 'Your comparison with ' + monthName(m) + ' starts next month.'; }
  const tips = [], pick = (up && up.amt > up.was && up.n >= 4 ? up : null) || rows.filter((c) => c.n >= 4 && c.name !== 'Fuel')[0];
  if (pick) { const save = Math.round((pick.amt / pick.n) * 4.3 / 5000) * 5000; if (save >= 5000) tips.push({ cat: pick.name, text: 'One less ' + NOUN[pick.name] + ' a week saves about ' + rs(save) + ' a month' }); }
  if (pocket && total < pocket) { const left = daysIn(m) - day + 1; tips.push({ cat: 'Stationery', text: rs(Math.floor((pocket - total) / left / 100) * 100) + ' a day keeps you inside your pocket money' }); }
  if (now.length >= 8 && day >= 10) {
    const w = DAYS.map((n, i) => ({ n, amt: sum(now.filter((e) => weekday(e.d) === i)) })).sort((a, b) => b.amt - a.amt)[0]; if (w.amt >= total * 0.2) tips.push({ cat: 'Travel', text: w.n + 's cost you the most, ' + rs(w.amt) + ' so far' });
    const quiet = Array.from({ length: day }, (_, i) => m + '-' + p2(i + 1)).filter((d) => !now.some((e) => e.d === d)).length; if (quiet && first <= m + '-01') tips.push({ cat: 'Prints', text: quiet + (quiet === 1 ? ' day' : ' days') + ' this month with nothing spent' });
  }
  if (now.length >= 3) { const big = now.slice().sort((a, b) => b.amt - a.amt)[0]; tips.push({ cat: big.cat, text: 'Biggest single spend: ' + big.name + ', ' + rs(big.amt) + ' on ' + shortDate(big.d) }); }
  let run = 0; const out = pocket ? now.slice().sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).find((e) => (run += e.amt) > pocket) : null;
  const pace = [out ? 'Pocket money ran out on ' + dayOf(out.d) + ' ' + monthName(m) + '.' : '', now.length && day >= 5 && first <= m + '-01' && day < daysIn(m) ? 'At this pace, the month ends near ' + rs(total / day * daysIn(m)) + '.' : ''].filter(Boolean).join(' ');
  return { headline, reason, rows, total, tips, pace, compare };
}

/* ---------- fitting the blocks together ---------- */
// A plan says how the area is cut: a name, or [side by side?, first part, second part].
// Tries every plan and keeps the one where labels fit and shapes stay chunky. If the last plan still looks fine it is kept,
// so adding one expense makes blocks grow and shrink instead of jumping to new places.
function fit(items, x, y, w, h, gap, last) {
  if (!items.length) return { at: {}, plan: null };
  const total = items.reduce((t, i) => t + i.amt, 0), W = {}; items.forEach((i) => { W[i.name] = Math.max(i.amt, total * 0.028); });
  const one = (name, x, y, w, h) => {
    const need = name.length * 7.4 + 20 + gap, long = h / w;
    return { score: (w > h ? (w / h) ** 1.5 * (1 + (w * h) / 6e4) : long > 2.5 ? long * 1.6 : long) + Math.max(0, need - w) * 2 + Math.max(0, 44 - h) * 2, at: { [name]: { x, y, w: w - gap, h: h - gap } }, plan: name };
  };
  const join = (p, q, wide) => ({ score: p.score + q.score, at: { ...p.at, ...q.at }, plan: [wide, p.plan, q.plan] });
  const best = (list, x, y, w, h) => {
    if (list.length === 1) return one(list[0], x, y, w, h);
    const all = list.reduce((t, n) => t + W[n], 0); let win = null, part = 0;
    for (let n = 1; n < list.length; n++) {
      part += W[list[n - 1]]; const f = part / all, a = list.slice(0, n), b = list.slice(n);
      if ((f < 0.12 || f > 0.88) && win) continue;
      for (const wide of [true, false]) {
        const r = wide ? join(best(a, x, y, w * f, h), best(b, x + w * f, y, w - w * f, h), true) : join(best(a, x, y, w, h * f), best(b, x, y + h * f, w, h - h * f), false);
        if (!win || r.score < win.score) win = r;
      }
    }
    return win;
  };
  const names = (p) => (Array.isArray(p) ? names(p[1]).concat(names(p[2])) : [p]);
  const follow = (p, x, y, w, h) => {
    if (!Array.isArray(p)) return one(p, x, y, w, h);
    const s = (q) => names(q).reduce((t, n) => t + W[n], 0), f = s(p[1]) / (s(p[1]) + s(p[2]));
    return p[0] ? join(follow(p[1], x, y, w * f, h), follow(p[2], x + w * f, y, w - w * f, h), true) : join(follow(p[1], x, y, w, h * f), follow(p[2], x, y + h * f, w, h - h * f), false);
  };
  const win = best(Object.keys(W).sort((a, b) => W[b] - W[a]), x, y, w + gap, h + gap);
  if (last) { const n = names(last); if (n.length === items.length && n.every((k) => k in W)) { const old = follow(last, x, y, w + gap, h + gap); if (old.score <= win.score * 1.45 + 2) return old; } }
  return win;
}

const api = { CATS, MONTHS, DAYS, of, addDays, weekday, monday, monthOf, dayOf, daysIn, addMonths, monthName, dayName, shortDate, okDate, p2, rs, rsFull, usd, money, parse, guess, calc, sum, live, rupees, dollars, between, range, split, byCat, finished, title, analyse, fit };
if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
