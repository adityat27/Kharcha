/* Kharcha: reading what you type, and all the sums. No screen code here, so it can be tested on its own.
   Amounts are whole paise (or cents), so 0.1 + 0.2 can never go wrong. Dates are text like 2027-01-15. */
(function (root) {
'use strict';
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

/* ---------- rides ---------- */
const RIDES = [['Auto', words('auto rickshaw riksha rick tuktuk')], ['Bus', words('bus best')], ['Train', words('train metro local irctc rail railway monorail')], ['Cab', words('cab taxi uber ola rapido indrive blusmart')]];
const ride = (name) => { const r = RIDES.find((x) => x[1].test(name)); return r ? r[0] : ''; };

/* ---------- things that repeat every month ---------- */
// a repeat remembers its day and the last month it was added in, so nothing is ever added twice
const onDay = (m, day) => m + '-' + p2(Math.min(day, daysIn(m)));
function due(rep, today) { const out = []; for (let m = addMonths(rep.last, 1); onDay(m, rep.day) <= today && out.length < 24; m = addMonths(m, 1)) out.push(onDay(m, rep.day)); return out; }
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

/* ---------- looking for something ---------- */
function find(list, text) { // every word has to match the name, the category, a friend, how it was paid, the month or the amount
  const w = text.toLowerCase().replace(/[₹$,]/g, '').split(/\s+/).filter(Boolean); if (!w.length) return [];
  return list.filter((e) => { const hay = [e.name, e.cat, e.pay, ride(e.name), monthName(e.d), shortDate(e.d), ...(e.owed || []).map((o) => o.who)].join(' ').toLowerCase(), amt = String(e.amt / 100); return w.every((x) => (/^\d+(\.\d+)?$/.test(x) ? amt === x || amt.startsWith(x + '.') || String(dayOf(e.d)) === x && w.length > 1 : hay.includes(x))); })
    .sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : (b.at || 0) - (a.at || 0)));
}

// newest, oldest, highest or lowest first. Dollars stay after rupees when sorting by amount
const SORTS = [['new', 'Newest'], ['old', 'Oldest'], ['high', 'Highest'], ['low', 'Lowest']];
function sorted(list, how) { const day = (a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : (b.at || 0) - (a.at || 0)), cur = (a, b) => (a.cur === b.cur ? 0 : a.cur === 'INR' ? -1 : 1); return list.slice().sort((a, b) => (how === 'old' ? -day(a, b) : how === 'high' ? cur(a, b) || b.amt - a.amt || day(a, b) : how === 'low' ? cur(a, b) || a.amt - b.amt || day(a, b) : day(a, b))); }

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
const NOUN = { Swiggy: 'Swiggy order', Food: 'food stop', Fuel: 'fill-up', Travel: 'paid ride', Stationery: 'stationery buy', Prints: 'print run', Entertainment: 'outing', Others: 'small buy' };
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

const api = { CATS, MONTHS, DAYS, of, addDays, weekday, monday, monthOf, dayOf, daysIn, addMonths, monthName, dayName, shortDate, okDate, p2, rs, rsFull, usd, money, parse, read, guess, calc, sum, live, rupees, dollars, between, range, split, byCat, finished, title, analyse, fit, RIDES: RIDES.map((r) => r[0]), ride, due, onDay, nth, find, SORTS, sorted };
if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
